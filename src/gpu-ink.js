import lens from './lens.wgsl?raw'
import {lensParameters} from './lens.js'
import penColor from './pen.wgsl?raw'

// The source is a packed, shader-readable GPUTexture. Its upper half is the
// finished wash, its lower half encodes the depth and stroke guides.
// Size the nib against the fitted reference, including on tall screens.
const common = lens + penColor + /* wgsl */ `
struct Pen {
  dimensions: vec2f,
  exposure: f32,
  thickness: f32,
  density: f32,
  roughness: f32,
  breaks: f32,
  scrawl: f32,
  color: vec3f,
  tint: f32,
  scale: f32,
  zoom: f32,
  variation: f32,
  extentSq: f32,
  lens: vec4f,
  drawing: f32,
  redrawOffset: f32,
  horizon: f32,
};
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<uniform> pen: Pen;

@group(0) @binding(3) var linearFilter: sampler;
@group(0) @binding(4) var marks: texture_2d<f32>;

fn authored(coord:vec2f) -> vec4f {
  let uv=sensorUV(coord/pen.dimensions,pen.dimensions,pen.extentSq,pen.lens,pen.horizon);
  return textureSampleLevel(marks,linearFilter,uv,0.);
}

@vertex
fn page(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let x = f32((id << 1u) & 2u);
  let y = f32(id & 2u);
  return vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
}
`

const contour = /* wgsl */ `
fn guide(at: vec2i) -> vec2f {
  let size = vec2i(pen.dimensions);
  let p = clamp(at, vec2i(0), size - vec2i(1)) + vec2i(0, size.y);
  let code = textureLoad(source, p, 0);
  let depth = dot(round(code.rgb * 255.0), vec3f(4096.0, 16.0, 0.0625));
  return vec2f(depth, code.a);
}

fn axisResponse(a: vec2f, c: vec2f, b: vec2f, pixel: f32) -> f32 {
  // Authored hatching, eyelashes and lettering already have their own nib.
  if (min(a.y, b.y) < 0.065) { return 0.0; }
  // Test true occlusion against a local linear depth prediction. A
  // continuous steep slope (such as the side of a nose) is still one face.
  let d = abs(vec2f(a.x,b.x) - vec2f(c.x));
  let jump = max(d.x,d.y) - 1.45*min(d.x,d.y);
  let edge = smoothstep(max(1.8, 2.75*pixel), max(4.8, 6.2*pixel), jump);
  // Lift a seam only where BOTH surfaces request it. A change of
  // pressure can never generate a stroke. Preserve the outer silhouette.
  let across = select(a.y,b.y,d.y>d.x);
  let seam = saturate((max(c.y,across)-.125)/.375);
  let rim = (c.y>.75)!=(a.y>.75) || (c.y>.75)!=(b.y>.75);
  return select(edge*seam,1.,rim);
}

fn slope(a: vec2f, b: vec2f, pixel: f32) -> f32 {
  if (min(a.y, b.y) < 0.065) { return 0.0; }
  let diff = b.x - a.x;
  let polarity = sign(diff) * smoothstep(pixel * 0.6, pixel * 3.5, abs(diff));
  let ids = step(.75,b.y)-step(.75,a.y);
  return mix(ids, polarity, abs(polarity));
}

@fragment
fn contourField(@builtin(position) here: vec4f) -> @location(0) vec4f {
  let p = vec2i(here.xy);
  let c = guide(p);
  // Preserve the four-sample author coverage in A. GB still carry
  // the depth normal so a wet edge can pick up the foreground colour.
  let alpha=authored(here.xy).a;
  if(c.y<.065){return vec4f(0.,.5,.5,alpha);}
  let px = 816.0 / pen.dimensions.y;
  let l = guide(p + vec2i(-1, 0));
  let r = guide(p + vec2i( 1, 0));
  let t = guide(p + vec2i( 0,-1));
  let b = guide(p + vec2i( 0, 1));
  let x = axisResponse(l, c, r, px);
  let y = axisResponse(t, c, b, px);
  let confidence = max(x,y);
  if (confidence < 0.001) { return vec4f(0.,.5,.5,alpha); }
  // A Sobel direction on the depth guide, independent of lighting
  // and water marks. It stays continuous across both sides of a silhouette.
  let tl = guide(p + vec2i(-1,-1));
  let tr = guide(p + vec2i( 1,-1));
  let bl = guide(p + vec2i(-1, 1));
  let br = guide(p + vec2i( 1, 1));
  let grad = vec2f(
    slope(tl,tr,px) + 2.0*slope(l,r,px) + slope(bl,br,px),
    slope(tl,bl,px) + 2.0*slope(t,b,px) + slope(tr,br,px)
  );
  let normal = select(vec2f(x,y), grad, dot(grad,grad) > 0.002);
  return vec4f(confidence, vec2f(0.5) + 0.5 * confidence * normalize(normal), alpha);
}
`

