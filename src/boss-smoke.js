import * as T from 'three'
import { timelineFps } from './wash-cycle.js'

const {sin,cos,PI}=Math
const {smoothstep}=T.MathUtils
const count=36,celsPerSecond=timelineFps/2

// Paths start at the nostrils in the held portrait. Each station gives
// leftward travel, height and radius. Keep the two thin jets above the
// fingers, then open them into broader curls out past the cigarette.
const nearPath=[
  [0,0,0],[7,-15,2.2],[21,-32,3.8],[44,-46,4.4],[72,-51,5.5],
  [101,-48,6.5],[135,-53,8],[168,-50,12],[191,-39,7],[212,-24,6],
  [238,-22,12],[260,-29,14],[285,-19,8],[295,5,6],[280,20,5],[263,14,0]
]
const farPath=[
  [0,0,0],[8,-14,1.9],[20,-27,3],[40,-35,4.5],[70,-38,5],
  [99,-42,8],[122,-37,5],[142,-25,6],[165,-22,9],[189,-31,5],
  [212,-35,6],[238,-23,10],[242,5,8],[230,30,5],[239,49,0]
]

// A tiny pigment table rather than a series of raster sheets. Silvery
// cores, short blue-gray rim strokes and a broken outer edge.
function pigment(){
  const w=256,h=64,data=new Uint8Array(4*w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,face=y/h
    const edge=1-smoothstep(face,.135,.34)
    const dry=.5+.23*sin(19*u)+.16*sin(31*u+2)+.11*cos(67*u)
    const pen=edge*smoothstep(dry,.28,.69)
    const tooth=sin(5*x+y*3.7)*cos(x*.57+y*.2)
    const tone=161+28*face-96*pen+tooth*9
    const alpha=(.3+.24*dry+.34*pen+.07*tooth)*smoothstep(u,0,.028)*(1-smoothstep(u,.8,1))
    data.set([tone,tone+10,tone+26,255*alpha],4*(x+w*y))
  }
  const map=new T.DataTexture(data,w,h)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
const map=pigment(),drawings=[[],[]]

function cel(frame,near){
  const positions=[],uv=[],indices=[]
  // Move pressure and small eddies downstream. Whole turns of the
  // phase bring every part of the silhouette back across the loop seam.
  const phase=2*PI*frame/count
  const keys=near?nearPath:farPath
  const path=keys.map(([x,y,r],i)=>{
    const u=i/(keys.length-1)
    const wave=12*u-phase*2+(near?0:1.3)
    const lift=smoothstep(u,.1,.82)
    const curl=smoothstep(u,.52,.96)
    const drift=18*curl*sin(wave*.5+1)
    const height=y+7*lift*sin(wave)+17*curl*cos(wave*.5)
    const depth=.69*x+(near?26:13)*smoothstep(u,0,.31)+13*lift*cos(wave)
    return [new T.Vector3(-x+drift,height,depth),r*(1+.26*sin(wave-.6))]
  })
  const curve=new T.CatmullRomCurve3(path.map(([point])=>point))
  const width=new T.CatmullRomCurve3(path.map(([,r],i)=>new T.Vector3(i*18,r,0)))
  const n=64,sides=24
  const up=new T.Vector3(0,1,0),across=new T.Vector3(),p=new T.Vector3()
  for(let i=0;i<=n;i++){
    const u=i/n,c=curve.getPoint(u),dir=curve.getTangent(u)
    across.crossVectors(dir,up).normalize()
    up.crossVectors(across,dir).normalize()
    const r=Math.max(0,width.getPoint(u).y)*(1+.067*sin(36*u-4*phase)+.03*sin(94*u-7*phase))
    for(let j=0;j<sides;j++){
      const angle=j*2*PI/sides
      const bloat=r*(1+.13*sin(angle*3+8*u-2*phase))
      p.copy(c).addScaledVector(up,bloat*cos(angle)).addScaledVector(across,bloat*sin(angle)*.86)
      const v=positions.length/3,next=j+1===sides?v+1-sides:v+1
      positions.push(...p)
      uv.push(u,0)
      if(i)indices.push(v-sides,v,next,next,next-sides,v-sides)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function exhale(head,root){
  const group=new T.Group()
  group.name='Exhale'
  root.add(group)
  const sources=head.userData.nostrils.map(p=>root.worldToLocal(head.localToWorld(new T.Vector3(...p))))
  const material=new T.MeshBasicMaterial({map,opacity:.62,transparent:true,depthWrite:false,side:T.DoubleSide})
  material.userData.fresnelWash=true
  // Reuse the flipbook through a refit, but sample the new nose sockets.
  const book=Array.from({length:count},(_,f)=>{
    const pair=new T.Group()
    pair.visible=false
    pair.name='Breath '+f
    for(const [side,frames] of drawings.entries()){
      const mesh=new T.Mesh(frames[f]??=cel(f,side===1),material)
      mesh.position.copy(sources[side])
      pair.add(mesh)
    }
    group.add(pair)
    return pair
  })
  let previous
  return t=>{
    const frame=T.MathUtils.euclideanModulo(Math.floor(t*celsPerSecond+1e-6),count)
    const current=book[frame]
    if(previous===current)return
    if(previous)previous.visible=false
    current.visible=true
    previous=current
  }
}
