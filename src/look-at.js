import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { facing,orient,world } from './humanoid.js'

const {clamp,smoothstep}=MathUtils
const glance=[
  // onset, hold duration, horizontal and vertical angles, head follow
  [2.64,1.19,.57,-.217,.59],
  [7.36,.78,-.347,.156,.42],
  [12.92,1.76,.726,-.086,.67],
  [18.47,1.14,.243,.264,.51]
]
const duration=24.2
function gesture(t,lag,attack,hold,release){
  return smoothstep(t,lag,lag+attack)*(1-smoothstep(t,hold+lag,hold+lag+release))
}

// The ocular saccade precedes the head. Express the residual aim in the
// moving head frame so the gaze stays on target during the follow-through.
// All timing is a function of the timeline, including reverse stepping.
export function attention(seconds){
  const t=seconds%duration
  for(const [start,hold,x,y,follow] of glance){
    const dt=t-start
    if(dt<0||dt>hold+1.14)continue
    const head=follow*gesture(dt,.093,.52,hold,.84)
    const aim=gesture(dt,0,.103,hold+.055,.28)
    return {yaw:x*aim,pitch:y*aim,headYaw:x*head,headPitch:y*head}
  }
  return {yaw:0,pitch:0,headYaw:0,headPitch:0}
}

export function eyelids(seconds){
  const t=seconds%duration
  let open=1
  for(const blink of [2.51,5.87,9.02,12.77,16.83,17.16,21.45]){
    // Hold the closed drawing through one whole exposure on twos.
    // The offset portrait and a seek between frames must also catch it.
    open-=gesture(t-blink,-.046,.089,.173,.13)
  }
  return clamp(open,0,1)
}

// +Z is the model's local forward. Targets may be world-space points
// (e.g. a scene partner) or a direction for an orthographic camera.
export function makeLookAt({neck,head,restNeck,restHead,eyes,follow=1,downLimit,frame}){
  const inverse=restHead.clone().invert()
  const up=new Vector3(0,1,0).applyQuaternion(inverse)
  const target=new Vector3(), neutral=new Quaternion()
  const toRig=frame&&new Matrix4()
  return function lookAt({time=0,eyeTime=time,point,direction,idle=false,open=1}={}){
    const pose=attention(idle?time:0)
    let {headYaw,headPitch}=pose
    let {yaw,pitch}=idle&&eyeTime!==time?attention(eyeTime):pose
    if(point||direction){
      orient(neck,restNeck,frame)
      if(direction)target.copy(direction)
      else target.copy(point).sub(world(head))
      if(frame){
        frame.updateWorldMatrix(true,false)
        target.transformDirection(toRig.copy(frame.matrixWorld).invert())
      }
      target.applyQuaternion(inverse).normalize()
      yaw=clamp(Math.atan2(target.x,target.z),-.78,.78)
      pitch=clamp(-Math.asin(clamp(target.y,-1,1)),-.41,.41)
      const reach=1-smoothstep(target.z*-1,.18,.82)
      yaw*=reach
      pitch*=reach
      headYaw=yaw*.67
      headPitch=pitch*.63
    }
    // A supported chin has less reach. The eyes take the remaining aim.
    headYaw*=follow
    headPitch*=follow
    if(downLimit!=null){
      // An inclined head lowers its chin as it turns toward the high
      // shoulder. Limit the forward vector in world space, solving for
      // the local pitch after yaw. The eyes still aim at the full target.
      const a=up.x*Math.sin(headYaw)+up.z*Math.cos(headYaw)
      const length=Math.hypot(a,up.y)
      const limit=Math.atan2(a,up.y)+Math.asin(Math.min(1,Math.sin(downLimit)/length))
      const ease=Math.max(0,.067-Math.abs(limit-headPitch))
      headPitch=Math.min(limit,headPitch)-ease*ease/(4*.067)
    }
    const delta=facing(headYaw,headPitch,-.104*headYaw)
    const nape=neutral.identity().slerp(delta,.19)
    orient(neck,restNeck.clone().multiply(nape),frame)
    orient(head,restHead.clone().multiply(delta),frame)
    target.set(0,0,1).applyQuaternion(facing(yaw,pitch)).applyQuaternion(delta.invert())
    const x=clamp(Math.atan2(target.x,target.z),-.38,.38)
    const y=clamp(-Math.asin(clamp(target.y,-1,1)),-.17,.17)
    eyes(x,y,open,!!(point||direction))
  }
}
