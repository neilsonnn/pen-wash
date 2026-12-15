import { Plane,Raycaster,Vector2,Vector3 } from 'three'
import { sensorPoint } from './lens.js'

// Capture before OrbitControls so a single pointer either grabs a rigid body
// or orbits the drawing. An empty part of the paper always allows orbiting.
export function grabControls(art,{lab,camera},settings,orbit,canGrab){
  const controller=new AbortController()
  const capture={capture:true,signal:controller.signal}
  const ray=new Raycaster(), plane=new Plane()
  const pointer=new Vector2(), normal=new Vector3(), target=new Vector3()
  let id=null, cursorDepth=0, hover=null
  const meshes=lab.parts.map(p=>p.mesh)
  const pickables=[...meshes,...lab.walls,lab.panel]

  function aim(e){
    const rect=art.getBoundingClientRect()
    pointer.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height)
    camera.updateMatrixWorld()
    ray.setFromCamera(sensorPoint(pointer,settings,rect.width/rect.height),camera)
  }
  function hit(e){
    if(!lab.physics||!canGrab())return
    aim(e)
    const first=ray.intersectObjects(pickables,false)[0]
    if(first&&meshes.includes(first.object))return first
  }
  function follow(){
    plane.setFromNormalAndCoplanarPoint(normal,target.copy(camera.position).addScaledVector(normal,cursorDepth))
    if(ray.ray.intersectPlane(plane,target))lab.physics.move(target)
  }
  function down(e){
    if(!canGrab())return
    if(id!==null){e.stopImmediatePropagation();return}
    if(!e.isPrimary||e.button!==0||e.ctrlKey||e.shiftKey)return
    const point=hit(e)
    if(!point||!lab.physics.grab(point.object,point.point))return
    e.preventDefault()
    e.stopImmediatePropagation()
    orbit.enabled=false
    id=e.pointerId
    art.setPointerCapture(id)
    camera.getWorldDirection(normal)
    cursorDepth=target.subVectors(point.point,camera.position).dot(normal)
    art.classList.remove('canGrab')
    art.classList.add('holding')
  }
  function move(e){
    if(id!==null){
      if(e.pointerId===id){aim(e);follow()}
      e.stopImmediatePropagation()
    }else if(!e.buttons){
      hover=e.pointerType==='touch'?null:e
      draw()
    }
  }
  function wheel(e){
    if(id===null)return
    e.preventDefault()
    e.stopImmediatePropagation()
    aim(e)
    const distance=orbit.getDistance()
    const step=e.deltaMode===0?.004:.09
    cursorDepth=Math.min(distance+2,Math.max(.2,distance-2,cursorDepth+e.deltaY*step))
    follow()
  }
  function end(e){
    if(id===null||(e?.pointerId!=null&&e.pointerId!==id))return
    const pointerId=id
    id=null
    lab.physics.release()
    if(art.hasPointerCapture(pointerId))art.releasePointerCapture(pointerId)
    orbit.enabled=canGrab()
    art.classList.remove('holding','canGrab')
    hover=e?.type==='pointerup'&&e.pointerType!=='touch'?e:null
    draw()
  }
  function draw(){
    if(id===null)art.classList.toggle('canGrab',!!(hover&&hit(hover)))
  }
  art.addEventListener('pointerdown',down,capture)
  art.addEventListener('pointermove',move,capture)
  art.addEventListener('pointerleave',()=>{hover=null;art.classList.remove('canGrab')},capture)
  art.addEventListener('wheel',wheel,{...capture,passive:false})
  for(const type of ['pointerup','pointercancel','lostpointercapture'])art.addEventListener(type,end,capture)
  window.addEventListener('blur',end,capture)
  function dispose(){
    end()
    controller.abort()
    art.classList.remove('canGrab','holding')
  }
  return {draw,end,dispose}
}
