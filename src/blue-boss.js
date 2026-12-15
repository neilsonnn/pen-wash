import { markDelayed } from './orbit-cards.js'
import * as T from 'three'
import {characterTime} from './character-time.js'
import {V,Q,PI,sin,cos,abs,sqrt,mix,bell,both,tau,atelier,pigment,faceWhite} from './boss-tools.js'
import {ink,paintLayers,layerColors} from './paint.js'
import {profile} from './humanoid.js'
import {drawEyes,eyeControls} from './portrait-eyes.js'
import {jacket,coatWash} from './blue-boss-coat.js'

const complexion=pigment('skin','#98aae7','#849ad6',.08,'#ced9ff')
const blue=pigment('skin','#9bafea','#8396d2',.052,'#dbe5ff',{seamInk:.17})
const jade=pigment('skin','#a8c2c3','#91acbf',.056)
const hair=pigment('hair','#1c1929','#100f1a',.19,'#4f567b')
const black=pigment('hair','#14121f','#100f19',.05,'#303046')
const pen=ink('#221c28')
const fine=ink('#322639')
const ease=T.MathUtils.smoothstep

// Coronal sections from the square chin to the crown. The face and
// moving lids share one broad front plane, tightening across the jaw.
const skull=profile([
  [-189,0,118,118,118],[-187,53,149,113,91],[-179,71,161,92,50],
  [-157,94,166,66,-7],[-141,98,161,55,-39],[-124,110,157,38,-71],[-75,116,150,16,-115],
  [-56,117,147,9,-136],[-38,133,149,7,-143],[-13,130,144,0,-147],
  [10,131,143,0,-149],[58,139,148,-2,-148],[78,135,142,-4,-144],[106,124,129,-7,-132],
  [142,102,91,-11,-105],[164,58,46,-15,-69],[171,0,-17,-17,-17]
])
function face(x,y,d=0){
  const [w,f,z]=skull(y)
  const r=Math.min(1,abs(x)/(w||1))
  // The bridge rises from the middle of the forehead. Pinch the saddle
  // between the arches and carry it under the nose before it tapers out.
  const bridge=bell(x,18+5*bell(y-42,22))*(21*bell(y-15,27)+12*bell(y-46,24))
  const temple=6*bell(x+111,19)*bell(y-84,13)
  return [x,y,z+(f-z)*sqrt(1-r**2.38)+bridge+temple+d]
}
function shell(a,y){
  const [w,,z,back]=skull(y),x=w*sin(a)
  return cos(a)>0?face(x,y):[x,y,z+(z-back)*cos(a)]
}

