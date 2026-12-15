import test from 'node:test'
import assert from 'node:assert/strict'
import { OrthographicCamera, PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { makeTurnaround } from '../src/views.js'

for(const camera of [new OrthographicCamera(),new PerspectiveCamera()]){
  test(camera.type+' turnaround sways about the chosen angle without drifting',()=>{
    const orbit=new OrbitControls(camera)
    orbit.target.set(30,-40,78)
    camera.position.set(106,-12,214)
    camera.zoom=1.8
    orbit.update()
    const start=camera.position.clone(),target=orbit.target.clone()
    const yaw=orbit.getAzimuthalAngle(),pitch=orbit.getPolarAngle()
    const turn=makeTurnaround(orbit)
    const x=[],y=[]
    for(let i=0;i<144;i++){
      turn(1/24)
      x.push(orbit.getAzimuthalAngle()-yaw)
      y.push(orbit.getPolarAngle()-pitch)
      assert(Math.abs(orbit.getDistance()-start.distanceTo(target))<1e-9)
    }
    assert(Math.min(...x)<-.2&&Math.max(...x)>.2&&x.every(a=>Math.abs(a)<.3))
    assert(Math.min(...y)<-.05&&Math.max(...y)>.05&&y.every(a=>Math.abs(a)<.08))
    assert(camera.position.distanceTo(start)<1e-9)
    turn(1.73)
    turn(4.27)
    assert(camera.position.distanceTo(start)<1e-9)
    assert.equal(camera.zoom,1.8)
    assert.deepEqual(orbit.target,target)
  })
}
