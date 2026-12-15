import { Raycaster, Vector2, Vector3 } from 'three'
import { paperPoint } from './lens.js'

// World-space pointer travel. Only the grab target moves along these paths.
// Contact, spin and the landing all come from the same spring as the mouse.
const actions=[
  {part:'ball',down:.96,up:2.65,delta:[.86,1.84,-.17]},
  {part:'low',down:4.18,up:5.99,delta:[.12,1.5,-.26]}
]

function smooth(t){
  const x=Math.min(1,Math.max(0,t))
  return x*x*(3-2*x)
}

export function createGrabTrack(lab,camera){
  const physics=lab.physics
  const ray=new Raycaster(), ndc=new Vector2()
  const start=new Vector3(), cursor=new Vector3(), from=new Vector3(1.1,1.54,1.85)
  const destination=new Vector3(), delta=new Vector3()
  const anchor=new Vector3()
  function contact(){
    const mesh=physics.held
    if(mesh)cursor.copy(anchor).applyQuaternion(mesh.quaternion).add(mesh.position)
  }
  let tick=-1,index=0,last=0
  function reset(){
    physics.reset()
    tick=0
    index=last=0
    from.set(1.1,1.54,1.85)
    cursor.copy(from)
  }
  function advance(t){
    const action=actions[index]
    if(!action){
      cursor.lerpVectors(from,destination.set(2.15,1.52,1.75),smooth((t-last)/1.26))
      return
    }
    const {part,down,up}=action
    if(!physics.held){
      const mesh=lab[part]
      mesh.updateMatrixWorld()
      camera.updateMatrixWorld()
      destination.copy(mesh.position).project(camera)
      ray.setFromCamera(ndc.set(destination.x,destination.y),camera)
      const hit=ray.intersectObject(mesh,false)[0]
      if(!hit)return
      cursor.lerpVectors(from,hit.point,smooth((t-last)/(down-last-.09)))
      if(t<down)return
      start.copy(hit.point)
      anchor.copy(start)
      mesh.worldToLocal(anchor)
      physics.grab(mesh,start)
    }
    const u=smooth((t-down-.07)/(up-down-.26))
    cursor.copy(start).addScaledVector(delta.fromArray(action.delta),u)
    cursor.x+=Math.sin(Math.PI*u)*(index?-.57:-.26)
    cursor.y+=.28*Math.sin(Math.PI*u)
    physics.move(cursor)
    if(t>=up){
      contact()
      physics.release()
      from.copy(cursor)
      last=t
      index++
    }
  }
  // Integrate the same substeps when playing, pausing or seeking. Jumping
  // backwards restarts the short simulation so releases cannot be missed.
  function seek(seconds){
    const end=Math.round(seconds*120)
    if(tick<0||end<tick)reset()
    while(tick<end){
      advance(++tick/120)
      physics.step(1/120)
    }
    contact()
    return {cursor,held:physics.held,opacity:smooth((seconds-.17)/.25)*(1-smooth((seconds-6.53)/.64))}
  }
  return {seek,release:physics.release}
}

export function showGrabTrack(art,{lab,camera},settings){
  const track=createGrabTrack(lab,camera)
  const marker=document.createElement('div')
  marker.className='reelHand'
  marker.setAttribute('aria-hidden','true')
  marker.innerHTML=`<svg viewBox="0 0 32 32" fill="#fffdf6" stroke="#211f29" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">
    <path class="open" d="M10 27c-2-4-6-8-6-11 0-2 2-3 4-1l3 3V5a2 2 0 0 1 4 0v8-2a2 2 0 0 1 4 0v3-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5c0 4-3 6-3 9H11Z"/>
    <path class="closed" d="M9 25c-1-3-6-7-6-10 0-2 2-3 5-1v-3a2.5 2.5 0 0 1 5 0v2-4a2.5 2.5 0 0 1 5 0v4-3a2.5 2.5 0 0 1 5 0v4-2a2.5 2.5 0 0 1 5 0v5c0 5-4 7-4 10H10Z"/>
  </svg>`
  art.append(marker)
  const projected=new Vector3(),ndc=new Vector2()
  function draw(t){
    const {cursor,held,opacity}=track.seek(t)
    const p=projected.copy(cursor).project(camera)
    const uv=paperPoint(ndc.set(p.x,p.y),settings,art.clientWidth/art.clientHeight)
    marker.classList.toggle('gripping',!!held)
    marker.style.cssText='left:'+(50+50*uv.x)+'%;top:'+(50-50*uv.y)+'%;opacity:'+opacity
  }
  return {draw,dispose(){track.release();marker.remove()}}
}