const inking = /* wgsl */ `
@group(0) @binding(2) var field: texture_2d<f32>;
@group(0) @binding(5) var fills: texture_2d<f32>;

fn readField(coord: vec2f) -> vec4f {
  return textureSampleLevel(field, linearFilter, coord / pen.dimensions, 0.0);
}

// The authored spline has already bent in the vertex pass. Offset the
// automatic contour here, then deposit one stroke where the two meet.
fn footprint(path:vec2f, n:vec2f, radius:f32, bend:f32) -> vec2f {
  let coord=path+n*bend;
  let c=vec2f(readField(coord).r,readField(path).a);
  let nativeWidth=max(abs(n.x),abs(n.y));
  let extent=radius-nativeWidth;
  let delta=extent*n;
  let a=readField(coord+delta).r;
  let b=readField(coord-delta).r;
  if(extent<=0.){
    let fine=c.x*radius/nativeWidth;
    return vec2f(mix(fine,min(c.x,min(a,b)),smoothstep(.38,.86,radius)),c.y);
  }
  var edge=max(c.x,max(a,b));
  if(extent>1.25){
    edge=max(edge,max(readField(coord+delta*.5).r,readField(coord-delta*.5).r));
  }
  return vec2f(edge,c.y);
}

fn unite(coverage:vec2f) -> f32 {
  return max(coverage.x,coverage.y);
}

// An occlusion has no authored spline. Use the local depth normals to
// recognise a continuous run. Ease off at corners, thin gaps and joins.
// Cross-fade horizontal and vertical runs as the tangent turns.
fn contourBend(p:vec2f,n:vec2f,axis:vec2f,weight:f32) -> f32 {
  if(pen.redrawOffset<=0. || weight<.01){return 0.;}
  let continuity=smoothstep(.57,.96,2.*length(axis)/weight);
  let seed=fract(pen.exposure*vec2f(.618034,.414214))*317.;
  let start=p/pen.scale;
  let across=noise(start*vec2f(.017,.007)+seed)-.5;
  let down=noise(start*vec2f(.007,.017)+seed.yx+53.)-.5;
  let arc=mix(across,down,n.x*n.x);
  return arc*continuity*min(3.1,.52*pen.redrawOffset*pen.scale);
}

@fragment
fn trace(@builtin(position) here:vec4f) -> @location(0) vec4f {
  let coord=here.xy;
  let at=vec2i(coord);
  let sheet=textureLoad(source,at,0);
  let wash=vec4f(sheet.rgb,1.);
  if(sheet.a==0.){return wash;}
  let scale=pen.scale;
  let radius=pen.thickness*scale*pen.zoom;
  // Resolve authored marks and silhouettes at the same stable pen position.
  let nib=redraw(coord/scale,pen.exposure,pen.roughness,pen.variation,pen.breaks,pen.scrawl);
  let path=coord+scale*nib.offset;
  let center=readField(path);
  let reach=clamp(1.39*max(.91*scale,radius),1.17,2.42);
  let dx=vec2f(reach,0.);
  let dy=dx.yx;
  let l=readField(path-dx);
  let r=readField(path+dx);
  let t=readField(path-dy);
  let b=readField(path+dy);
  var sum=l+r+t+b+center*2.;
  if(reach>1.85){
    sum+=readField(path+dx+dy)+readField(path+dx-dy)
        +readField(path-dx+dy)+readField(path-dx-dy);
  }
  let retrace=path+scale*nib.returnPath;
  if(sum.r+sum.a<.004){
    if(nib.echo<.005){return wash;}
    let secondary=readField(retrace);
    if(secondary.r+secondary.a<.004){return wash;}
  }
  let count=select(6.,10.,reach>1.85);
  let normalSum=sum.gb-vec2f(count*(128./255.));
  var axis=normalSum;
  if(dot(axis,axis)<.0005){axis=vec2f(r.r-l.r,b.r-t.r);}
  if(dot(axis,axis)<.0005){axis=vec2f(1.,0.);}
  let n=normalize(axis);
  let bend=contourBend(path,n,normalSum,sum.r);
  let coverage=footprint(path,n,radius,bend);
  var strength=unite(coverage);
  if(nib.echo>.001){
    let echo=unite(footprint(retrace,n,.48*radius,bend));
    strength+=echo*nib.echo*(1.-strength);
  }
  if(strength<=.001){return wash;}

  // Filled regions are explicitly marked in the multisampled ink pass.
  // Zooming in must never turn a thick pen line into a solid fill.
  let uv=sensorUV(path/pen.dimensions,pen.dimensions,pen.extentSq,pen.lens,pen.horizon);
  let mark=textureSampleLevel(marks,linearFilter,uv,0.);
  let solid=saturate(textureSampleLevel(fills,linearFilter,uv,0.).r/max(.001,mark.a));
  let alpha=saturate(strength*nib.flow*pen.density)*smoothstep(0.,.16,pen.thickness);
  let absorb=sheet.a*mix(alpha,mark.a,solid);
  if(absorb<.001){return wash;}

  // Sample toward the foreground along a depth edge. The other marks
  // already lie on the painted surface, with their own local ink hue.
  let inset=max(1.65,radius+1.12*scale);
  let limit=vec2i(pen.dimensions)-1;
  let inner=textureLoad(source,clamp(vec2i(path-n*inset),vec2i(0),limit),0).rgb;
  let detail=saturate(mark.a/max(.001,strength));
  let under=mix(inner,sheet.rgb,detail);
  let pigment=mark.rgb/max(.001,mark.a);
  let value=dot(pigment,vec3f(.22,.68,.1));
  let light=smoothstep(.32,.73,value);
  let key=saturate(pen.color+(pigment-vec3f(.16,.145,.188))*.65);
  let local=mix(key,pigment,max(light,solid));
  let base=mix(pen.color,local,detail);
  let tint=pen.tint*(1.-max(light*detail,solid));
  let ink=penStain(base,under,tint);
  let color=mix(min(sheet.rgb*.79,ink),ink,max(solid,light*detail));
  let x=coord.x/pen.dimensions.x;
  let drawing=select(1.-x,x,pen.drawing>0.)<abs(pen.drawing);
  let onPaper=mix(pen.color,sheet.rgb,smoothstep(.6,.82,value)*detail);
  return vec4f(mix(sheet.rgb,select(color,onPaper,drawing),absorb),1.);
}
`

