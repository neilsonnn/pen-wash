import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Vector3 } from 'three'
import { createBoxPhysics } from '../src/box-physics.js'

async function simulate(t,parts){
  const physics=await createBoxPhysics(parts)
  t.after(()=>physics.dispose())
  return physics
}

function advance(physics,frames){
  for(let i=0;i<frames;i++)physics.step(1/60)
}

test('holding a drawing keeps its picking transform while gravity continues at the fixed rate',async t=>{
  const ball=new Mesh(),other=new Mesh()
  ball.position.y=other.position.y=3
  const live=await simulate(t,[{mesh:ball,radius:.38}])
  const stepped=await simulate(t,[{mesh:other,radius:.38}])
  advance(live,8)
  for(let i=0;i<7;i++)stepped.step(1/60,false)
  assert.equal(other.position.y,3)
  stepped.step(1/60)
  assert(other.position.y<3)
  assert(ball.position.distanceTo(other.position)<1e-7)
})

test('gravity settles a sphere on a movable block and the block on the floor',async t=>{
  const block=new Mesh(), ball=new Mesh()
  block.position.y=.51
  block.rotation.y=.3
  ball.position.y=3
  const p=await simulate(t,[{mesh:block,size:[1.4,1,1.4]},{mesh:ball,radius:.38}])
  advance(p,180)
  assert(Math.abs(block.position.y-.5)<.01)
  assert(Math.abs(ball.position.y-1.38)<.01)
  const resting=ball.position.clone()
  advance(p,60)
  assert(ball.position.distanceTo(resting)<.001)
})

test('a picked point tracks the cursor, applies torque and resets while held',async t=>{
  const mesh=new Mesh()
  mesh.position.set(-.7,.5,.2)
  mesh.rotation.y=.47
  const start=mesh.position.clone(), rotation=mesh.quaternion.clone()
  const p=await simulate(t,[{mesh,size:[1,1,1]}])
  const anchor=new Vector3(.21,.23,.5)
  const point=()=>anchor.clone().applyQuaternion(mesh.quaternion).add(mesh.position)
  assert(p.grab(mesh,point()))
  assert.equal(p.held,mesh)
  const goal=new Vector3(.9,2.4,-.52)
  p.move(goal)
  advance(p,60)
  assert(point().distanceTo(goal)<.04)
  assert(mesh.quaternion.angleTo(rotation)>.25)
  p.reset()
  assert.equal(p.held,null)
  assert(mesh.position.equals(start))
  assert(mesh.quaternion.equals(rotation))
  advance(p,60)
  assert(mesh.position.distanceTo(start)<.01)
})
