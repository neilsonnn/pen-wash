import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, OrthographicCamera, PerspectiveCamera, Vector3, Vector4 } from 'three'
import { createCardView, delayedRoot, markDelayed } from '../src/orbit-cards.js'

test('only marked assemblies hold, and nested props can opt out or use their own pivot',()=>{
  const set=new Group(),patron=markDelayed(new Group()),sleeve=new Group(),wall=new Group()
  const hand=new Group(),glass=markDelayed(new Group())
  set.add(patron,wall)
  patron.add(sleeve)
  sleeve.add(hand)
  hand.add(glass)
  assert.equal(delayedRoot(wall),null)
  assert.equal(delayedRoot(hand),patron)
  hand.userData.delayed=false
  assert.equal(delayedRoot(hand),null)
  assert.equal(delayedRoot(glass),glass)
})

// Mirror mesh.wgsl's homogeneous projection before overscan and depth remapping.
function project(cards,camera,point,shift){
  const eye=new Vector4(...point.toArray(),1).applyMatrix4(cards.held)
  const held=eye.clone().applyMatrix4(cards.projection)
  eye.z+=shift.z
  const live=eye.applyMatrix4(camera.projectionMatrix)
  return new Vector3(
    (held.x*shift.w+held.w*shift.x)/held.w,
    (held.y*shift.w+held.w*shift.y)/held.w,
    live.z/Math.max(.0001,live.w)
  )
}
const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-9,`${a.toArray()} vs ${b.toArray()}`)

for(const camera of [new PerspectiveCamera(45,1.5,.1,100),new OrthographicCamera(-3,3,2,-2,.1,100)]){
  test(camera.type+' holds the silhouette, follows the pivot in depth and releases on redraw',()=>{
    const cards=createCardView(),root=new Group(),joint=new Group()
    root.position.set(.4,0,1)
    root.rotation.y=.3
    root.add(joint)
    joint.position.set(.6,.7,.4)
    const pivot=joint.getWorldPosition(new Vector3())
    const point=pivot.clone().add(new Vector3(.4,-.4,.7))
    camera.position.z=7
    camera.updateMatrixWorld()
    cards.begin(camera,true)
    const start=point.clone().project(camera)
    const delta=start.clone().sub(pivot.clone().project(camera))
    const distance=7-pivot.z

    camera.position.set(4,1,5)
    camera.lookAt(0,0,0)
    camera.zoom=1.4
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const scale=camera.zoom*(camera.isPerspectiveCamera?distance/-pivot.clone().applyMatrix4(camera.matrixWorldInverse).z:1)
    for(const anchor of [joint,joint.position]){
      cards.begin(camera,false)
      const shift=cards.transform(markDelayed(root,anchor))
      const pinned=project(cards,camera,pivot,shift)
      close(pinned,pivot.clone().project(camera))
      const offset=project(cards,camera,point,shift).sub(pinned)
      close(offset.setZ(0),delta.clone().multiplyScalar(scale).setZ(0))
    }
    cards.begin(camera,false,true)
    close(project(cards,camera,point,cards.transform(root)),start)
    cards.begin(camera,true)
    close(project(cards,camera,point,cards.transform(root)),point.clone().project(camera))
  })
}

test('a pivot inside the near plane or behind either eye falls back to live geometry',()=>{
  const cards=createCardView(),camera=new PerspectiveCamera(45,1,.1,100),root=markDelayed(new Group())
  for(const z of [0,.05,-1]){
    for(const [held,live] of [[1,z],[z,1]]){
      camera.position.z=held
      camera.updateMatrixWorld()
      cards.begin(camera,true)
      camera.position.z=live
      camera.updateMatrixWorld()
      cards.begin(camera,false)
      assert.deepEqual(cards.transform(root).toArray(),[0,0,0,0])
    }
  }
})
