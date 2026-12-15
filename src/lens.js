// Inverse projection. Radius one is a reference corner. Keep the ray at sqrt(.2)
// fixed while interpolating from a flat sensor to an equidistant lens.
const pivot = Math.sqrt(.2)
// Match refractPage. Continue smoothly outside the picture and asymptote
// below the tangent singularity even on very tall or wide screens.
const limitSq=1+1/8
function magnification(r2,theta,barrel,scale){
  const excess=Math.max(0,r2-1)
  const bounded=Math.min(1,r2)+excess/(1+8*excess)
  const angle=Math.sqrt(bounded)*theta
  return scale*(angle?Math.tan(angle)/angle:1)+barrel*(bounded-.2)
}
export function lensParameters(settings){
  const theta = (settings.fisheye??0)*Math.PI/180
  const barrel = settings.distortion??0
  const scale = (theta ? theta*pivot/Math.tan(theta*pivot) : 1) / (settings.framing??1)
  // Bound every screen aspect so a resize never changes camera overscan.
  const maxAngle=theta*Math.sqrt(limitSq)
  const k = Math.max(1, scale*(maxAngle ? Math.tan(maxAngle)/maxAngle : 1) + Math.max(barrel*(limitSq-.2),-barrel*.2))
  // Reserve a margin so refraction never samples a clamped border.
  const overscan=Math.ceil(k*16)/16
  return {theta,barrel,scale,overscan}
}

// Arch the horizon around the centre of the fitted sheet. Increasing
// the arch stretches the lower corners and leaves the zenith in place.
function arch(point,{horizon,lensExtentSq=1},aspect,inverse=false){
  if(!horizon)return point
  const diagonal=Math.sqrt((1+aspect*aspect)/lensExtentSq)
  const x=point.x*aspect/diagonal
  const amount=horizon*Math.min(1,x*x)
  const top=Math.min(1,.48*diagonal)
  point.y=inverse?(point.y-amount*top)/(1-amount):point.y+amount*(top-point.y)
  return point
}
export function sensorPoint(point, settings, aspect=16/9){
  const {theta,barrel,scale}=lensParameters(settings)
  const p=arch(point.clone(),settings,aspect)
  const r2=(p.x*p.x*aspect*aspect+p.y*p.y)/(aspect*aspect+1)
  return p.multiplyScalar(magnification(r2*(settings.lensExtentSq??1),theta,barrel,scale))
}

// Invert the same monotone radial map for the annotations.
// Bisection stays stable at strong fisheye and for negative distortion.
export function paperPoint(sensor,settings,aspect=16/9) {
  const {theta,barrel,scale}=lensParameters(settings)
  if(!theta&&!barrel)return arch(sensor.clone().multiplyScalar(1/scale),settings,aspect,true)
  const radius=Math.hypot(sensor.x*aspect,sensor.y)/Math.hypot(aspect,1)
  if(radius<1e-8)return sensor.clone()
  let a=0,b=1
  for(let i=0;i<22;i++){
    const r=(a+b)*.5
    const projected=r*magnification(r*r*(settings.lensExtentSq??1),theta,barrel,scale)
    if(projected>radius)b=r
    else a=r
  }
  return arch(sensor.clone().multiplyScalar((a+b)*.5/radius),settings,aspect,true)
}
