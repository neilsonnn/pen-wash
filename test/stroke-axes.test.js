import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry, Float32BufferAttribute, Group, Vector3} from 'three'
import {ink,paint} from '../src/paint.js'
import {batchSurfaces,markStroke,writeStrokeAxes,writeStrokePaths} from '../src/surfaces.js'
import {figureBuilder} from '../src/humanoid.js'
import {viewDrawing} from '../src/view-lines.js'

const pen=ink('#171320')
const points=vertices=>new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3))

test('redrawing follows arc length, preserves ring seams and excludes solid forms',()=>{
  const line=markStroke(points([0,2,8].flatMap(z=>[1,0,z,0,1,z,-1,0,z,0,-1,z,1,0,z])),pen,4,{seam:true})
  const glyph=points([0,0,0,1,1,1,2,2,2])
  const batch=batchSurfaces([line,glyph,line])
  const data=new Float32Array(batch.attributes.position.count*26)
  writeStrokeAxes(batch,data,14,26)
  writeStrokePaths(batch,data,26,14,17,25)
  for(let i=0;i<15;i++){
    assert.deepEqual([...data.slice(26*i+17,26*i+21)],[0,0,8,[0,.25,1][Math.floor(i/5)]])
    assert.equal(data[26*i+25],data[25])
  }
  assert(data[25]<0)
  assert.equal(data[26*15+25],0)
  assert.notEqual(data[26*18+25],data[25])
})

test('only authored nib rings collapse, in transformed bind space and without bias from the seam',()=>{
  const glyph=points([1,1,1,2,4,8,3,6,9])
  const line=markStroke(points([
     2,0,0, 0,2,0, -2,0,0, 0,-2,0, 2,0,0,
     1,0,6, 0,1,6, -1,0,6, 0,-1,6, 1,0,6
  ]),pen,4,{seam:true})
  const nib=markStroke(points([1,0,0,-.5,1,0,-.5,-1,0]),pen,3)
  const batch=batchSurfaces([glyph,line,nib,glyph])
  batch.scale(3,.8,2).rotateY(Math.PI/2).translate(8,9,10)
  const {position}=batch.attributes
  const values=new Float32Array(position.count*26).fill(-42)
  assert(writeStrokeAxes(batch,values,14,26))
  for(let i=0;i<position.count;i++){
    const offset=26*i+14
    const axis=new Vector3().fromArray(values,offset)
    if(i<3||i>=16)assert(axis.equals(new Vector3().fromBufferAttribute(position,i)))
    else assert(axis.distanceTo(new Vector3(i>=8&&i<13?20:8,9,10))<1e-5)
    assert.equal(values[offset-1],-42)
    assert.equal(values[offset+3],-42)
  }
})

test('fixed eye details, bright glints and solid paint retain the authored width',()=>{
  const tools=figureBuilder('Face')
  const head=tools.bone('Head',tools.base,0,0,0)
  const path=[[0,0,0],[1,.6,0],[2,1,.2]]
  tools.fixedStroke(head,pen,path)
  tools.stroke(head,pen,path)
  tools.stroke(head,ink('#ffebbc'),path)
  tools.stroke(head,paint('#111111'),path)
  tools.finish()
  assert.equal(head.children.length,3)
  for(const {material,geometry:g} of head.children){
    const p=g.attributes.position
    const data=new Float32Array(p.count*3).fill(-1)
    assert.equal(writeStrokeAxes(g,data,0,3),material===pen)
    if(material===pen){
      const first=g.userData.surfaceCounts[0]*3
      assert.deepEqual(data.slice(0,first),p.array.slice(0,first))
      assert.notDeepEqual(data.slice(first),p.array.slice(first))
    }else assert(data.every(v=>v===-1))
  }
})

test('contour pressure reads one skin normal per ring including the UV seam, leaving ordinary nibs alone',()=>{
  const line=()=>points([
    1,0,0, -.5,1,0, -.5,-1,0, 1,0,0,
    1,0,2, -.5,1,2, -.5,-1,2, 1,0,2
  ])
  const seam=true
  const surfaceNormals=[new Vector3(1,0,0),new Vector3(0,-1,0)]
  const permanent=markStroke(line(),pen,3,{seam})
  const accent=markStroke(line(),pen,3,{seam,surfaceNormals})
  const batch=batchSurfaces([permanent,accent,permanent])
  const data=new Float32Array(26*batch.attributes.position.count).fill(.25)
  assert(writeStrokeAxes(batch,data,14,26,21))
  for(let i=0;i<batch.attributes.position.count;i++){
    const j=26*i+21
    const pressure=[...data.subarray(j,j+4)]
    const ring=Math.floor((i-8)/4)
    assert.deepEqual(pressure,ring===0?[-1,1,0,0]:ring===1?[-1,0,-1,0]:[.25,.25,.25,.25])
    assert.equal(data[j-1],.25)
    assert.equal(data[j+4],.25)
  }
  for(const invalid of [[surfaceNormals[0]],[new Vector3(),surfaceNormals[1]]]){
    assert.throws(()=>markStroke(line(),pen,3,{seam,surfaceNormals:invalid}),RangeError)
  }
})

test('view-specific pen morphs reuse their existing axes without affecting blinks or lashes',()=>{
  const parent=new Group()
  for(const fixedWidth of [false,true]){
    const nib=viewDrawing(parent,pen,'Contour',{side:1,from:0,to:45,fixedWidth})
    nib.path((x,y,d)=>[x,y,d],[[0,0],[1,1],[3,1]],.5)
    nib.finish()
    const g=parent.children.at(-1).geometry
    const axis=g.morphAttributes.position[0].array
    const data=axis.slice()
    assert.equal(writeStrokeAxes(g,data,0,3),!fixedWidth)
    assert.deepEqual(data,axis)
  }
  const blink=markStroke(points([0,0,0,2,0,0,1,1,1]),pen,3)
  blink.morphAttributes.position=[blink.attributes.position.clone()]
  const data=new Float32Array(9).fill(.25)
  assert.equal(writeStrokeAxes(blink,data,0,3),false)
  assert(data.every(v=>v===.25))
})