function expression(w){
  const {mesh,line}=w
  const head=w.joints.Head
  const origin=head.getWorldPosition(V())
  const skin=mesh(complexion,112,112,(u,v)=>shell((u-.5)*tau,mix(-189,171,v)))
  // Tide of the blue-green return on the temple. It crosses the cheek
  // and rolls under the jaw without creating a second contour.
  paintLayers(skin,(x,y,z)=>{
    x-=origin.x
    y-=origin.y
    z-=origin.z
    const turn=abs(x)-110+15*bell(y+36,47)+9*bell(y-126,42)
    return [1,.11,Math.max(turn,74-z)/8]
  })
  function draw(path,width=1.2,colour=pen){
    const curve=new T.CatmullRomCurve3(path.map(([x,y])=>V(x,y)))
    line(curve.getPoints((path.length-1)*5).map(({x,y})=>face(x,y,1.73)),width,colour,1)
  }
  drawEyes({
    head,skin:blue,white:faceWhite,pen,eyes:pen,field:()=>[0,0,0],
    span:[27,91],pupil:[3.1,3.4],travel:12.5,irisDrop:10.8,forward:s=>s>0?43:53,
    depth:(x,y)=>face(x,y,2.5)[2],
    limits:(s,u)=>{
      const top=7+(s>0?6:-1)*u+4*sin(u*PI)
      return [top-(s>0?26:21)*sin(u*PI)**.44,top]
    }
  })
  // The brow leans over the canthus and rolls away at the temple.
  for(const s of both){
    // A long shallow arch rolls around the low temple. Both the ink
    // and the volume follow the same curve through that turn.
    const lowered=s<0?1:0
    const outline=lowered
      ? [[10,41],[10,30],[17,14],[34,6],[61,11],[94,6.5],[111,17],
        [116,39],[114,55],[107,67],[95,71],[80,69],[59,62],[27,53],[15,49]]
      : [[11,41],[10,29],[17,15],[34,8],[61,15],[94,13],
        [113,27],[115,52],[100,76],[76,88],[56,83],[27,57],[20,47]]
    const arch=new T.CatmullRomCurve3(outline.map(([x,y])=>V(x,y)),true)
    const brow=(u,v,trace=false)=>{
      const {x,y}=arch.getPoint(u)
      // Roll quickly under the eye ridge. The longer upper slope goes
      // past the drawn crease and settles into the forehead.
      const upper=ease(y,14,58)
      const span=1+.19*upper
      const r=trace?.96:v*span
      const cx=lowered?65:58,cy=lowered?35:43
      const column=mix(cx,x,r),height=mix(cy,y,r)
      const crown=bell(column-cx,72)*bell(height-cy,lowered?49:56)
      const shoulder=ease(span-r,0,.31+.51*upper)
      const depth=30+lowered*(9+5*ease(column,50,90))
      const p=face(s*column,height,depth*crown*shoulder+(trace?1.35:-.85))
      // The low arch swells sideways over the temple and rolls into the forehead.
      const flare=lowered*ease(column,58,94)*bell(height-39,27)*shoulder
      p[0]-=15*flare
      p[1]-=4*flare
      return p
    }
    mesh(blue,80,28,(u,v)=>brow(u,v))
    line(Array.from({length:81},(_,i)=>brow(i/80,0,true)),[.38,1.03,1.26,1.03,.84,1.12,.36],fine,1)
    const stroke=(p,...r)=>draw(p.map(([x,y])=>[x*s,y]),...r)
    // A hooked inside turn opposes the longer convex fold on the far
    // side. The lines share the slope of the ridge without joining up.
    if(s>0)draw([[10,77],[9,62],[8,51],[5,43],[5,28],[10,18],[18,12]],[.14,.93,1.18,1.13,.94,.26],fine)
    else draw([[-13,77],[-13,63],[-8,49],[-11,38],[-11,26],[-6,16],[3,9]],[.18,.89,1.15,.94,1.19,.47],fine)
    stroke(lowered?[[1,80],[13,79],[43,89],[73,91],[93,89],[104,82],[110,70],[114,59]]
      :[[1,80],[13,82],[43,100],[73,105],[99,93],[110,80]],1.18)
    stroke([[32,-13],[56,-31],[75,-31],[88,-24],[96,-13]],1.12,fine)
    stroke([[75,-33],[81,-43],[93,-69],[100,-116]],1.11,fine)
    stroke([[30,-18],[43,-37],[64,-55],[90,-102],[90,-124],[71,-134]],1.25)
    stroke([[110,-18],[113,-42],[112,-62]],1.05)
    stroke([[111,-57],[115,-68]],1.09)
    stroke([[110,-74],[113,-95],[108,-119],[97,-135],[80,-151]],1.21)
    stroke([[88,9],[101,13],[111,12]],1.12)
    stroke([[87,12],[96,17],[101,22]],1.03)
    // The moustache rolls back into the lip. A few lower bristles
    // extend past the pigment and break the line of the frown.
    const whisker=(u,v)=>{
      const x=s*(1+78*u),y=-65-22*u**3-v*(9+10*sin(u*PI))
      return face(x,y,-.7+9*sin(v*PI)+3*sin(u*PI))
    }
    mesh(black,26,10,(u,v)=>whisker(u,v))
    for(let i=0;i<20;i++){
      const u=i/21
      const [x,y,z]=whisker(u+.051,1)
      line([whisker(u,.15),whisker(u+.027,.67),[x,y-4-2*sin(i*2.1),z+2]],1.63,pen)
    }
  }
  draw([[-78,-117],[-61,-103],[-31,-95],[-6,-95],[16,-94],[51,-99],[73,-110],[79,-116]],1.96)
  draw([[-49,-124],[-40,-117],[-18,-118],[3,-120],[16,-124],[30,-124],[41,-132]],1.43)
  draw([[-30,-153],[-25,-169],[-14,-185]],1.34)
}

