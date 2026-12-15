import { Quaternion, Vector3 } from 'three'
import { loadRapier } from './rapier.js'

const timestep=1/120
const zero=new Vector3()
const low=new Vector3(-2,0,-2), high=new Vector3(2,4,2)
const spinDrag=.52

export async function createBoxPhysics(parts){
  const R=await loadRapier()
  const world=new R.World({x:0,y:-9.81,z:0})
  world.timestep=timestep
  world.numSolverIterations=6
  world.maxCcdSubsteps=3

  // Overlap the wall ends at the corners. The open side of the drawing
  // has a clear retaining pane so even a fast throw stays in the study.
  for(const axis of ['x','y','z'])for(const sign of [-1,1]){
    const center=new Vector3(0,2,0), half=new Vector3(2.2,2.2,2.2)
    center[axis]+=sign*2.2
    half[axis]=.2
    world.createCollider(R.ColliderDesc.cuboid(...half).setTranslation(...center)
      .setFriction(.72).setRestitution(.08))
  }

  const bodies=new Map()
  for(const {mesh,size,radius} of parts){
    const start=mesh.position.clone(), rotation=mesh.quaternion.clone()
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(...start).setRotation(rotation).setCcdEnabled(true)
      .setLinearDamping(.18).setAngularDamping(spinDrag))
    const collider=radius?R.ColliderDesc.ball(radius):R.ColliderDesc.cuboid(...size.map(n=>n*.5))
    world.createCollider(collider.setFriction(.65).setRestitution(radius?.57:.14),body)
    bodies.set(mesh,{mesh,body,start,rotation})
  }

  let held=null, lag=0, disposed=false
  const anchor=new Vector3(), target=new Vector3(), point=new Vector3()
  const lever=new Vector3(), impulse=new Vector3(), orientation=new Quaternion()
  let leverage=0

  function release(){
    if(!held)return
    held.body.setAngularDamping(spinDrag)
    held=null
  }

  function grab(mesh,hit){
    release()
    held=bodies.get(mesh)??null
    if(!held)return false
    const {body}=held
    anchor.copy(hit).sub(body.translation()).applyQuaternion(orientation.copy(body.rotation()).invert())
    target.copy(hit).clamp(low,high)
    // Bound the rotational contribution to point acceleration. A small
    // box or a long lever at a far corner otherwise overdrives the drag.
    const {x,y,z}=body.principalInertia()
    leverage=Math.min(.4,1.6*Math.min(x,y,z)/(body.mass()*Math.max(1e-6,anchor.lengthSq())))
    body.setAngularDamping(8)
    body.wakeUp()
    return true
  }

  function move(p){
    if(held)target.copy(p).clamp(low,high)
  }

  function pull(){
    const {body}=held
    lever.copy(anchor).applyQuaternion(orientation.copy(body.rotation()))
    point.copy(body.translation()).add(lever)
    // Damped spring at the actual pick point. Limit both travel speed
    // and per-step impulse, keeping contact resolution in Rapier.
    impulse.subVectors(target,point).multiplyScalar(22).clampLength(0,8)
      .sub(body.velocityAtPoint(point)).multiplyScalar(.36).clampLength(0,1.2)
      .multiplyScalar(body.mass())
    point.addScaledVector(lever,leverage-1)
    body.applyImpulseAtPoint(impulse,point,true)
  }

  function step(dt,publish=true){
    if(disposed||dt<=0||!Number.isFinite(dt))return
    lag+=Math.min(.1,dt)
    while(lag>=timestep){
      if(held)pull()
      world.step()
      lag-=timestep
    }
    if(!publish)return
    for(const {mesh,body} of bodies.values()){
      mesh.position.copy(body.translation())
      mesh.quaternion.copy(body.rotation()).normalize()
    }
  }

  function reset(){
    release()
    lag=0
    for(const {mesh,body,start,rotation} of bodies.values()){
      body.setTranslation(start,true)
      body.setRotation(rotation,true)
      body.setLinvel(zero,true)
      body.setAngvel(zero,true)
      mesh.position.copy(start)
      mesh.quaternion.copy(rotation)
    }
  }

  function dispose(){
    if(disposed)return
    release()
    bodies.clear()
    world.free()
    disposed=true
  }
  return {step,reset,grab,move,release,dispose,get held(){return held?.mesh??null}}
}
