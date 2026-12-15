// Map a pixel on the paper to its ray in the overscanned camera. The guide
// and pigment must use the same optics. Paper grain stays flat on the page.
fn sensorUV(uv:vec2f, size:vec2f, extentSq:f32, lens:vec4f, horizon:f32) -> vec2f {
  var delta=uv-.5;
  if(horizon>0.){
    let diagonal=sqrt(dot(size,size)/extentSq);
    let x=2.*delta.x*size.x/diagonal;
    let top=min(.5,.24*diagonal/size.y);
    delta.y-=horizon*min(1.,x*x)*(delta.y+top);
  }
  let radial=delta*size;
  // Same bounded radial extension as lens.js. The reference retains
  // its exact rays and the added field has no foldover at the corners.
  let radius=4.*dot(radial,radial)*extentSq/dot(size,size);
  let excess=max(radius-1.,0.);
  let r2=min(radius,1.)+excess/(1.+8.*excess);
  let angle=lens.x*sqrt(r2);
  let ratio=select(1.,tan(angle)/max(angle,1e-6),angle>1e-6);
  let k=lens.z*ratio+lens.y*(r2-.2);
  return .5+delta*(k/lens.w);
}
