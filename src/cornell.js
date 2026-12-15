import * as T from 'three'
import { paint,ink } from './paint.js'
import { batchSurfaces, markStroke } from './surfaces.js'
import { createBoxPhysics } from './box-physics.js'
import { markDelayed } from './orbit-cards.js'

const V=(...v)=>new T.Vector3(...v)
const edgeInk=ink('#2b2430')
const pencil=ink('#524051')
const paper=paint('#fffae9',{region:'set',spec:.04})
const roomSide=color=>paint(color,{region:'set',spec:.06})
const plaster=(color,seed,unink=0)=>paint(color,{seed,unink,region:'detail',spec:.13,highlight:'#fffcf1'})
const lamp=paint('#fffdf3',{region:'light',spec:0})

// Tapered pen geometry along selected ridges. No strokes on the boundaries
// of reflected colours or cast shadows. Each cut travels with its solid.
function penwork(parent,material,build){
  const parts=[]
  function stroke(a,b,r=.004,variation=.0015){
    const axis=b.clone().sub(a),length=axis.length()
    axis.normalize()
    const side=V(0,1,0)
    if(Math.abs(axis.y)>.9)side.set(1,0,0)
    side.cross(axis).normalize()
    const across=axis.clone().cross(side)
    const n=Math.max(7,Math.ceil(length*14)),seed=parts.length*15.9
    const positions=[],indices=[]
    for(let i=0;i<=n;i++){
      const t=i/n
      const radius=r*(.09+.91*Math.pow(Math.sin(Math.PI*t),.36))*(1+.2*Math.sin(seed+t*15))
      const p=V().lerpVectors(a,b,t).addScaledVector(side,variation*(Math.sin(seed+t*9)+.36*Math.sin(t*19)))
      for(let j=0;j<5;j++){
        const angle=j*Math.PI*.4
        positions.push(...p.clone().addScaledVector(side,Math.cos(angle)*radius).addScaledVector(across,Math.sin(angle)*radius))
        const k=i*5+j,h=i*5+(j+1)%5
        if(i<n)indices.push(k,h,k+5,k+5,h,h+5)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    parts.push(markStroke(g,material,5))
  }
  build(stroke)
  const sketch=new T.Mesh(batchSurfaces(parts),material)
  sketch.name='Cornell / pen'
  parent.add(sketch)
  return sketch
}

function box(size,position,material,turn=0){
  const segments=size.map(d=>Math.max(1,Math.ceil(d*10)))
  const mesh=new T.Mesh(new T.BoxGeometry(...size,...segments),material)
  mesh.position.set(...position)
  mesh.rotation.y=turn
  return mesh
}

function drawBlock(mesh,size){
  const [x,y,z]=size.map(a=>a*.5+.001)
  penwork(mesh,edgeInk,line=>{
    for(const i of [-1,1])for(const j of [-1,1]){
      line(V(x*i,-y,z*j),V(x*i,y,z*j),.0052)
      line(V(-x,y*i,z*j),V(x,y*i,z*j),.005)
      line(V(x*i,y*j,-z),V(x*i,y*j,z),.0049)
    }
  })
  return penwork(mesh,pencil,line=>{
    for(const s of [-1,1]){
      line(V(-x+.014,y+.002,z*s),V(-x+.009,y+.002,z*s*.21),.0033)
      line(V(s*x-.018*s,y*.58,z+.002),V(s*x-.011*s,y*.99,z+.002),.003)
      line(V(x+.002,-y+.023,z*s),V(x+.002,-y+.009,z*s*.22),.0036)
      for(let i=0;i<5;i++){
        const p=-y+.042+.041*i, reach=.084+.047*Math.sin(i*3.5+1.3)
        line(V(s*(x+.003),p,z-.013),V(s*(x+.004),p+reach*.79,z-reach),.0037)
      }
      for(let i=0;i<3;i++){
        const p=s*(x-.083-i*.047)
        line(V(p,y-.014,z+.002),V(p-.038,y-.045-i*.018,z+.002),.0034)
      }
    }
  })
}

export function cornellBlock(name,size,center,turn,material){
  const mesh=box(size,center,material,turn)
  mesh.name=name
  const detail=material.userData.ink===false?null:drawBlock(mesh,size)
  return {mesh,size,detail}
}

export function cornellBall(radius,center,{ink=true}={}){
  const marine=paint('#386cc5',{region:'cloth',spec:1,highlight:'#ffffff',ink})
  const mesh=new T.Mesh(new T.SphereGeometry(radius,80,56),marine)
  mesh.name='Ultramarine'
  mesh.position.set(...center)
  return {mesh,radius}
}

export function cornellSolids(){
  const parts=[
    cornellBlock('Tall block',[1.22,2.35,1.24],[-.867,1.175,-.5],-.365,plaster('#fff8e8',4.31,1)),
    cornellBlock('Short block',[1.26,1.23,1.26],[.96,.615,.64],.377,plaster('#fff3d9',6.4))
  ]
  const radius=.525
  parts.push(cornellBall(radius,[-.83,radius,1.067]))
  return parts
}

export function createCornell(){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(49.5,16/9,.045,55)
  const target=V(0,2,0)
  camera.position.set(0,2.69,7.74)
  camera.lookAt(target)
  const t=.055
  // The left slab runs through both outside corners.
  const panels=[
    [[4+2*t,2*t,4+2*t],[t,-t,-t],paper],
    [[4+2*t,2*t,4+2*t],[t,4+t,-t],paper],
    [[2*t,4+4*t,4+2*t],[-2-t,2,-t],roomSide('#df4939')],
    [[2*t,4,4+2*t],[2+t,2,-t],roomSide('#319a73')],
    [[4,4,2*t],[0,2,-2-t],paper]
  ]
  const walls=panels.map(([size,position,m])=>box(size,position,m))
  const panel=box([1.32,.026,1.21],[0,3.978,.08],lamp)
  panel.name='Ceiling light'
  scene.add(...walls,panel)
  penwork(scene,edgeInk,line=>{
    const outer=-2-2*t
    line(V(outer,-2*t,2.005),V(outer,4+2*t,2.005),.005)
    for(const h of [-2*t,4+2*t]){
      line(V(outer,h,outer),V(outer,h,2.005),.005)
    }
    for(const s of [-1,1]){
      line(V(2*s,.003,-2),V(2*s,4,-2),.008)
      line(V(2*s,0,2.005),V(2*s,4,2.005),.0064)
      for(const h of [.003,3.997]){
        line(V(1.997*s,h,-1.999),V(1.997*s,h,2.01),.0063)
      }
      line(V(s*.66,3.96,-.52),V(s*.66,3.96,.68),.0063)
      line(V(-.66,3.96,.08+.6*s),V(.66,3.96,.08+.6*s),.0063)
    }
    for(const h of [.003,3.997]){
      line(V(-2,h,-1.998),V(2,h,-1.998),.0066)
      line(V(-2,h,2.005),V(2,h,2.005),.0065)
    }
  })
  penwork(scene,pencil,line=>{
    for(const s of [-1,1]){
      line(V(2.018*s,.84,2.004),V(2.026*s,3.63,2.004),.0036,.005)
      line(V(s*1.95,.014,-1.994),V(s*.36,.009,-1.994),.0045,.006)
      line(V(1.983*s,3.999,.28),V(1.991*s,3.999,1.93),.0048,.006)
      for(let i=0;i<8;i++){
        const a=2.016+s*.002+i*.011
        line(V(s*a,.013,2.005),V(s*(a+.017),.08+.057*Math.sin(i*1.12),2.005),.0034)
        line(V(s*(1.86-i*.052),.003,-1.98),V(s*(1.77-i*.065),.003,-1.86),.0037)
      }
    }
  })
  const parts=cornellSolids()
  const details=parts.map(p=>p.detail).filter(Boolean)
  const [tall,low,ball]=parts.map(p=>p.mesh)
  for(const {mesh} of parts){
    scene.add(mesh)
    markDelayed(mesh)
  }
  const lab={parts,walls,panel,tall,low,ball}
  const ready=createBoxPhysics(parts).then(physics=>{lab.physics=physics})
  function update(time,dt,settings,view=camera){
    lab.physics?.step(dt)
    scene.background=settings.dark?black:null
    for(const detail of details){
      if(!settings.viewAware){detail.visible=true;continue}
      const point=detail.parent.worldToLocal(view.position.clone())
      detail.visible=point.z/point.length()>.13
    }
  }
  const black=new T.Color('#010102')
  return {scene,camera,target,lab,ready,update}
}
