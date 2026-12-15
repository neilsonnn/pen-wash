import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, OrthographicCamera, PlaneGeometry, Scene, Vector2, Vector3 } from 'three'
import { batchSurfaces, writeSurfaceAnchors } from '../src/surfaces.js'
import { paint, setPaint } from '../src/paint.js'
import { lift } from '../src/reserve.js'

test('batching by paint retains a stable anchor and phase for every physical piece',()=>{
  const left=new BoxGeometry(2,2,2).translate(-4,0,2)
  const right=new BoxGeometry(4,3,2,2,1,3).translate(2,1,4)
  const merged=batchSurfaces([left,right])
  const populate=g=>{
    const result=new Float32Array(g.attributes.position.count*21)
    writeSurfaceAnchors(g,result,17,21)
    return result
  }
  const data=populate(merged)
  const second=left.attributes.position.count*21
  assert.notEqual(data[20],data[second+20])
  for(let j=0;j<data.length;j+=21){
    assert.deepEqual([...data.slice(j+17,j+20)], j<second?[-4,0,2]:[2,1,4])
    assert.equal(data[j+20],data[(j<second?0:second)+20])
  }
  assert.deepEqual(data.slice(second),populate(right))
})

test('connected garment panels share a deposit across seams but not corner contacts',()=>{
  const panel=(x,y)=>{
    const g=new PlaneGeometry(2,2,2,2).translate(x,y,0)
    g.userData.panelWidth=3
    return g
  }
  // The very last patch bridges two disjoint groups. The second panel
  // touches just the outer corner and remains its own brush sweep.
  const pieces=[panel(0,0),panel(6,2),panel(4,0),panel(2,0)]
  const merged=batchSurfaces(pieces,{joinSeams:true})
  assert.deepEqual(merged.userData.surfaceCounts,[9,9,9,9])
  merged.translate(0,1,0)
  const data=new Float32Array(36*5)
  writeSurfaceAnchors(merged,data,0,5,4)
  for(let i=0;i<36;i++){
    const corner=i>=9&&i<18
    const [x,y,z,phase,span]=data.slice(5*i,5*i+5)
    assert.deepEqual([x,y,z],corner?[6,3,0]:[2,1,0])
    assert(Math.abs(span-(corner?2:Math.sqrt(12)))<1e-6)
    assert.equal(phase,data[corner?48:3])
  }
  assert.notEqual(data[3],data[48])
})

test('a glaze cannot steal a lift from a surface, world and object coordinates remain distinct',()=>{
  const scene=new Scene()
  const camera=new OrthographicCamera(-1,1,1,-1,1,30)
  camera.position.z=12
  camera.updateMatrixWorld()
  const root=new Mesh(new BoxGeometry(),paint('#ffcaaa',{region:'skin'}))
  root.position.z=3
  const tint=new Mesh(new BoxGeometry(),paint('#a56551',{region:'skin',glaze:true}))
  tint.position.z=3.02
  scene.add(tint,root)
  scene.updateMatrixWorld()
  const settings={radius:22,marks:[]}
  const pick=()=>lift({scene,camera},new Vector2(),settings)
  pick()
  settings.world=true
  pick()
  assert.equal(settings.marks[0].geometry,root.geometry.id)
  assert.equal(settings.marks[0].spot[2],.5)
  assert.equal(settings.marks[1].geometry,-1)
  assert.equal(settings.marks[1].spot[2],3.5)
})

test('the global cut tracks the original frame and the surface controls reach the GPU',()=>{
  const frame=new Float32Array(276)
  const key={angle:0,elevation:0,tint:'#202020',glint:'#ffffcc',edge:.15,shade:1,spec:1}
  const settings={blank:[],marks:[{geometry:-1,spot:[1,2,3,4]}],figure:key,environment:key,
    strategy:2,palette:0,wet:1,rough:1,coverage:1,viewAware:true,lineOnly:false,
    worldCut:.5,slope:90,surfaces:.75,patchSize:2,vignette:.25}
  const origin=new Vector3(-8,35,0)
  setPaint(frame,settings,{paper:'#fffefa',scale:.0017,referencePlane:{height:16,origin}})
  assert(frame.every(Number.isFinite))
  assert.equal(frame[208],-1)
  assert(Math.abs(frame[248]*origin.x+frame[249]*origin.y-frame[250])<1e-6)
  assert.equal(frame[251],1)
  assert.deepEqual([...frame.slice(272)],[.75,2,.25,0])
})
