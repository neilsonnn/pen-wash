import * as T from 'three'
import { markStroke } from './surfaces.js'

export const point = (x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const facing = (yaw,pitch,roll=0)=>new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'))
export const world = object=>object.getWorldPosition(point())
// A transported rig may have nonuniform scale outside its own frame.
// Accumulate the bone rotations directly to avoid decomposing shear.
export function rotationInFrame(object,frame,out=new T.Quaternion()){
  if(!frame)return object.getWorldQuaternion(out)
  out.identity()
  for(let node=object;node!==frame;node=node.parent)out.premultiply(node.quaternion)
  return out
}
export function orient(bone,q,frame) {
  bone.quaternion.copy(rotationInFrame(bone.parent,frame).invert().multiply(q))
}

// A piercing moves with the lobe. Its pendant stays plumb in world
// space apart from two small, independently timed swing components.
// Map the authored axis to gravity without twisting the pendant.
const gravity=new T.Vector3(),restDown=new T.Vector3(),inverse=new T.Quaternion()
export function hang(joint,sway,drift,frame){
  rotationInFrame(joint.parent,frame,inverse).invert()
  gravity.set(sway,-1,drift).normalize().applyQuaternion(inverse)
  const axis=joint.userData.hangingAxis
  if(axis)restDown.fromArray(axis)
  else restDown.set(0,-1,0)
  joint.quaternion.setFromUnitVectors(restDown,gravity)
}

export function pointDown(delta,normal) {
  const y=delta.clone().normalize().negate()
  const x=y.clone().cross(normal).normalize()
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
}

// A pen path is resampled by arc length. Recover its joint weights from
// the two nearest surface samples, since the resampled nib has lost the
// chart coordinates of the original points (fingers, shoulder, throat).
export function bindStroke(points,bind){
  const edges=points.slice(1).map((b,i)=>new T.Line3(points[i],b))
  const sample=point(),joints=points.map(p=>bind(p))
  return p=>{
    let min=Infinity,first=0,t=0
    for(let i=0;i<edges.length;i++){
      const u=edges[i].closestPointToPointParameter(p,true)
      const d=edges[i].at(u,sample).distanceToSquared(p)
      if(d<min){min=d;first=i;t=u}
    }
    const factors=new Map()
    for(const [index,share] of [[first,1-t],[first+1,t]]){
      const [ids,weights]=joints[index]
      for(let j=0;j<4;j++)if(weights[j]>0){
        const k=ids[j]
        factors.set(k,(factors.get(k)??0)+share*weights[j])
      }
    }
    if(factors.size>4)throw Error('Too many joint influences along a pen stroke')
    const ids=[0,0,0,0],weights=[0,0,0,0]
    let i=0
    for(const [id,w] of factors){ids[i]=id;weights[i++]=w}
    return [ids,weights]
  }
}

// Shape-preserving cubic interpolation through measured stations. Slopes
// are shared across sections and vanish at local maxima and minima.
export function profile(rows) {
  const tangent=rows.map((a,i)=>{
    const b=rows[i-1]||a,c=rows[i+1]||a
    return a.map((x,j)=>{
      if(i===0||i===rows.length-1)return (c[j]-b[j])/(c[0]-b[0])
      const left=(x-b[j])/(a[0]-b[0]), right=(c[j]-x)/(c[0]-a[0])
      return left*right<=0?0:2*left*right/(left+right)
    })
  })
  return at=>{
    let i=1
    while(i<rows.length-1&&rows[i][0]<at)i++
    const a=rows[i-1], b=rows[i], d=b[0]-a[0]
    const t=T.MathUtils.clamp((at-a[0])/d,0,1), u=1-t
    return a.slice(1).map((value,k)=>{
      const j=k+1
      return value+(b[j]-value)*t*t*(1+2*u)+d*t*u*(tangent[i-1][j]*u-tangent[i][j]*t)
    })
  }
}

// Joint positions, surfaces and variable-pressure ink share one rest space.
// A rigid detail can instead be built directly in its parent bone's space.
export function figureBuilder(name) {
  const base=new T.Group(), bones=[], joints={}, batches=new Map()
  base.name=name
  function bone(name,parent,x,y,z) {
    const b=new T.Bone()
    b.name=name
    b.position.set(x,y,z)
    parent.add(b)
    joints[name]=bones.length
    bones.push(b)
    return b
  }
  const bind=name=>()=>[joints[name],joints[name],0]
  function gradient(stops) {
    return p=>{
      let i=1
      while(i<stops.length-1 && p.y>stops[i][0])++i
      const a=stops[i-1],b=stops[i]
      return [joints[a[1]],joints[b[1]],T.MathUtils.smoothstep(p.y,a[0],b[0])]
    }
  }
  // Overlap the transitions along a chain. Each joint receives the
  // difference between adjacent smooth ramps, a partition of unity.
  function chain(first,ramps) {
    const indices=[first,...ramps.map(r=>r[2])].map(n=>joints[n])
    return p=>{
      const ids=[],w=[]
      let last=1
      for(let i=0;i<indices.length;i++){
        const next=i===ramps.length?0:T.MathUtils.smoothstep(p.y,ramps[i][0],ramps[i][1])
        if(last>next){ids.push(indices[i]);w.push(last-next)}
        last=next
      }
      if(ids.length>4)throw Error('A vertex crossed more than four joints')
      while(ids.length<4){ids.push(0);w.push(0)}
      return [ids,w]
    }
  }
  function patch(space,material,nu,nv,at,wrap=false,undertone=null){
    const weighted=typeof space==='function', parent=weighted?base:space
    if(!batches.has(parent))batches.set(parent,new Map())
    const map=batches.get(parent)
    if(!map.has(material))map.set(material,{pts:[],index:[],ids:[],weights:[],uv:[],counts:[]})
    const batch=map.get(material)
    const {pts,index,ids,weights,uv,counts}=batch
    const offset=pts.length/3, width=nu+Number(!wrap)
    if(undertone)batch.undertone??=new Array(offset).fill(0)
    counts.push(width*(nv+1))
    for(let j=0;j<=nv;j++)for(let i=0;i<width;i++){
      const p=at(i/nu,j/nv)
      pts.push(p.x,p.y,p.z)
      if(batch.undertone)batch.undertone.push(undertone?.(p,i/nu,j/nv)??0)
      uv.push(i/nu,j/nv)
      if(weighted){
        const [a,b,t]=space(p)
        if(Array.isArray(a)){ids.push(...a);weights.push(...b)}
        else {ids.push(a,b,0,0);weights.push(1-t,t,0,0)}
      }
      if(j && i<nu){
        const k=offset+j*width+i, n=k+(i===width-1?1-width:1)
        index.push(k-width,n-width,n,k-width,n,k)
      }
    }
    return batch
  }
  const tau=Math.PI*2
  function ball(space,m,x,y,z,w,h,d,steps=18) {
    patch(space,m,steps,12,(u,v)=>{
      const a=tau*u,b=Math.PI*(v-.5)
      return point(x+w*Math.sin(a)*Math.cos(b),y+h*Math.sin(b),z+d*Math.cos(a)*Math.cos(b))
    },true)
  }
  // Eye drawings share the nib geometry but keep their own pressure
  // and blink animation, even when a cheek uses the same material.
  function fixedStroke(space,m,pts,r=.06,taper=1){
    const path=new T.CatmullRomCurve3(pts.map(p=>Array.isArray(p)?point(...p):p))
    const count=Math.max(5,pts.length*3)
    const frames=path.computeFrenetFrames(count,false)
    const centers=path.getSpacedPoints(count)
    return patch(space,m,6,count,(u,v)=>{
      const i=Math.round(v*count)
      const radius=r*T.MathUtils.lerp(1,.047+.953*Math.sqrt(Math.sin(v*Math.PI)),taper)*(.99+.048*Math.sin(v*12.3))
      return centers[i].clone().addScaledVector(frames.normals[i],radius*Math.cos(tau*u))
        .addScaledVector(frames.binormals[i],radius*Math.sin(tau*u))
    },true)
  }
  function stroke(...args){
    const batch=fixedStroke(...args)
    const count=batch.counts.at(-1)
    const strokes=batch.strokes??=[]
    strokes.push({start:batch.pts.length/3-count,count})
  }
  function finish(){
    base.updateMatrixWorld(true)
    const rig=new T.Skeleton(bones)
    for(const [parent,materials] of batches)for(const [m,data] of materials){
      const {pts,index,ids,weights,uv,counts}=data
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      if(data.undertone)g.setAttribute('undertone',new T.Float32BufferAttribute(data.undertone,1))
      g.userData.surfaceCounts=counts
      for(const section of data.strokes??[])markStroke(g,m,6,section)
      g.setIndex(index)
      g.computeVertexNormals()
      let mesh
      if(ids.length) {
        g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
        g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
        mesh=new T.SkinnedMesh(g,m)
        mesh.bind(rig,new T.Matrix4())
        mesh.frustumCulled=false
      } else mesh=new T.Mesh(g,m)
      mesh.name=name+' / '+m.name
      parent.add(mesh)
    }
    return base
  }
  return {base,bone,bind,gradient,chain,patch,stroke,fixedStroke,ball,finish}
}
