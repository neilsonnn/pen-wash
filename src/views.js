import { Box3, Vector3 } from 'three'

const presets={
  'blue-boss':[['Blue boss','Blue boss']],
  boss:[
    ['The boss','Boss · central'],['Left portrait','Boss · profile'],['Right portrait','Boss · eyes closed'],
  ],
}

// A little figure eight with a secondary bounce. Always sample relative
// to the opening angle so the loop closes even after a dropped frame.
export function makeTurnaround(orbit){
  const yaw=orbit.getAzimuthalAngle(),pitch=orbit.getPolarAngle()
  const radius=orbit.getDistance()
  let seconds=0
  return elapsed=>{
    seconds=(seconds+elapsed)%6
    const phase=seconds*Math.PI/3
    const sweep=.25*Math.sin(phase)+.018*Math.sin(2*phase)+.012*Math.sin(4*phase)
    const bob=.064*Math.sin(2*phase)-.013*Math.sin(5*phase)
    orbit.object.position.setFromSphericalCoords(radius,pitch-bob,yaw-sweep).add(orbit.target)
    orbit.update()
  }
}

export function makeViews({scene,camera},id,orbit){
  const list=presets[id]||[]
  const background=scene.background
  const visible=scene.children.map(c=>c.visible)
  const distance=orbit.getDistance()
  let active=0,minAspect=0
  function set(i=0,portrait=false,reserve=null){
    active=i
    minAspect=0
    scene.children.forEach((c,j)=>c.visible=visible[j])
    scene.background=background
    if(!list.length){orbit.reset();return}
    orbit.minZoom=id==='boss'?.12:.35
    orbit.maxZoom=id==='boss'?12:5
    orbit.minDistance=distance*.18
    orbit.maxDistance=distance*2.1
    orbit.reset()
    if(!i)return
    const [,where,aim]=list[i-1]
    if(aim){
      orbit.target.fromArray(aim)
      camera.position.fromArray(where)
    }else{
      const root=scene.getObjectByName(where)
      if(!root)return
      scene.background=null
      for(const child of scene.children)child.visible=child===root
      const bounds=new Box3().setFromObject(root,true)
      const head=root.getObjectByName('Head')
      const size=bounds.getSize(new Vector3())
      let height=portrait?size.y*(id==='boss'?.24:.34):size.y*1.16
      const focus=bounds.getCenter(orbit.target)
      if(reserve){
        // Keep the entire painted region centered while circling the model.
        // The paper boundary and focal point stay put through the rotation.
        const bottom=reserve[0]+reserve[1]*focus.z
        height=(bounds.max.y-bottom)*1.09
        focus.y=(bounds.max.y+bottom)/2
        minAspect=Math.max(size.x,size.z)*1.1/height
      }else if(portrait && head){
        head.getWorldPosition(focus)
        if(id==='blue-boss')height=510
        focus.y-=id==='blue-boss'?16:height*.11
      }
      const axis=new Vector3(0,0,1)
      if(head?.userData.forward)axis.copy(head.userData.forward).transformDirection(head.matrixWorld)
      else if(head && (id!=='boss'||!portrait))head.getWorldDirection(axis)
      axis.setY(0).normalize()
      let d=distance
      if(camera.isOrthographicCamera){
        camera.zoom=(camera.top-camera.bottom)/height
        camera.updateProjectionMatrix()
      }else d=height*.5*camera.projectionMatrix.elements[5]+(reserve?size.z*.41:0)
      camera.position.copy(focus).addScaledVector(axis,d)
    }
    orbit.update()
  }
  return {list,set,get active(){return active},get minAspect(){return minAspect},get solo(){return !!active&&!list[active-1][2]}}
}