async function makePipeline(device, fragment, entryPoint, format) {
  const module = device.createShaderModule({ label: entryPoint, code: common + fragment })
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
  if(errors.length)throw Error(errors.map(m=>entryPoint+' '+m.lineNum+' '+m.message).join('\n'))
  return device.createRenderPipelineAsync({
    label: entryPoint,
    layout: 'auto',
    vertex: { module, entryPoint: 'page' },
    fragment: { module, entryPoint, targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  })
}

function pass(encoder, attachment, pipeline, group) {
  const commands = encoder.beginRenderPass({
    colorAttachments: [{
      view: attachment, loadOp: 'clear', storeOp: 'store',
      clearValue: { r: 0, g: 0, b: 0, a: 1 },
    }],
  })
  commands.setPipeline(pipeline)
  commands.setBindGroup(0, group)
  commands.draw(3)
  commands.end()
}

export async function createGpuInk(canvas, onLoss, device) {
  const gpu = globalThis.navigator?.gpu
  if (!gpu) throw new Error('WebGPU is unavailable in this browser or context.')
  if (!device) throw new Error('The ink pass needs a WebGPU device.')
  const context = canvas.getContext('webgpu')
  if (!context) throw new Error('Could not create the WebGPU drawing surface.')
  const format = gpu.getPreferredCanvasFormat()
  const params = new Float32Array(24)
  let image, markView, fillView, field, uniforms, fieldView, contourGroup, strokeGroup
  let width = 0, height = 0, disposed = false

  function dispose() {
    if (disposed) return
    disposed = true
    device.removeEventListener('uncapturederror', handleError)
    context.unconfigure()
    image = null
    field?.destroy()
    uniforms?.destroy()
  }

  function fail(error) {
    if (disposed) return
    dispose()
    onLoss?.(error)
  }
  function handleError(event) {
    fail(new Error(event.error.message))
  }

  try {
    const [contours, strokes] = await Promise.all([
      makePipeline(device, contour, 'contourField', 'rgba8unorm'),
      makePipeline(device, inking, 'trace', format),
    ])
    context.configure({ device, format, alphaMode: 'opaque' })
    uniforms = device.createBuffer({
      label: 'Ink settings', size: params.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    const filter = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    device.addEventListener('uncapturederror', handleError)
    device.lost.then(info => fail(new Error(info.message || 'WebGPU device lost')))

    // Neither the input texture nor the shared device belongs to this pass.
    // A producer can swap textures without changing dimensions.
    function bind(source, marks, fills) {
      if (source === image && marks === markView && fills === fillView) return
      markView=marks
      fillView=fills
      const w = source.width, h = source.height / 2
      if (!Number.isInteger(h)) throw new Error('Invalid packed guide height.')
      if (width !== w || height !== h) {
        field?.destroy()
        width = canvas.width = w
        height = canvas.height = h
        field = device.createTexture({
          label: 'Depth edges and authored ink coverage', size: [w, h],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
        })
        fieldView = field.createView()
      }
      image = source
      const entries = [
        { binding: 0, resource: image.createView() },
        { binding: 1, resource: { buffer: uniforms } },
        { binding: 3, resource: filter }, { binding: 4, resource: marks },
      ]
      contourGroup = device.createBindGroup({
        layout: contours.getBindGroupLayout(0), entries,
      })
      strokeGroup = device.createBindGroup({
        layout: strokes.getBindGroupLayout(0),
        entries: [...entries, { binding: 2, resource: fieldView }, { binding: 5, resource: fills }],
      })
    }

    function draw(source, marks, fills, settings, cel, zoom) {
      if (disposed || !source.width || !source.height) return
      try {
        bind(source, marks, fills)
        const {theta,barrel,scale,overscan}=lensParameters(settings)
        const color = Number.parseInt((settings.pen ?? '#292530').slice(1), 16)
        params.set([
          width, height, cel, settings.nib,
          settings.density, settings.rough, settings.breaks ?? 0.38, settings.scrawl,
          (color >>> 16) / 255, ((color >>> 8) & 255) / 255, (color & 255) / 255, settings.inkTint,
          height/816*settings.penScale, Math.min(1,zoom**.66),settings.inkVariation,settings.lensExtentSq??1,
          theta,barrel,scale,overscan,settings.lineOnly?1:settings.drawing??0,
          settings.redrawOffset,settings.horizon,
        ])
        device.queue.writeBuffer(uniforms, 0, params)
        const encoder = device.createCommandEncoder({ label: 'Ink drawing' })
        pass(encoder, fieldView, contours, contourGroup)
        pass(encoder, context.getCurrentTexture().createView(), strokes, strokeGroup)
        device.queue.submit([encoder.finish()])
      } catch (error) {
        fail(error)
      }
    }

    return { draw, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
