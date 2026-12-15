// Everything below works in camera space. The projection already includes
// zoom. The depth buffer covers the larger, undistorted overscan rectangle.
fn clayDistance(d:f32) -> f32 {
  let n=sheet.clip.x;
  let f=sheet.clip.y;
  return select(n*f/(f*(1.-d)+n*d),mix(n,f,d),sheet.ortho>.5);
}

fn clayPoint(pixel:vec2i,res:vec2i,span:vec2f,d:f32) -> vec3f {
  let xy=((vec2f(pixel)+.5)/vec2f(res)-.5)*span;
  let z=clayDistance(d);
  return vec3f(xy*select(z,1.,sheet.ortho>.5),-z);
}

fn clayNeighbour(pixel:vec2i,res:vec2i,span:vec2f) -> vec3f {
  let p=clamp(pixel,vec2i(0),res-1);
  return clayPoint(p,res,span,textureLoad(zMap,p,0));
}

// Blend opposite derivatives on smooth surfaces. At an occluding contour,
// prefer the side that extrapolates through the centre. Raw depth is affine
// on projected triangles, even for a perspective camera.
fn clayTangent(p:vec2i,step:vec2i,res:vec2i,span:vec2f,origin:vec3f,unit:f32) -> vec3f {
  let a=origin-clayNeighbour(p-step,res,span);
  let b=clayNeighbour(p+step,res,span)-origin;
  let da=origin.z-clayNeighbour(p-step*2,res,span).z;
  let db=clayNeighbour(p+step*2,res,span).z-origin.z;
  let ea=min(abs(da-2.*a.z),abs(a.z))+.08*abs(a.z)+.025*unit;
  let eb=min(abs(db-2.*b.z),abs(b.z))+.08*abs(b.z)+.025*unit;
  let slope=mix(a,b,ea*ea/(ea*ea+eb*eb));
  let across=vec3f(vec2f(step)*vec2f(unit,-unit),0.);
  // One-pixel-wide details have no usable derivative in one direction.
  return mix(across,slope,select(1.-smoothstep(9.,18.,abs(slope.z)/unit),0.,dot(slope,slope)<unit*unit*.025));
}

fn unpackNormal(encoded:vec2f)->vec3f {
  let oct=encoded*2.-1.;
  let z=1.-abs(oct.x)-abs(oct.y);
  let folded=(1.-abs(oct.yx))*select(vec2f(-1.),vec2f(1.),oct>=vec2f(0.));
  return normalize(vec3f(select(oct,folded,z<0.),z));
}

fn clayAt(uv:vec2f) -> vec3f {
  let res=vec2i(textureDimensions(zMap));
  let p=clamp(vec2i(uv*vec2f(res)),vec2i(0),res-1);
  let depth=textureLoad(zMap,p,0);
  let info=textureLoad(surfaceMap,p,0);
  // A sealed cut writes depth for occlusion but has no visible surface.
  if(depth>=1. || info.a==0.){return vec3f(.966,.965,.962);}

  let span=vec2f(sheet.size.x/sheet.size.y,-1.)*sheet.viewHeight*sheet.lens.w;
  let origin=clayPoint(p,res,span,depth);
  let height=sheet.viewHeight*select(-origin.z,1.,sheet.ortho>.5);
  let unit=height*sheet.lens.w/f32(res.y);
  var n:vec3f;
  var contact=1.;
  if(sheet.border.x==0.){
    if(info.a>=.5){contact=info.a*2.-1.;}
    n=unpackNormal(info.rg);
  }else{
    // The paper edge occupies RG, so recover normals locally from depth.
    let right=clayTangent(p,vec2i(1,0),res,span,origin,unit);
    let up=clayTangent(p,vec2i(0,-1),res,span,origin,unit);
    n=normalize(cross(right,up)+vec3f(0.,0.,unit*unit*.0001));
  }
  let v=select(normalize(-origin),vec3f(0.,0.,1.),sheet.ortho>.5);

  // Deterministic spiral with extra points close to the contact. Reject
  // distant foreground objects and rays tangent to the local surface.
  let reach=.092*height;
  // Interleave the spiral over adjacent pixels so a long straight
  // occluder does not leave duplicate outlines on the receiving wall.
  let angle=6.283185*fract(52.982*fract(dot(vec2f(p),vec2f(.06711,.005837))));
  var direction=vec2f(cos(angle),sin(angle));
  var obscurance=0.;
  for(var i=0;i<64;i++){
    let t=(f32(i)+.5)/64.;
    let r=1.35+t*t*reach/unit;
    let q=p+vec2i(round(direction*r));
    let delta=clayNeighbour(q,res,span)-origin;
    let distanceSq=dot(delta,delta);
    let cosine=(dot(n,delta)-unit*.14)*inverseSqrt(distanceSq+unit*unit*.25);
    let fade=1.-smoothstep(.018,1.,distanceSq/(reach*reach));
    obscurance+=max(0.,cosine-.042)*fade;
    direction=mat2x2f(-.737369,.675490,-.675490,-.737369)*direction;
  }
  let ao=contact*exp(-4.9*obscurance/64.);
  let key=normalize(vec3f(-.58,.82,.59));
  let diffuse=smoothstep(-.5,1.,dot(n,key));
  let ambient=.5+.5*n.y;
  let rim=pow(1.-saturate(dot(n,v)),3.);
  let sheen=pow(saturate(dot(n,normalize(key+v))),24.);
  let shade=vec3f(.427,.449,.485)+vec3f(.117,.117,.11)*ambient;
  let lit=mix(shade,vec3f(.949,.922,.881),diffuse);
  let bounce=vec3f(.053,.067,.089)*rim+.045*sheen;
  let fill=1.-.075*smoothstep(.22,1.,uv.y);
  return saturate((lit+bounce)*fill*mix(vec3f(.21,.256,.32),vec3f(1.),ao));
}