function nose(w){
  const bridge=profile([
    [-83,0,0,184],[-79,17,17,181],[-68,30,33,177],[-48,35,42,166],
    [-26,29,37,157],[-8,21,32,148],[7,16,24,145],[15,13,23,141],[24,0,0,136]
  ])
  const tip=(a,y,d=0)=>{
    const [width,depth,z]=bridge(y)
    return [(width+d)*sin(a),y,z+(depth+d)*cos(a)]
  }
  const bridgeSkin=w.mesh(complexion,54,30,(u,v)=>tip(tau*u,-83+107*v))
  const origin=w.joints.Head.getWorldPosition(V())
  paintLayers(bridgeSkin,(x,y,z)=>{
    const side=abs(x-origin.x)-21+.23*(y-origin.y+34)
    return [.92,.19,Math.min(side,192-z+origin.z,y-origin.y+42,origin.y-y-9)/8]
  })
  for(const s of both){
    w.bead(jade,[s*31,-47,159],[16,18,16],Q(.22*s,0,-s*.26),26)
    w.line([[s*27,-61,174],[s*35,-59,172],[s*39,-60,169]],1.6,pen)
    if(s<0){
      w.line([face(18,12,2.8),tip(.71,12,6),tip(.11,9,4),tip(-.51,5,3),
        tip(-.96,-3,3),tip(-1.16,-19,2)],[.2,.97,1.19,1.1,.88,.11],pen)
    }else w.line([tip(.65,5,2),tip(.91,1,2),tip(1.15,-6,2),tip(1.19,-22,2)],1.21,fine)
    w.line([[s*24,-38,173],[s*31,-30,168],[s*39,-32,170],[s*46,-46,164],[s*41,-58,166]],1.37,pen)
  }
}

function ear(w,s){
  const q=Q(s*1.02,0,-s*.12)
  const place=(x,y,z)=>V(s*x,y,z).applyQuaternion(q).add(V(s*126,-39,7)).toArray()
  const edge=new T.CatmullRomCurve3([[-24,-4],[-23,18],[-14,37],[0,51],[15,52],[27,39],
    [30,15],[28,-5],[13,-23],[5,-43],[-13,-51],[-27,-45]].map(([x,y])=>V(x,y)),true)
  const bowl=w.mesh(jade,54,28,(u,v)=>{
    const p=edge.getPoint(u),r=sin(v*PI)
    const lip=5*bell(r-.79,.15)*ease(r*p.y,-40,-6)
    return place(p.x*r,p.y*r,cos(v*PI)*(v<.5?10:19)+(v<.5?lip:0))
  })
  const draw=w.relief(bowl,V(0,0,1).applyQuaternion(q))
  const stroke=(p,r,m=pen)=>draw(p.map(([x,y])=>place(x,y,2)),r,m,1.46)
  stroke([[-9,-26],[-3,-17],[2,-7],[-7,2],[-1,18],[9,32],[18,31]],1.54)
  stroke([[5,23],[11,11],[19,3]],1.26)
  stroke([[-6,3],[1,2],[10,-6]],1.31)
  stroke([[-10,-26],[-7,-22],[-3,-21]],[3,4,3],ink('#5c76bd'))
  stroke([[-6,3],[-2,1],[3,-3],[2,-9],[-1,-13]],[2,4,3,1],ink('#5b74ba'))
  stroke([[9,36],[15,35],[19,32]],[2,5,2],ink('#566bb2'))
}

function coiffure(w){
  // The sideburn hooks around the ear, then the same lock sweeps out
  // behind the collar. Both ends of each strip tuck into the skull.
  const hairline=profile([
    [0,106],[.22,121],[.78,137],[.98,99],[1.11,65],[1.16,-38],
    [1.28,-39],[1.41,4],[1.56,19],[1.78,-19],[2.06,-49],[2.43,-68],[PI,-86]
  ])
  const part=a=>a-.38*bell(a+1.09,.52)
  const lock=(a,v,lift=0)=>{
    const edge=hairline(abs(a))[0],back=ease(abs(a),1.62,2.21)
    a=part(a)
    const [x,y,z]=shell(a,mix(edge,171,v))
    const pad=(3+8*ease(y,0,91)+1.7*sin(18*a-5*v)+lift)*(1-v*v)*(1-.86*bell(y-90,48)*bell(abs(a)-1.16,.43))
    const tail=back*(1-v)**2.9
    return [x+pad*sin(a),y+8*v,z+pad*cos(a)-123*tail-20*v*v]
  }
  w.mesh(hair,156,42,(u,v)=>lock((u-.5)*tau,v))
  w.mesh(hair,156,6,(u,v)=>{
    const a=(u-.5)*tau
    const [x,y,z]=shell(part(a),hairline(abs(a))[0])
    return lock(a,0).map((p,i)=>mix(p,[x*.86,y+9,z*.79][i],v))
  })
  for(const s of both){
    for(let i=0;i<33;i++){
      const a=s*(.015+i*.037)
      w.line([lock(a,.33,1),lock(a-.02*s,.081,1),lock(a-.035*s,0,1),
        lock(a-.056*s,-.075-.045*sin(31*i),-3)],1.67,pen)
    }
    for(let i=0;i<33;i++){
      const a=s*(.02+i*.081)
      const v=.64+.27*sin(i*.22)
      const [x,y,z]=lock(a,v)
      w.line([[x,y-2,z],[x+4,y+4,z-2],[x+11+3*sin(13*i),y+8+3*cos(9*i),z-6]],1.61,pen)
    }
    for(let i=0;i<19;i++){
      const a=s*(1.113+.048*i/19)
      const [x,y,z]=lock(a,0)
      w.line([lock(a,.13),[x,y,z],[x-3*s,y-2*sin(i*9),z+8+3*cos(i*6)]],1.7,pen)
    }
    for(let i=0;i<13;i++){
      const a=s*(1.99+i*.053)
      const [x,y,z]=lock(a,0)
      w.line([lock(a,.14),lock(a,.02,2),[x+6*s,y-3-3*cos(i*9),z-6]],1.56,pen)
    }
  }
  for(const [dx,dy] of [[-38,-32],[-50,-15],[-45,-6],[-34,18],[-25,29],[-6,52],[-2,43],[4,37]]){
    const [x,y,z]=lock(-.69,.04)
    w.line([lock(-.52,.1),[x,y,z],[x+dx*.64,y+dy*.27+5,z+11],[x+dx,y+dy,z+21]],1.54,pen)
  }
}

