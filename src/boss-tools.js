import * as T from 'three'
import { batchSurfaces, markStroke } from './surfaces.js'
import { paint,ink } from './paint.js'

const V=(...p)=>new T.Vector3(...p)
const Q=(y=0,x=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const {sin,cos,PI,sqrt,exp,abs}=Math
const both=[-1,1],tau=PI*2
const sat=x=>Math.max(0,Math.min(1,x))
const mix=(a,b,t)=>a+(b-a)*t
const bell=(x,w)=>exp(-((x/w)**2))
const at=(rows,y)=>{
  let i=1
  while(i<rows.length-1&&y>rows[i][0])i++
  const a=rows[i-1], b=rows[i], t=sat((y-a[0])/(b[0]-a[0]))
  return a.map((v,j)=>mix(v,b[j],t))
}
const oval=([y,w,d,z=0,x=0],a)=>[x+w*sin(a),y,z+d*cos(a)]
const radial=(n,f)=>Array.from({length:n+1},(_,i)=>f(tau*i/n))

function atelier(root,label='Boss'){
  const cuts=new Map(),bones=[],joints={}
  let active,offset=V(),transition
  function joint(key,parent,...position){
    const bone=new T.Bone()
    bone.name=key
    bone.position.set(...position)
    bone.userData.id=bones.length
    bones.push(bone)
    joints[key]=bone
    ;(joints[parent]||root).add(bone)
    return bone
  }
  function bind(key,fn){
    active=joints[key]
    offset=active.getWorldPosition(V())
    transition=fn
  }
  function cut(m,g){
    if(!g.attributes.normal)g.computeVertexNormals()
    g.deleteAttribute('uv')
    const ids=[],weights=[],v=g.attributes.position
    for(let i=0;i<v.count;i++){
      const pair=transition?.(v.getX(i),v.getY(i),v.getZ(i))
      const amount=pair?sat(pair[1]):0
      ids.push(active.userData.id,pair?joints[pair[0]].userData.id:0,0,0)
      weights.push(1-amount,amount,0,0)
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    g.translate(...offset)
    if(!cuts.has(m))cuts.set(m,[])
    cuts.get(m).push(g)
    return g
  }
  function mesh(m,n,l,f){
    const p=[],idx=[]
    for(let j=0;j<=l;j++)for(let i=0;i<=n;i++){
      p.push(...f(i/n,j/l,i,j))
      const k=p.length/3-1
      if(i&&j)idx.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(idx)
    g.userData.panelWidth=n+1
    return cut(m,g)
  }
  function lathe(m,rows,n=32,fn=oval){
    mesh(m,n,rows.length-1,(u,v,i,j)=>fn(rows[j],(u-.5)*tau,j))
  }
  function bead(m,p,s,r=Q(),n=16){
    const g=new T.SphereGeometry(1,n,Math.ceil(n*.66)).scale(...s).applyQuaternion(r).translate(...p)
    cut(m,g)
  }
  function sweep(m,pts,widths,segments=9,steps=4){
    if(typeof widths==='number')widths=[widths,widths]
    const curve=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
    const count=steps*(pts.length-1)
    const centers=[],radii=[]
    for(let i=0;i<=count;i++){
      const t=i/count
      const a=t*(widths.length-1), k=Math.min(widths.length-2,Math.floor(a))
      centers.push(curve.getPoint(t))
      radii.push(mix(widths[k],widths[k+1],a-k))
    }
    const up=V(0,0,1),side=V(),nx=V()
    const frames=centers.map((c,i)=>{
      const dir=centers[Math.min(i+1,count)].clone().sub(centers[Math.max(0,i-1)]).normalize()
      if(Math.abs(up.dot(dir))>.999)up.set(0,1,0)
      side.crossVectors(dir,up).normalize()
      up.crossVectors(side,dir).normalize()
      return [side.clone(),up.clone()]
    })
    return mesh(m,segments,count,(u,v,i,j)=>nx.copy(centers[j])
      .addScaledVector(frames[j][0],radii[j]*cos(tau*u))
      .addScaledVector(frames[j][1],radii[j]*sin(tau*u)))
  }
  function line(p,r=.92,m=pen,k=3,detail=true){
    // Let the point touch, bear down, then lift in a longer, lighter stroke.
    const nib=typeof r==='number'?[.09,r*.76,r*.91,r*.83,r*.69,r*.56,.06]:r
    const g=sweep(m,p,nib,6,k)
    if(detail)markStroke(g,m,6,{seam:true})
  }
  function relief(geometry,direction=V(0,0,1)){
    const surface=new T.Mesh(geometry,skin)
    const local=offset.clone()
    const ray=new T.Raycaster()
    ray.ray.direction.copy(direction).negate()
    // Cast from the artist's tangent chart onto the finished 3D surface,
    // once in bind space. The new nib vertices inherit the same skinning.
    return (path,r=.99,m=pen,lift=1.6)=>{
      const curve=new T.CatmullRomCurve3(path.map(p=>V(...p)))
      let run=[]
      const flush=()=>{if(run.length>1)line(run,r,m,1);run=[]}
      for(const p of curve.getPoints((path.length-1)*5)){
        ray.ray.origin.copy(p).add(local).addScaledVector(direction,180)
        const contact=ray.intersectObject(surface,false)[0]
        if(contact)run.push(contact.point.sub(local).addScaledVector(direction,lift).toArray())
        else flush()
      }
      flush()
    }
  }
  function finish(){
    root.updateMatrixWorld(true)
    const rig=new T.Skeleton(bones)
    for(const [m,gs] of cuts){
      const joinSeams=label==='Boss' && (m.userData.region==='cloth'||m.userData.region==='detail')
      const g=batchSurfaces(gs,{joinSeams})
      const surface=new T.SkinnedMesh(g,m)
      surface.bind(rig)
      surface.frustumCulled=false
      surface.name=label+' / '+m.name
      root.add(surface)
    }
  }
  return {joint,joints,bind,cut,mesh,lathe,bead,line,sweep,relief,finish}
}

const pen=ink('#22191f'),sepia=ink('#5b3a31'),black=ink('#19131e'),shale=ink('#363449')
const pigment=(region,c,shadow,spec=.07,highlight='#f9e4d0',extra={})=>paint(c,{region,shadow,spec,highlight,...extra})
const skin=pigment('skin','#ffdfbd','#f5bc99')
const knuckle=pigment('skin','#ffdaac','#e6966e')
const ear=pigment('skin','#ffdbba','#e39d80')
const nail=pigment('detail','#ffe6c8','#dca584')
const hair=pigment('hair','#272125','#171624',.13,'#8f8193')
const curl=pigment('hair','#352d31','#201c22',.09,'#9d92a0')
const brim=pigment('detail','#3762d8','#2948a7',.18,'#9dc2ff')
// Keep the brush pickup independent of palette edits to the blue felt.
const underside=pigment('detail','#6396e7','#5c85d4',.13,'#b6d0ff',{seed:153.22})
const felt=pigment('detail','#254dd6','#23439c',.12,'#9caeff',{seed:100.079})
const hatband=pigment('detail','#302e33','#211f25',.13,'#4c4156')
// Lift the shoulder behind the smoking hand. The reserve follows the sleeve in bind space.
const wool=pigment('cloth','#7880a0','#565d84',.14,'#afb6d5',{seamInk:.06,reserve:[-427,761,167,180]})
const lapel=pigment('cloth','#6b7693','#535b7b',.15,'#a6b8e4')
const pocket=pigment('cloth','#777f96','#565f79')
const cotton=paint('#fffbf7',{region:'detail',unink:1,seamInk:.14})
const silk=pigment('detail','#ef4f79','#c32d62',.24)
const band=pigment('detail','#f5cd7a','#ce873a',.77,'#fffad1')
const shoe=pigment('cloth','#25212e','#15111c',.48,'#a8a5c6')
const faceWhite=paint('#fffefb',{region:'detail',unink:1})

export { V,Q,sin,cos,PI,sqrt,exp,abs,both,tau,sat,mix,bell,at,oval,radial,atelier,pen,sepia,black,shale,pigment,skin,knuckle,ear,nail,hair,curl,brim,underside,felt,hatband,wool,lapel,pocket,cotton,silk,band,shoe,faceWhite }
