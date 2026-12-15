import { Matrix4, Vector3 } from 'three'
import lens from './lens.wgsl?raw'
import cut from './cut.wgsl?raw'
import clay from './clay.wgsl?raw'
import { lensParameters } from './lens.js'
// Pigment and paper arrive in display RGB. Keep the packed result in
// rgba8unorm through the ink pass to preserve the 24-bit depth guide.
const paperShader = cut + lens + /* wgsl */ `
struct Sheet {
  size: vec2f,
  clip: vec2f,
  paper: vec3f,
  lineOnly: f32,
  bleed: f32,
  grain: f32,
  viewHeight: f32,
  ortho: f32,
  cut: vec2f,
  paperPickup: f32,
  horizon: f32,
  lens: vec4f,
  // underwash, registration, surface following
  layers: vec3f,
  // inset, rough deckle, softness, retain drawing
  border: vec4f,
  edge: array<vec4f,4>,
  trim: vec4f,
  trimHeight: f32,
  clay: f32,
  drawing: f32,
  blackWash: f32,
  leftCut: f32,
  roomDepth: f32,
  contactWash: f32,
  contactRadius: f32,
  worldFromClip: mat4x4f,
}
@group(0) @binding(0) var<uniform> sheet: Sheet;
@group(0) @binding(1) var painting: texture_2d<f32>;
@group(0) @binding(2) var zMap: texture_depth_2d;
@group(0) @binding(3) var washMap: texture_2d<f32>;
@group(0) @binding(4) var stockMap: texture_2d<f32>;
@group(0) @binding(5) var tileSampler: sampler;
@group(0) @binding(6) var sceneSampler: sampler;

@group(0) @binding(7) var inkLayer: texture_2d<f32>;
@group(0) @binding(8) var surfaceMap: texture_2d<f32>;
@group(0) @binding(9) var pigmentMap: texture_2d<f32>;

${clay}

@vertex
fn cover(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let x = f32((id << 1u) & 2u);
  let y = f32(id & 2u);
  return vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
}

fn refractPage(uv:vec2f) -> vec2f {
  return sensorUV(uv,sheet.size,sheet.cut.y,sheet.lens,sheet.horizon);
}

fn pigment(uv:vec2f) -> vec4f {
  let color=textureSampleLevel(painting,sceneSampler,uv,0.);
  let coverage=textureSampleLevel(surfaceMap,sceneSampler,uv,0.).b;
  return vec4f(mix(sheet.paper,color.rgb,coverage),color.a);
}
// A second application of warm pigment where neighbouring forms touch.
// Derive the reach in model units, so zooming into a face cannot turn a
// wide hollow into a crease. This never feeds the pen or the clay pass.
fn contactWash(uv:vec2f, color:vec3f,grain:f32)->vec3f {
  let res=vec2i(textureDimensions(zMap));
  let p=clamp(vec2i(uv*vec2f(res)),vec2i(0),res-1);
  let surface=textureLoad(surfaceMap,p,0);
  if(surface.b<.01 || abs(surface.a-.375)>.01){return color;}
  let span=vec2f(sheet.size.x/sheet.size.y,-1.)*sheet.viewHeight*sheet.lens.w;
  let origin=clayNeighbour(p,res,span);
  let unit=abs(span.y)*select(-origin.z,1.,sheet.ortho>.5)/f32(res.y);
  let n=unpackNormal(surface.rg);
  let reach=sheet.contactRadius;
  let angle=6.283185*fract(52.982*fract(dot(vec2f(p),vec2f(.06711,.005837))));
  var direction=vec2f(cos(angle),sin(angle));
  var shade=0.;
  for(var i=0;i<18;i++){
    let t=(f32(i)+.5)/18.;
    let r=1.4+t*t*.84*reach/unit;
    let q=p+vec2i(round(direction*r));
    let delta=clayNeighbour(q,res,span)-origin;
    let d2=dot(delta,delta);
    let cosine=(dot(n,delta)-.19*unit)*inverseSqrt(d2+.3*unit*unit);
    shade+=max(0.,cosine-.08)*(1.-smoothstep(.02,1.,d2/(reach*reach)));
    direction=mat2x2f(-.737369,.67549,-.67549,-.737369)*direction;
  }
  let warmth=smoothstep(.035,.26,color.r-color.b);
  let tint=mix(vec3f(.75,.78,.64),vec3f(.37,1.,1.09),warmth);
  let strength=sheet.contactWash*min(.54,shade*.118)*surface.b;
  return color*(1.-tint*strength*(1.+grain*.4));
}

fn packGuide(uv:vec2f) -> vec4f {
  let res=vec2f(textureDimensions(painting));
  let q=uv*res;
  let at=vec2i(clamp(floor(q),vec2f(0.),res-1.));
  let n=sheet.clip.x;
  let f=sheet.clip.y;
  // Depth is affine within each triangle. Interpolate across one pigment
  // where the four taps agree in depth, never through an occlusion.
  let p=vec2i(clamp(floor(q-.5),vec2f(0.),res-2.));
  let r=fract(q-.5);
  let d0=textureLoad(zMap,at,0);
  let a=textureLoad(zMap,p,0);
  let b=textureLoad(zMap,p+vec2i(1,0),0);
  let c=textureLoad(zMap,p+vec2i(0,1),0);
  let d=textureLoad(zMap,p+vec2i(1,1),0);
  let span=max(max(a,b),max(c,d))-min(min(a,b),min(c,d));
  let lim=select(1.-d0+n/f,1./(f-n),sheet.ortho>.5);
  let depth=select(d0,mix(mix(a,b,r.x),mix(c,d,r.x),r.y),span<lim*sheet.viewHeight*.016);
  let z=n*f/(f*(1.-depth)+n*depth);
  let distanceOnSheet=select(log(1.+z/n),mix(n,f,depth),sheet.ortho>.5);
  // The nib sees only geometry, exposed paper, and the artist's pen.
  // Never put a pigment, material or lighting boundary in this guide.
  let word=u32(clamp(round(distanceOnSheet*(16.*816./sheet.viewHeight)),0.,16777215.));
  let bytes=vec3f(f32(word>>16u),f32((word>>8u)&255u),f32(word&255u))/255.;
  let cutLip=abs(textureLoad(surfaceMap,at,0).a-.25)<.01;
  let seam=textureLoad(painting,at,0).a;
  let kind=select(select(seam,1.,d0>=1.),0.,cutLip||textureLoad(inkLayer,at,0).a>.34);
  return vec4f(bytes,kind);
}

// A loaded brush swept down the black ground. Deep overlapping pools
// drink in the paper grain. Smaller, drier ridges collect at their edges.
// These coordinates never complete a tile across the recording frame.
fn blackGround(p:vec2f) -> vec3f {
  let path=mat2x2f(.95,-.31,.31,.95)*p;
  let bath=textureSampleLevel(washMap,tileSampler,path*vec2f(.38,.21)+.36,0.)-.5;
  let turn=path+vec2f(.048,-.053)*bath.rg;
  let large=textureSampleLevel(washMap,tileSampler,turn*vec2f(.24,.34)+vec2f(.1,.61),0.)-.5;
  let wet=textureSampleLevel(pigmentMap,tileSampler,turn*vec2f(.54,.39)+vec2f(.53,.14),0.)-.5;
  let level=large.r+.58*bath.r+wet.r*.23+wet.g*.067;
  let pool=smoothstep(-.28,.29,level);
  let tide=1.-smoothstep(.004,.056,abs(level+.096));
  let bristle=textureSampleLevel(pigmentMap,tileSampler,turn*vec2f(1.1,.28),0.).b-.5;
  let base=vec3f(.029,.028,.048);
  let lift=pool*vec3f(.062,.067,.088)+bath.r*vec3f(.041,.019,.029);
  let deposit=vec3f(.02*tide-.039*bristle-.034*wet.g-.029*large.a);
  return max(vec3f(.008),base+lift-deposit);
}

@fragment
fn onPaper(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  // The topology view keeps the same camera lens but bypasses all
  // pigment, paper and synthetic contours. Zero guide alpha masks ink.
  if(sheet.cut.x<0.) {
    if(pos.y>=sheet.size.y){return vec4f(0.);}
    return textureSampleLevel(painting,sceneSampler,refractPage(pos.xy/sheet.size),0.);
  }
  // Signed coverage is measured from the left (+) or right (-).
  // Read the posed depth before paint, paper, pen marks or ink distortion.
  let x=pos.x/sheet.size.x;
  if(sheet.clay!=0. && select(1.-x,x,sheet.clay>0.)<abs(sheet.clay)) {
    if(pos.y>=sheet.size.y){return vec4f(0.);}
    return vec4f(clayAt(refractPage(pos.xy/sheet.size)),0.);
  }
  if(pos.y>=sheet.size.y) {
    let ray=refractPage((pos.xy-vec2f(0.,sheet.size.y))/sheet.size);
    return packGuide(ray);
  }
  let uv=pos.xy/sheet.size;
  let paperUV=pos.xy/sheet.size.y;
  let px=vec2f(sheet.size.y/816.)/sheet.size;
  let stock=textureSampleLevel(stockMap,tileSampler,paperUV*1.38,0.);
  let tooth=textureSampleLevel(washMap,tileSampler,paperUV*.84,0.)-.5;
  let dry=textureSampleLevel(washMap,tileSampler,paperUV*2.3+vec2f(.816,.57),0.)-.5;
  let start=refractPage(uv);
  let unit=px/sheet.lens.w;
  // Refresh the wet borders independently of the nib and paper edge.
  let wet=textureSampleLevel(pigmentMap,tileSampler,paperUV*.84,0.)-.5;
  let brush=textureSampleLevel(pigmentMap,tileSampler,paperUV*2.3+vec2f(.816,.57),0.)-.5;
  let drift=textureSampleLevel(pigmentMap,tileSampler,paperUV*.91+vec2f(.32,.73),0.)-.5;
  let drag=wet.rg*4.2+brush.bg*1.62+drift.ar*1.27;
  let paintShift=sheet.layers.y*(vec2f(.68,-.37)+wet.br*3.6+brush.rb*.63);
  let q=start+unit*(sheet.bleed*drag+paintShift);
  let colorFill=pigment(q);
  var color=colorFill.rgb;
  if(sheet.layers.x>.001) {
    // Two deposits: a translucent warm underwash and a colder finishing
    // glaze. Vary each perimeter independently. A drying ridge collects
    // most pigment on the last bristle at the edge of the lower wash.
    let depth=sheet.layers.x;
    let w=vec2f(-1.9,1.06)+wet.bg*4.+brush.rr*1.9+drift.ga*.62;
    let basePos=start+unit*(depth*w-paintShift*.41);
    let base=pigment(basePos);
    let settle=pigment(basePos+unit*(w*.47+vec2f(.28,.22)));
    let water=clamp(.32+wet.r*.26+brush.b*.3,.14,.56)*min(depth,1.);
    let edge=smoothstep(.06,.66,length(base.rgb-colorFill.rgb));
    let red=mix(vec3f(1.),vec3f(1.17,.97,.79),edge);
    let blue=mix(vec3f(1.),vec3f(.92,.99,1.14),edge);
    // Pigments absorb successive fractions of the reflected light.
    let lower=max(base.rgb,vec3f(.025));
    let stain=pow(lower,red*water);
    let top=pow(max(colorFill.rgb,vec3f(.025)),blue*(1.-water));
    let rim=smoothstep(.08,.45,length(settle.rgb-base.rgb));
    // On blank paper both taps agree. Avoid rounding changes from
    // raising identical colors to complementary powers on every cel.
    let deposit=select(stain*top,lower,all(base.rgb==colorFill.rgb));
    color=deposit*(1.-min(1.,depth)*rim*.059);
  }
  let drawing=sheet.lineOnly>.5 || select(1.-x,x,sheet.drawing>0.)<abs(sheet.drawing);
  if(drawing){color=sheet.paper;}
  else if(sheet.contactWash>0. && sheet.border.x==0.){color=contactWash(q,color,wet.r);}
  var grain=sheet.grain;
  if(!drawing&&sheet.blackWash>0.){
    let outside=textureLoad(zMap,clamp(vec2i(start*vec2f(textureDimensions(zMap))),vec2i(0),vec2i(textureDimensions(zMap))-1),0)>=1.;
    if(outside){
      // Spatial cutouts clear to paper so wet offsets cannot pull a dark
      // fringe into the unpainted room. Lay ink only behind empty rays.
      let load=select(1.-smoothstep(.08,.42,max(color.r,max(color.g,color.b))),1.,sheet.leftCut>0.);
      var keep=1.;
      if(sheet.leftCut>0.){
        // Continue the room's world-space cut onto the empty ground at
        // the depth of the study centre, including pan, zoom and lens shift.
        let ndc=(start-.5)*vec2f(2.,-2.)*sheet.lens.w;
        let point=sheet.worldFromClip*vec4f(ndc,sheet.roomDepth,1.);
        let d=leftDistance(point.xyz/point.w,sheet.leftCut,washMap,tileSampler);
        // Extend the blank paper under the frayed silhouette.
        keep=smoothstep(.46,.56,d);
      }
      color=mix(color,mix(sheet.paper,blackGround(paperUV)*sheet.blackWash,keep),load);
      grain*=1.-.68*load*keep;
    }
  }
  // Paper drives the overall extent. Retrieve surface data along the
  // same refracted ray as the drawing, independent of pigment offsets.
  let flow=textureSampleLevel(surfaceMap,sceneSampler,start,0.);
  var opacity=1.;
  var inkWeight=1.;
  if(sheet.border.x>0.) {
    let xy=abs(uv*2.-1.);
    let ellipse=pow(pow(xy.x,5.)+pow(xy.y,5.),.2);
    let sweep=textureSampleLevel(washMap,tileSampler,
      paperUV*select(vec2f(4.,.76),vec2f(.76,4.),xy.x<xy.y)+.17,0.);
    let deckle=tooth.r*.17+dry.b*.065+dry.g*.037+(stock.r-.5)*.026+
               (sweep.b-.5)*.15+(sweep.r-.5)*.099;
    let inset=sheet.border.x;
    let follow=sheet.layers.z*flow.a;
    let rate=mix(1.,.62+flow.g*.87,follow);
    let edge=1.-.79*inset;
    let advance=(flow.r-.5)*follow*smoothstep(0.,.175,inset);
    // Accelerate over some patches, then linger on others. Outside this
    // band the edge always reaches the paper and leaves the centre whole.
    let band=1.-smoothstep(.21,.48,abs(ellipse-edge));
    let push=advance*band+(rate-1.)*clamp(ellipse-edge,-.19,.19)*band;
    let radius=ellipse+push+deckle*sheet.border.y*(1.-follow*.55)*min(1.,inset*10.);
    let width=.004+sheet.border.z*(.04+.46*inset)*rate;
    opacity=1.-smoothstep(edge-width,edge+width,radius);
    opacity=mix(1.,opacity,min(1.,inset*32.));
    let pooled=smoothstep(edge-width-.014,edge-width,radius)*(1.-smoothstep(edge-width,edge,radius));
    let load=saturate(2.4*length(sheet.paper-color));
    color=mix(sheet.paper,color*(1.-.145*pooled*load),opacity);
    inkWeight=mix(opacity,1.,sheet.border.w);
  }
  // Mask the finished painting *and* the weight of the later contour
  // pass. Keeping the depth guide intact prevents an outline at the cut.
  if(sheet.cut.x>0.) {
    let pos=vec2f(uv.x-.5,.5-uv.y)*vec2f(sheet.size.x/sheet.size.y,1.);
    let edge=dot(vec2f(-sheet.trim.y,sheet.trim.x),pos);
    let drift=sheet.trim.z*edgeOffset(.5+dot(pos,sheet.trim.xy)*sheet.size.y/sheet.size.x,sheet.edge);
    let rough=sheet.trim.w*(tooth.r*22.+dry.b*13.+dry.g*8.+(stock.r-.5)*7.);
    let distance=(edge+.5-sheet.trimHeight)*816.+drift+rough;
    let remain=smoothstep(-.56,.56,distance);
    color=mix(sheet.paper,color,remain);
    inkWeight*=remain;
  }
  let luma=dot(color,vec3f(.25,.64,.11));
  let pulp=(stock.r-.5)*(.106+.094*(1.-luma))+(stock.g-.5)*.039;
  let fiber=vec3f(pulp-stock.a*.32)+vec3f(.072,.024,-.034)*(stock.b-.5);
  if(sheet.paperPickup>0. && !drawing){
    // More pigment gathers in the tooth of dark washes. Another pass
    // across the grain adds the finer skips of a nearly dry brush while
    // leaving the high white of the sheet and unpainted meshes alone.
    let load=(1.-smoothstep(.77,.985,luma))*flow.b*opacity;
    let pickup=textureSampleLevel(stockMap,tileSampler,mat2x2f(.81,.59,-.59,.81)*paperUV*1.18+.53,0.);
    let fibres=textureSampleLevel(stockMap,tileSampler,paperUV.yx*1.79+.17,0.);
    let salt=(pickup.r-.5)*.85+.2*(pickup.g-.5)+(fibres.b-.5)*.88;
    let bristle=abs(dry.b)*.61+.18*tooth.g;
    // Preserve the darkest filled shapes and lift more grains in the
    // midtones. Keep highlights and blank reserves out of this pass.
    let detail=(.22-.12*luma+bristle)*salt*smoothstep(.005,.2,luma);
    color+=grain*sheet.paperPickup*load*(detail+vec3f(.45,.42,.44)*fiber);
  }
  return vec4f(saturate(color+grain*fiber),inkWeight);
}
`

