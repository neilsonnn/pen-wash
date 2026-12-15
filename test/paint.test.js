import test from 'node:test'
import assert from 'node:assert/strict'
import { setPaint, ink, paint } from '../src/paint.js'
import { compileWash } from '../shaders/tsl.js'

test('display RGB, ink ID and reserve coordinates agree with the shader bindings',()=>{
  const stroke=ink().userData.pigment
  assert.equal(stroke.length,20)
  assert.equal(stroke[15],1)
  assert(stroke[3]<.065)
  const m=paint('#526379',{region:'cloth',reserve:[1,2,3,4]}).userData.pigment
  assert.equal(m.length,20)
  assert.equal(m[7],2)
  assert.equal(m[3],.5)
  const seam=paint('#526379',{region:'cloth',unink:1,seamInk:0}).userData.pigment
  assert(seam[3]>.065&&seam[3]<m[3])
  assert.deepEqual(m.slice(16),[1,2,3,4])
  const data=new Float32Array(240)
  const key={angle:0,elevation:0,tint:'#202020',glint:'#ffffcc',edge:.15,shade:1,spec:1}
  setPaint(data,{strategy:1,palette:0,wet:1,rough:1,coverage:1,viewAware:true,lineOnly:false,
    figure:key,environment:key,blank:['hair'],marks:[{geometry:123,spot:[4,3,2,1]}]},
    {scale:.002,paper:'#f0f0f0'})
  assert(data.every(Number.isFinite))
  assert.equal(data[73],1)
  assert.equal(data[78],1)
  assert.equal(data[208],123)
  assert.deepEqual([...data.slice(80,84)],[4,3,2,1])
})

test('TSL builds the functions required by the native shader',()=>{
  const shader=compileWash()
  assert.match(shader,/fn pigmentLoad\(/)
  assert.match(shader,/fn washGrade\(/)
  assert.match(shader,/fn washTerminator\(/)
})
