import {Group,MathUtils} from 'three'
import {figureBuilder,point as V} from './humanoid.js'
import {ink,paintLayers} from './paint.js'

const {PI,sin,cos,abs}=Math
const {lerp,clamp}=MathUtils
const lidDrop=.928, columns=64, rows=8

// An eye is a pair of independently drawn lid curves in a facial chart.
// The cornea, iris, two skin folds and ink all occupy that same surface.
// The upper fold really passes over the pupil. A blink never scales the iris.
export function drawEyes({head,skin,field,white,pen,eyes,span,depth,limits,pupil,forward,travel,weight=1,irisDrop=.414,liner=1.43,rim=1.09,lashes=false}) {
  const {patch,fixedStroke:stroke,finish}=figureBuilder('Eyes')
  const extent=s=>typeof span==='function'?span(s):span
  const along=(s,x)=>{
    const [start,end]=extent(s)
    return clamp((abs(x)-start)/(end-start),0,1)
  }
  const folds=[]
  for(const s of [-1,1]){
    const [start,end]=extent(s)
    const group=name=>{
      const node=head.getObjectByName(name+s)??new Group()
      if(!node.parent)head.add(node)
      node.name=name+s
      return node
    }
    const pivot=group('Lid'),lower=group('Rim'),iris=group('Iris')
    iris.userData.inkFill=true
    const map=(u,v,d=0,offset=0)=>{
      const x=s*lerp(start,end,u)
      const [lo,hi]=limits(s,clamp(u,0,1))
      const y=lerp(lo,hi,v)+offset*weight
      return V(x,y,depth(x,y)+d*weight)
    }
    patch(head,white,53,7,(u,v)=>map(u,v))
    for(const top of [false,true]){
      const root=top?pivot:lower, sign=top?1:-1
      folds.push({root,s,top})
      patch(root,skin,62,11,(u,v)=>{
        // Return into the face at the outer edge of the fold, and wrap
        // around the edge of the cornea at the canthi.
        const p=1.08*u-.04
        const lift=1.89+.33*sin(PI*v)-5.2*v**3-4.4*(1-MathUtils.smoothstep(Math.min(u,1-u),0,.038))
        return map(p,+top,lift,sign*(13.4*v-.21))
      })
      const edge=Array.from({length:24},(_,i)=>map(i/23,+top,2.43))
      if(top){
        edge.unshift(map(-.126,1,1.67,-.18),map(-.043,1,2.26,.09))
        edge.push(map(1.075,1,1.49,-.826))
      }
      if(top||rim>0)stroke(root,pen,edge,(top?liner:rim)*weight)
      // The nib revisits just the heavy section of the upper line.
      if(top){
        stroke(root,pen,Array.from({length:13},(_,i)=>map(-.068+i*.072,1,2.51,.711)),1.01*weight)
        if(lashes){
          stroke(root,pen,[map(.006,1,2.51,.94),map(.28,1,2.62,1.74),map(.63,1,2.53,1.39),map(.94,1,2.48,.43)],1.56*weight)
          for(let k=0;k<3;k++){
            const a=.091+.091*k
            stroke(root,pen,[map(a,1,2.57,.3),map(a-.116,1,2.87,2.65),map(a-.207,1,3.49,6.94-k*.27)],(1.26-.13*k)*weight)
          }
          stroke(root,pen,[map(.84,1,2.42,.1),map(1,1,2.98,-.24),map(1.19,1,3.08,1.74)],1.52*weight)
          stroke(root,pen,[map(1.02,1,2.68),map(1.12,1,2.7,2.18),map(1.12,1,2.65,4.1)],1.01*weight)
        }else stroke(root,pen,[map(.091,1,2.51),map(-.038,1,2.37,-1.91),map(-.105,1,2,-6.4)],1.18*weight)
      }
    }
    // Neutral sight is set in face coordinates. The two apertures can
    // have very different lengths, but share a displacement in model units.
    const neutral=forward?.(s)??lerp(start,end,.5)
    const track=[]
    // Sample the surface along the lid at successive stages of closure.
    // Only the interpolated transform changes during playback.
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
      const xAim=neutral+(travel??.3*(end-start))*(2*i/columns-1)
      const u=(xAim-start)/(end-start)
      const {x,y,z}=map(u,1-lidDrop*j/rows,0,-irisDrop*(1-j/rows))
      const e=.27*weight
      const dx=(depth(x+e,y)-depth(x-e,y))/(2*e)
      const dy=(depth(x,y+e)-depth(x,y-e))/(2*e)
      track.push([x,y,z,dx,dy])
    }
    iris.userData.track=track
    const [r,h]=typeof pupil==='function'?pupil(s):pupil
    // Keep the curvature beyond the tangent. Otherwise the whites of a
    // deeply recessed eye can slice a flat edge into the moving pupil.
    const [cx,cy,cz,gx,gy]=track[columns/2]
    function disk(mat,dx,dy,w,t,d){
      patch(iris,mat,32,5,(u,v)=>{
        const a=2*PI*u
        const x=dx+v*w*cos(a),y=dy+v*t*sin(a)
        const curve=depth(cx+x,cy+y)-cz-gx*x-gy*y
        return V(x,y,curve+weight*(d+.14*(1-v*v)))
      },true)
    }
    disk(pen,0,0,r,h,.547)
    disk(eyes,0,0,.78*r,.81*h,.819)
    disk(ink('#130f1a'),0,.07*h,.47*r,.641*h,1.036)
    if(lashes){
      disk(ink('#fffefd'),.36*r,.22*h,.23*r,.12*h,1.26)
      disk(ink('#85819c'),-.38*r,-.46*h,.15*r,.21*h,1.12)
    }else disk(ink('#fffefd'),-.21*r,-.46*h,.118*r,.121*h,1.29)
  }
  finish()
  for(const {root,s,top} of folds)for(const mesh of root.children){
    const g=mesh.geometry
    const p=g.attributes.position.clone()
    const fold=mesh.material===skin
    if(fold)paintLayers(g,field)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),[lo,hi]=limits(s,along(s,x))
      const t=fold?1-g.attributes.uv.getY(i):1
      const closed=y+t*(hi-lo)*(top?-lidDrop:1-lidDrop)
      p.setXYZ(i,x,closed,p.getZ(i)+depth(x,closed)-depth(x,y))
    }
    g.morphAttributes.position=[p]
    mesh.updateMorphTargets()
  }
}