export async function createPaperPass(device, washMap, stockMap) {
  const module = device.createShaderModule({ label: 'Watercolour paper', code: paperShader })
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Paper and ink guide',
    layout: 'auto',
    vertex: { module, entryPoint: 'cover' },
    fragment: { module, entryPoint: 'onPaper', targets: [{ format: 'rgba8unorm' }] },
    primitive: { topology: 'triangle-list' },
  })
  const worldFromClip=new Matrix4(), roomCenter=new Vector3()
  const params = new Float32Array(72)
  const buffer = device.createBuffer({
    label: 'Paper settings', size: params.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const linear = { magFilter: 'linear', minFilter: 'linear' }
  const repeat = device.createSampler({ ...linear, addressModeU: 'repeat', addressModeV: 'repeat' })
  const clamp = device.createSampler(linear)
  const wash = washMap.createView()
  const stock = stockMap.createView()
  let colorInput, depthInput, pigmentInput, group, packed, packedView

  function bind(painting, depth, marks, flow, [w,h], pigment) {
    if (pigmentInput === pigment && colorInput === painting && depthInput === depth && packed.width===w && packed.height===2*h) return
    if (packed?.width !== w || packed.height !== h * 2) {
      packed?.destroy()
      packed = device.createTexture({
        label: 'Paper above depth and pigment guides',
        size: [w, h * 2],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      })
      packedView = packed.createView()
    }
    pigmentInput = pigment
    colorInput = painting
    depthInput = depth
    group = device.createBindGroup({
      label: 'Paper textures',
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: painting.createView() },
        { binding: 2, resource: depth.createView() },
        { binding: 3, resource: wash },
        { binding: 4, resource: stock },
        { binding: 5, resource: repeat },
        { binding: 6, resource: clamp },
        { binding: 7, resource: marks.createView() },
        { binding: 8, resource: flow.createView() },
        { binding: 9, resource: pigment },
      ],
    })
  }

  function draw(encoder, painting, depth, marks, flow, settings, camera, paperColor, output, pigment, clipping, edge) {
    bind(painting, depth, marks, flow, output, pigment)
    const {theta,barrel,scale,overscan}=lensParameters(settings)
    params.set([
      ...output, camera.near, camera.far,
      paperColor[0], paperColor[1], paperColor[2], settings.lineOnly ? 1 : 0,
      settings.bleed, settings.grain,
      2 / camera.projectionMatrix.elements[5], camera.isOrthographicCamera ? 1 : 0,
      settings.topology ? -1 : clipping===3 ? 1 : 0, settings.lensExtentSq??1,settings.paperPickup??0,settings.horizon,
      theta,barrel,scale,overscan,settings.underwash,settings.registration,settings.surfaces,0,
      settings.vignette,settings.torn,settings.softness,Number(settings.keepInk),
    ])
    if(edge)params.set(edge,28)
    const roll=settings.clipRoll*Math.PI/180
    params.set([Math.cos(roll),Math.sin(roll),Number(!!edge&&settings.clipProfile),settings.clipRough,settings.bottomCut,
      settings.clay??0,settings.drawing??0,settings.dark?settings.blackWash:0,settings.leftCut??0],44)
    params.set([settings.contactWash??0,settings.contactRadius??0],54)
    if(params[52]){
      params[53]=roomCenter.set(0,2,0).project(camera).z
      worldFromClip.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse).toArray(params,56)
    }
    device.queue.writeBuffer(buffer, 0, params)
    const pass = encoder.beginRenderPass({
      label: 'Paper and ink guide',
      colorAttachments: [{
        view: packedView, loadOp: 'clear', storeOp: 'store',
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
      }],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.draw(3)
    pass.end()
    return packed
  }

  function dispose() {
    packed?.destroy()
    buffer.destroy()
  }

  return { draw, dispose }
}
