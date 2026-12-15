import test from 'node:test'
import assert from 'node:assert/strict'
import { loopFrame, makeRecording, scrub, wipe } from '../src/recording.js'

function coverage(view){
  const parts=[view.reference,view.watercolor,view.clay].map(Math.abs)
  assert.equal(parts.reduce((a,b)=>a+b),1)
  assert(parts.filter(Boolean).length<=2)
  assert.notEqual(view.left,view.right)
}

test('manual reveals scrub from either side and can switch to a third plate',()=>{
  let view=wipe('watercolor','reference',1)
  for(const key of ['reference','watercolor','clay','reference','clay','watercolor']){
    for(const value of [0,33,56,100,87,49,0]){
      view=scrub(view,key,value)
      coverage(view)
      assert(Math.abs(Math.abs(view[key])*100-value)<1e-6)
    }
  }
})

test('a full animation cycle fits in the default single-study recording',()=>{
  assert.equal(makeRecording({study:{live:{loopSeconds:24}}}).seconds,24)
  assert.equal(makeRecording({study:{}}).seconds,12)
})
