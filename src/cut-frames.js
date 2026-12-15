import { Matrix4 } from 'three'

// Coordinates are measured in heights of the original composition. A
// camera dolly, zoom or window resize never enters either 3D transform.
export function createCutFrames(){
  const anchors=new WeakMap()
  const reference=new Matrix4(),attached=new Matrix4(),inverse=new Matrix4()
  const tilt=new Matrix4()
  function prepare({referencePlane:{origin,height},live},settings){
    const roll=settings.clipRoll*Math.PI/180
    reference.makeRotationZ(-roll).premultiply(tilt.makeRotationX(-settings.clipTilt*Math.PI/180))
    reference.multiply(tilt.makeScale(1/height,1/height,1/height))
    reference.multiply(tilt.makeTranslation(-origin.x,-origin.y,-origin.z))
    live.scene.updateMatrixWorld(true)
    // A skinned actor, its rigid accessories and its separate pen
    // batches must all use one cut, even when their local origins differ.
    live.scene.traverse(o=>{
      if(!o.isMesh&&!o.isSprite)return
      let root=o
      if(o.isSkinnedMesh)root=o.skeleton.bones[0]
      else {
        for(let p=o.parent;p&&!p.isScene;p=p.parent){
          if(p.isBone||(!root.isBone&&p.isMesh))root=p
        }
      }
      if(!anchors.has(root))anchors.set(root,{root,initial:root.matrixWorld.clone()})
      anchors.set(o,anchors.get(root))
    })
  }
  function matrix(o,local){
    const anchor=local&&anchors.get(o)
    if(!anchor)return reference
    // Transport the original plane with the body or prop. Evaluate on
    // the posed surface, so a raised hand still meets its drawn cuff.
    inverse.copy(anchor.root.matrixWorld).invert()
    return attached.multiplyMatrices(reference,anchor.initial).multiply(inverse)
  }
  return {prepare,matrix}
}

export function clipMode(settings,solo){
  if(settings.topology||solo&&!settings.clipModels)return 0
  return {world:1,object:2,screen:3}[settings.clipSpace]??0
}
