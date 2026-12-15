import test from 'node:test'
import assert from 'node:assert/strict'
import {Bone,Group,Mesh,PerspectiveCamera,Scene,SkinnedMesh,Skeleton,Vector3} from 'three'
import {clipMode,createCutFrames} from '../src/cut-frames.js'
import {brushes,brushRecipe} from '../src/brushes.js'

const near=(a,b)=>assert(a.distanceTo(b)<1e-6,a.toArray()+' differs from '+b.toArray())

test('world cut stays in the scene as the camera orbits and the subject moves',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),box=new Mesh()
  scene.add(box,camera)
  const origin=new Vector3(38,62,-35),height=140
  const cuts=createCutFrames()
  const study={live:{scene},referencePlane:{origin,height}}
  const options={clipRoll:0,clipTilt:0}
  box.position.copy(origin)
  cuts.prepare(study,options)
  const corner=new Vector3(10,-56,7)
  const framePoint=new Vector3(10/140,-.4,7/140)
  near(box.localToWorld(corner.clone()).applyMatrix4(cuts.matrix(box,false)),framePoint)
  box.position.y+=77
  box.rotation.x=.79
  camera.position.set(-4,25,270)
  camera.lookAt(box.position)
  camera.zoom=.41
  camera.updateProjectionMatrix()
  cuts.prepare(study,options)
  near(corner.clone().add(origin).applyMatrix4(cuts.matrix(box,false)),framePoint)
  near(box.localToWorld(corner.clone()).applyMatrix4(cuts.matrix(box,true)),framePoint)
  assert(box.localToWorld(corner.clone()).applyMatrix4(cuts.matrix(box,false)).distanceTo(framePoint)>.4)
})

test('object cuts on a deforming actor share a frame with bone-mounted pen geometry',()=>{
  const scene=new Scene(),actor=new Group(),body=new SkinnedMesh()
  const root=new Bone(),wrist=new Bone(),line=new Mesh()
  scene.add(actor)
  actor.add(root,body)
  root.add(wrist)
  wrist.add(line)
  body.bind(new Skeleton([root,wrist]))
  const cuts=createCutFrames()
  cuts.prepare({live:{scene},referencePlane:{height:3,origin:new Vector3()}},{clipRoll:38,clipTilt:-17})
  const p=new Vector3(.26,1.34,2.2)
  const before=p.clone().applyMatrix4(cuts.matrix(body,true))
  actor.position.y=180
  root.rotation.x=.3
  wrist.position.z=75
  wrist.rotation.z=1.4
  scene.updateMatrixWorld(true)
  const world=root.localToWorld(p.clone())
  for(const piece of [body,line])near(world.clone().applyMatrix4(cuts.matrix(piece,true)),before)
})

test('a solo model can opt into clipping while topology always exposes every triangle',()=>{
  for(const [mode,clipSpace] of ['off','world','object','screen'].entries()){
    assert.equal(clipMode({clipSpace},false),mode)
    assert.equal(clipMode({clipSpace},true),0)
    assert.equal(clipMode({clipSpace,clipModels:true},true),mode)
    assert.equal(clipMode({clipSpace,topology:true},false),0)
  }
})

test('each brush has a unique stamp and resizing it preserves the pigment setting',()=>{
  const stamps=new Set()
  for(const brush of Object.keys(brushes)){
    const [stamp,x,y]=brushRecipe({brush})
    stamps.add(stamp)
    assert.deepEqual(brushRecipe({brush,brushSize:2,pooling:.6}),[stamp,x/2,y/2,.6])
  }
  assert.equal(stamps.size,Object.keys(brushes).length)
})
