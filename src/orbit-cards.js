import { Matrix4, Vector3, Vector4 } from 'three'

const anchors=new WeakMap()
export const delayedAnchor=root=>anchors.get(root)

// Mark a mesh or a whole assembly, including descendants added later.
// An optional joint or local point pins the card to the scene. Keep
// object references out of userData so cloning a rig stays serializable.
export function markDelayed(root,anchor){
  root.userData.delayed=true
  if(anchor)anchors.set(root,anchor)
  else anchors.delete(root)
  return root
}

export function delayedRoot(object){
  for(let p=object;p;p=p.parent)if(p.userData.delayed!=null)return p.userData.delayed?p:null
  return null
}

// Keep the captured view direction for a drawing. Reproject just the
// pivot with the live camera, then translate and scale around that point.
// The actual triangles still occlude and are occluded by the live set.
export function createCardView(){
  const held=new Matrix4(),projection=new Matrix4()
  const before=new Vector3(),after=new Vector3(),point=new Vector3()
  const transforms=new WeakMap()
  const fixed=new Vector4(0,0,0,1)
  let frame=0,current,locked,waiting
  function begin(camera,redraw,lock=false){
    current=camera
    frame++
    locked=lock
    waiting=!redraw
    if(redraw){
      held.copy(camera.matrixWorldInverse)
      projection.copy(camera.projectionMatrix)
    }
  }

  function transform(root){
    if(!waiting||locked)return fixed
    let shift=transforms.get(root)
    if(!shift){shift=new Vector4();transforms.set(root,shift)}
    if(shift.frame===frame)return shift
    shift.frame=frame
    const pivot=delayedAnchor(root)
    if(pivot?.isObject3D)point.setFromMatrixPosition(pivot.matrixWorld)
    else if(pivot)point.copy(pivot).applyMatrix4(root.matrixWorld)
    else point.setFromMatrixPosition(root.matrixWorld)
    before.copy(point).applyMatrix4(held)
    after.copy(point).applyMatrix4(current.matrixWorldInverse)
    const dz=after.z-before.z
    let scale=current.projectionMatrix.elements[5]/projection.elements[5]
    if(current.isPerspectiveCamera){
      // Near or behind the eye, projecting the pivot is ill-conditioned.
      // Let the live view clip those triangles until the next sample.
      if(Math.max(before.z,after.z)>=-current.near)return shift.set(0,0,0,0)
      scale*=before.z/after.z
    }
    after.applyMatrix4(current.projectionMatrix)
    before.applyMatrix4(projection)
    return shift.set(after.x-scale*before.x,after.y-scale*before.y,dz,scale)
  }
  return {begin,transform,held,projection}
}
