import { frameAt, timelineFps, washExposure, washTiming } from './wash-cycle.js'

export const defaultCharacterTiming={headFrames:2,handFrames:3,eyeFrames:2}

// Each entry is the duration of one drawing. Repeating a pattern advances
// the pose by its actual duration, so changing rhythm never changes speed.
export const rhythms={twos:[2],threes:[3],fours:[4],stutter:[2,2,5,3]}
export function exposureAt(seconds,rhythm='threes'){
  const holds=rhythms[rhythm]
  const period=holds.reduce((sum,n)=>sum+n,0)
  const frame=frameAt(seconds)
  const repeat=Math.floor(frame/period)
  let start=repeat*period,index=repeat*holds.length
  for(const n of holds){
    if(frame<start+n)break
    start+=n
    index++
  }
  return {time:start/timelineFps,index}
}

// Orbit controls can emit several changes and return to the same view
// within a hold. Only a different sampled transform gets a new drawing.
function cameraChanged(a,b){
  return a.position.distanceToSquared(b.position)>1e-14 ||
    1-Math.abs(a.quaternion.dot(b.quaternion))>1e-14 ||
    Math.abs(a.zoom-b.zoom)>1e-7
}

// A pose can change inside a held camera angle. Keep that angle available
// to the gaze and facial strokes as well as to the GPU's marked meshes.
export function createPlayback(){
  let lastTime,lastAngle,heldView,shifted=false,viewId=0
  let ink=0,wash
  return {
    get pending(){return shifted},
    sample(seconds,settings,{force=false,moved=false,viewSeconds=seconds,camera}={}){
      const {cardOrbit,animationRhythm,cardRhythm,cameraRedraw,refresh24}=settings
      const pose=cardOrbit?exposureAt(seconds,animationRhythm):null
      const time=pose?.time??seconds
      const angle=cardOrbit||cameraRedraw?exposureAt(viewSeconds,cardRhythm??'fours').index:null
      let redraw=!cardOrbit||force||lastAngle==null
      if(angle!==null&&(force||angle!==lastAngle)){
        const changed=camera&&heldView?cameraChanged(camera,heldView):shifted||moved
        if(changed&&cameraRedraw&&heldView)viewId++
        redraw||=changed
        if(camera){
          if(!heldView)heldView=camera.clone(false)
          else if(force||changed)heldView.copy(camera,false)
        }
        shifted=false
      }else{
        // Include the final position of a short drag, even while paused.
        shifted=angle!==null&&(shifted||moved)
      }
      lastAngle=angle
      const update=redraw||time!==lastTime
      lastTime=time
      // The set follows every move. Its ink and pigment use the very
      // same exposure as the actors, regardless of which meshes rotate.
      let present=update||moved
      if(cameraRedraw||refresh24||cardOrbit){
        const sheet=refresh24?washExposure(seconds,timelineFps):0
        const stamp=cameraRedraw||refresh24?(cameraRedraw?viewId*251:0)+sheet:pose.index
        present||=wash?.base!==stamp
        ink=stamp%4096
        wash={cel:stamp,base:stamp,motion:stamp}
      }else{
        ink=washExposure(seconds,settings.inkRedraw,ink)%4096
        wash=washTiming(seconds,settings.redraw,settings.repaintMotion,wash,settings.motionFrames)
      }
      return {time,update,redraw,present,ink,wash,view:cardOrbit?heldView:camera}
    }
  }
}

// Absolute exposure boundaries give the same drawing on a seek or a dropped
// display frame. An unbound rig or a zero hold samples continuous motion.
export function characterTime(seconds,settings){
  if(settings?.cardOrbit){
    const {time}=exposureAt(seconds,settings.animationRhythm)
    return {body:time,hand:time,eyes:time}
  }
  const {headFrames,handFrames,eyeFrames}=settings??{}
  const frame=frameAt(seconds)
  const held=(n,offset=0)=>n?(Math.floor((frame-offset)/n)*n+offset)/timelineFps:seconds
  // When both are on twos, use odd drawings for the hand so it follows
  // the head by one frame, including across the loop seam.
  const stagger=headFrames===2&&handFrames===2
  return {body:held(headFrames),hand:held(handFrames,stagger?1:0),eyes:held(eyeFrames)}
}