export function eyeControls(head){
  const actors=[-1,1].map(s=>{
    const iris=head.getObjectByName('Iris'+s)
    iris.matrixAutoUpdate=false
    return {s,iris,lids:['Lid','Rim'].flatMap(name=>head.getObjectByName(name+s).children)}
  })
  return (open,side,vertical=0)=>{
    const closure=clamp(1-open,0,1)
    const v=closure*rows,row=Math.min(rows-1,Math.floor(v))
    for(const {s,iris,lids} of actors){
      for(const o of lids)o.morphTargetInfluences[0]=closure
      const u=clamp(1+side*s,0,2)*columns/2,col=Math.min(columns-1,Math.floor(u))
      const i=row*(columns+1)+col, j=i+columns+1
      const track=iris.userData.track
      const [x,y,z,dx,dy]=track[i].map((a,k)=>lerp(
        lerp(a,track[i+1][k],u-col),lerp(track[j][k],track[j+1][k],u-col),v-row))
      // Follow the corneal tangent for small vertical saccades. The two
      // eyelids converge on the same point regardless of starting aim.
      const lift=vertical*(1-closure)
      iris.matrix.set(1,0,0,x,0,1,0,y+lift,dx,dy,1,z+lift*dy,0,0,0,1)
      iris.matrixWorldNeedsUpdate=true
      iris.visible=open>.047
    }
  }
}
