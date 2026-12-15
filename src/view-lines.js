import * as T from 'three'
import { brush } from './paint.js'

const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {sin,cos,PI}=Math

// Every window is one draw call across all its pen lifts. A position morph
// collapses each ring to its centre so the line thins into the next drawing
// without alpha blending or interfering with the pigment ID render target.
function nib(variable=true){
  const pos=[], axis=[], indices=[], rings=[]
  function path(points,radius){
    if(points.length<2)return
    const curve=new T.CatmullRomCurve3(points)
    const steps=4*(points.length-1)
    if(variable)rings.push({start:pos.length/3,count:(steps+1)*5,step:5,sides:5})
    const frame=curve.computeFrenetFrames(steps,false)
    for(let j=0;j<=steps;j++){
      const t=j/steps
      const p=curve.getPointAt(t)
      let size=radius
      if(Array.isArray(radius)){
        const x=t*(radius.length-1),i=Math.min(Math.floor(x),radius.length-2)
        size=T.MathUtils.lerp(radius[i],radius[i+1],x-i)
      }
      const width=size*(.025+.975*Math.pow(sin(PI*t),.62))*(1+.14*sin(11*t+.6))
      const offset=pos.length/3
      for(let k=0;k<5;k++){
        const a=2*PI*k/5
        const q=p.clone().addScaledVector(frame.normals[j],width*cos(a))
          .addScaledVector(frame.binormals[j],width*sin(a))
        axis.push(p.x,p.y,p.z)
        pos.push(q.x,q.y,q.z)
        if(j){
          const i=offset+k, next=offset+(k+1)%5
          indices.push(i-5,next-5,i,i,next-5,next)
        }
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.morphAttributes.position=[new T.Float32BufferAttribute(axis,3)]
    if(variable){
      g.userData.penMorph=true
      g.userData.strokeRings=rings
    }
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {path,finish}
}

// Procedurally sculpted heads can draw directly in their own curved
// coordinate chart. The stroke buffers are built once before rig cloning.
export function viewDrawing(head,material,name,window){
  const pen=nib(!window.fixedWidth)
  function path(map,points,width){
    const knots=points.map(([angle,y])=>V(angle,y))
    const curve=new T.CatmullRomCurve3(knots)
    pen.path(curve.getPoints((points.length-1)*4).map(({x,y})=>V(...map(x,y,2.29))),width)
  }
  function finish(){
    const mesh=new T.Mesh(pen.finish(),material)
    mesh.name='View ink / '+name
    mesh.userData.inkWindow=window
    mesh.visible=!!window.defaultOn
    head.add(mesh)
    return mesh
  }
  return {path,finish}
}

export function viewLines(scene,camera){
  const heads=[]
  scene.traverse(o=>{if(o.isBone&&o.name.toLowerCase()==='head')heads.push(o)})
  if(!heads.length)return ()=>{}
  const actors=heads.map(head=>{
    return {head,strokes:head.children.filter(o=>o.userData.inkWindow)}
  }).filter(a=>a.strokes.length)
  if(!actors.length)return ()=>{}
  const eye=V(), origin=V(), rotation=new T.Quaternion()
  function update(enabled=brush.viewAware.value,view=camera){
    for(const {head,strokes} of actors){
      if(view.isOrthographicCamera)view.getWorldDirection(eye).negate()
      else view.getWorldPosition(eye).sub(head.getWorldPosition(origin)).normalize()
      eye.applyQuaternion(head.getWorldQuaternion(rotation).invert())
      const yaw=Math.atan2(eye.x,eye.z)*180/PI
      const level=1-T.MathUtils.smoothstep(Math.abs(eye.y),.6,.89)
      for(const stroke of strokes){
        const {side,from,to,fade=8,defaultOn=false,pressure:pose=1}=stroke.userData.inkWindow
        const envelope=Math.min(side*yaw-from,to-side*yaw)
        const pressure=enabled?pose*level*T.MathUtils.smoothstep(envelope,0,fade):Number(defaultOn)
        stroke.visible=pressure>.03
        stroke.morphTargetInfluences[0]=1-pressure
      }
    }
  }
  update()
  return update
}
