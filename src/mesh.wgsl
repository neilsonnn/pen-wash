struct MeshVertex {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) weights: vec4f,
  @location(4) joints: vec4u,
  @location(5) axis: vec3f,
  @location(6) piece: vec4f,
  @location(7) undertone: f32,
  @location(8) layers: vec3f,
  @location(9) span: f32,
}

// Reproject wash anchors and guides with the same pivot as the surface.
fn drawingPoint(eye:vec4f) -> vec4f {
  if(draw.card.w<=0.){return frame.projection*eye;}
  let held=frame.heldProjection*eye;
  return vec4f(held.xy*draw.card.w+held.w*draw.card.xy,held.zw);
}

// Choose two new control offsets per pen stroke. Interpolate by the
// distance the nib travelled, pinning both endpoints. The displacement
// is across the projected stroke and leaves depth and paint untouched.
fn strokeBend(axis:vec4f,tangent:vec4f,t:f32,seed:f32) -> vec2f {
  let c=drawingPoint(draw.view*draw.model*axis);
  let d=drawingPoint(draw.view*draw.model*tangent);
  if(c.w<=.0001){return vec2f(0.);}
  let aspect=vec2f(frame.screen.x/frame.screen.y,1.);
  let dir=(d.xy-c.xy*d.w/c.w)*aspect/c.w;
  let span=length(dir);
  let normal=vec2f(-dir.y,dir.x)/max(.00001,span);
  // Foreshortening and short marks (eye corners, hatch tips) get
  // proportionally less freedom than a long jacket or brim stroke.
  let freedom=smoothstep(0.,.18,span);
  var h=fract(vec3f(seed*147.,frame.screen.w,seed*89.)*vec3f(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  let controls=fract((h.xx+h.yz)*h.zy)*2.-1.;
  let arc=4.*t*(1.-t)*mix(controls.x,controls.y,t);
  return normal/aspect*(2./816.)*(.45*frame.penShift*freedom*arc)*c.w;
}

fn deform(v: MeshVertex) -> Vertex {
  var skin:mat4x4f;
  if(draw.params.x>.5){
    skin=bones[v.joints.x]*v.weights.x + bones[v.joints.y]*v.weights.y
       + bones[v.joints.z]*v.weights.z + bones[v.joints.w]*v.weights.w;
  }
  // A continuous bend field in drawing space. The same coordinate always
  // receives the same displacement, including duplicate vertices on UV seams.
  var rest=mix(v.position,v.axis,draw.params.y);
  if(draw.info.w==1. && draw.params.z<0.){
    // Keep the authored taper through skinning. Animated pressure
    // is applied once on paper after combining all strokes.
    var pressure=1.;
    // Only explicitly marked contour accents have this guide. Use a
    // single facing angle per tapered ring, including its seam vertex.
    if(v.undertone<0. && frame.style.w>0.){
      var guide=vec4f(v.layers,0.);
      var center=vec4f(v.axis,1.);
      if(draw.params.x>.5){guide=skin*guide;center=skin*center;}
      let n=normalize((draw.normalView*guide).xyz);
      let eye=select(normalize(-(draw.view*draw.model*center).xyz),vec3f(0.,0.,1.),frame.blank[1].w>.5);
      pressure*=1.-smoothstep(.15,.46,abs(dot(n,eye)));
    }
    rest=v.axis+(v.position-v.axis)*((1.-draw.params.y)*pressure);
  }
  let p=rest*frame.optics.z;
  let bow=sin(27.*p.yzx+sin(p.zxy*34.))*0.79 + cos(p.zxy*57.+sin(85.*p.xyz))*.39;
  let rake=sin(149.*p.yzx+.74*cos(p.zxy*94.))*.18 + cos(314.*p.xyz)*.062;
  let warp=frame.optics.y*.0011/frame.optics.z;
  var pos=vec4f(rest+(bow+rake)*warp,1.);
  var anchor=vec4f(v.piece.xyz,1.);
  var normal=vec4f(v.normal,0.);
  var front=vec4f(0.,0.,1.,0.);
  if(draw.params.x>0.5) {
    pos=skin*pos;
    anchor=skin*anchor;
    normal=skin*normal;
    front=skin*front;
  }
  let world=draw.model*pos;
  var eye=draw.view*world;
  if(draw.params.z>.5) {
    let center=draw.view*draw.model[3];
    eye=center+vec4f(pos.x*length(draw.model[0].xyz),pos.y*length(draw.model[1].xyz),0.,0.);
  }
  var clip=drawingPoint(eye);
  if(draw.card.w>0.){
    // Depth is transported separately for surface contacts.
    let live=frame.projection*(eye+vec4f(0.,0.,draw.card.z,0.));
    clip.z=live.z*clip.w/max(.0001,live.w);
  }
  if(v.span<0. && frame.penShift>0. && draw.info.w==1. && draw.base.w<.5){
    var center=vec4f(v.axis,1.);
    var tangent=vec4f(v.piece.xyz,0.);
    if(draw.params.x>.5){center=skin*center;tangent=skin*tangent;}
    let offset=strokeBend(center,tangent,v.piece.w,-v.span);
    clip=vec4f(clip.xy+offset,clip.zw);
  }
  var result: Vertex;
  // Three's default camera projects clip depth to [-w, w]. WebGPU uses [0, w].
  result.pos=vec4f(clip.xy/frame.optics.x,(clip.z+clip.w)*.5,clip.w);
  result.N=(draw.normalView*normal).xyz;
  result.forward=(draw.normalView*front).xyz;
  result.view=-eye.xyz;
  // Carry the anchor through the same joints as each point on the
  // garment. A bent elbow therefore pulls its patch around the arm.
  let origin=drawingPoint(draw.view*draw.model*anchor);
  result.anchor=vec4f(origin.xy,origin.w,v.piece.w);
  result.undertone=v.undertone;
  result.layers=v.layers;
  result.span=v.span*frame.mode.w;
  result.center=v.piece.xyz;
  result.rest=v.position;
  result.axis=v.normal;
  result.world=world.xyz;
  result.uv=vec2f(v.uv.x,1.-v.uv.y);
  return result;
}

@vertex fn mesh(v:MeshVertex) -> Vertex {return deform(v);}

// clipFromWorld maps a world point into the fixed scene frame or a
// frame attached to this actor. Use the fixed paper texture here. A new
// pigment exposure or a different camera must not move the cut.
fn cutDistance(v:Vertex) -> f32 {
  var side=1.;
  if(frame.leftCut>0.){
    side=leftDistance(v.world,frame.leftCut,washMap,washSampler);
  }
  if(frame.clip.x==0.){return side;}
  let p=(draw.clipFromWorld*vec4f(v.world,1.)).xyz;
  // Sweep the same bristle path through the depth of the figure so the
  // reverse side of a sleeve cannot peek through the white cut.
  let uv=p.xy+vec2f(.124,.31)*p.x;
  let dry=textureSampleLevel(washMap,washSampler,uv*2.27,0.)-.5;
  let tooth=textureSampleLevel(washMap,washSampler,uv*.91,0.)-.5;
  let rag=frame.clip.z*(dry.g*8.+dry.b*14.+tooth.r*22.+dry.a*6.);
  let drift=frame.clip.w*edgeOffset(.5+p.x*(816./1456.),frame.edge);
  return min(side,p.y+.5-frame.clip.y+(rag+drift)/816.);
}

@group(2) @binding(0) var decal: texture_2d<f32>;
@group(2) @binding(1) var decalSampler: sampler;
// The same antialiased layer carries pen lines and solid spots of ink.
// Keep the latter intact through a pen lift, even at a subpixel size.
struct Mark {
  @location(0) color: vec4f,
  @location(1) fill: f32,
}
@fragment fn lettering(v:Vertex) -> Mark {
  let print=textureSample(decal,decalSampler,v.uv);
  if(print.a<.27 || cutDistance(v)<0.){ discard; }
  return Mark(vec4f(print.rgb,1.),1.);
}
@fragment fn lightSprite(v:Vertex) -> @location(0) vec4f {
  // A translucent volume carries a thin pigment edge as it turns.
  // The lookup runs along its length and from grazing angle to centre.
  let volume=draw.base.w>1.5;
  var uv=v.uv;
  if(volume){
    let eye=select(normalize(v.view),vec3f(0.,0.,1.),frame.blank[1].w>.5);
    uv.y=abs(dot(normalize(v.N),eye));
  }
  let dab=textureSample(decal,decalSampler,uv);
  if(cutDistance(v)<0.){discard;}
  let strength=dab.a*draw.params.w;
  let tint=select(draw.base.rgb,dab.rgb,volume);
  return vec4f(tint*strength,select(0.,strength,draw.base.w>.5));
}

@fragment fn drawing(v:Vertex) -> Mark {
  if(cutDistance(v)<0.){discard;}
  return Mark(vec4f(draw.base.rgb,1.),draw.base.w);
}

// Render the same bent vertices, weighted bones and view-independent
// silhouettes into the key light's depth buffer.
@vertex fn lightMesh(v:MeshVertex) -> Vertex {
  var result=deform(v);
  let p=frame.fromLight*vec4f(result.world,1.);
  result.pos=vec4f(p.xy,(p.z+p.w)*.5,p.w);
  return result;
}
@fragment fn shadowCut(v:Vertex) {
  if(cutDistance(v)<0.){discard;}
}