// He spots movement, checks the other side, then locks eyes again.
// Time, sideward aim and how much the lids narrow.
const loopSeconds=12
const glances=[
  [.75,.94,0], [1.63,.68,.21],
  [3.13,-.65,0], [3.75,-.53,.12],
  [5.25,.26,.06], [5.88,.97,0], [6.63,.84,.29],
  [8.5,-.54,0], [9.38,-.34,.13], [10.63,0,0]
]
function attention(t){
  let x=0,squint=0
  for(const [start,side,lid] of glances){
    if(t<start)break
    const k=ease(t,start,start+.115)
    x=mix(x,side,k)
    squint=mix(squint,lid,k)
  }
  return {x,squint}
}
function blink(t){
  // Hold contact for a full drawing on threes. The upper lid opens
  // more slowly than it falls, especially on the second quick blink.
  let closed=0
  for(const beat of [1.5,4.875,5.25,8.375,10.5]){
    const d=t-beat
    closed=Math.max(closed,ease(d,-.15,-.04)*(1-ease(d,.085,.205)))
  }
  return closed
}

export function blueBoss(){
  const scene=new T.Scene(),root=new T.Group()
  const camera=new T.OrthographicCamera(-728,728,408,-408,1,18000)
  const target=V()
  camera.position.set(0,0,5400)
  camera.lookAt(target)
  root.name='Blue boss'
  const w=atelier(root,root.name)
  const chest=w.joint('Chest',null,0,0,0)
  const head=w.joint('Head','Chest',0,239,201)
  jacket(w)
  w.bind('Chest',(_,y)=>['Head',ease(y,100,229)])
  w.lathe(jade,[[60,0,0,95],[72,118,112,94],[131,138,131,103],
    [201,136,124,140],[244,108,98,166],[255,0,0,170]],60)
  w.bind('Head')
  expression(w)
  nose(w)
  for(const s of both)ear(w,s)
  coiffure(w)
  w.finish()
  coatWash(root)
  const pivot=head.getWorldPosition(V())
  for(const mesh of root.children)if(mesh.material===hair){
    paintLayers(mesh.geometry,(x,y,z)=>{
      const sweep=y-pivot.y+.27*x-18*sin(z*.026)
      const sheen=bell(sweep-155,14)+.65*bell(sweep-112,8)
      return [.66*sheen,0,.01+.54*sin(x*.17+z*.08)]
    })
    layerColors(mesh,'#535e84',.9,'#232335',0)
  }
  for(const mesh of root.children)if(mesh.material===complexion){
    layerColors(mesh,'#aac5c2',1,'#7893b8',.4)
  }
  root.position.set(77,-110,-120)
  // Hold the opening pose throughout the glance, including the blink.
  chest.quaternion.copy(Q(-.58,0,.16))
  head.position.x=32
  head.quaternion.copy(chest.quaternion).invert().multiply(Q(-.463,.093,.222))
  scene.add(markDelayed(root,head))
  const eyes=eyeControls(head)
  function update(time,dt,settings){
    const eyeTime=characterTime(time,settings).eyes%loopSeconds
    const look=attention(eyeTime)
    eyes((1-blink(eyeTime))*(1-look.squint),look.x)
  }
  update(0)
  return {scene,camera,target,update,loopSeconds,sealCut:true}
}
