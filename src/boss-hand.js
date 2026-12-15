import * as T from 'three'
import { ink,paintLayers } from './paint.js'
import { V,Q,sin,cos,both,tau,sat,mix,bell,radial,pen,sepia,black,pigment,knuckle,nail,cotton,band } from './boss-tools.js'

// Hand-local reference stations. The opposed thumb and index pinch the
// filter, with the other fingers bending back toward the palm in depth.
// The second and fifth intervals give the two independent flexion pivots.
export const wrist=V(-310,-257,385)
export const inHand=(s,[x,y,z])=>V(-s*(x-418),665-y,z-385)
const grip=inHand(-1,[680,412.7,147])
export const cigaretteAxis=inHand(-1,[512,420,435]).sub(grip)
// Leave exposed filter between the pinch and the lips.
export const cigaretteStart=grip.clone().addScaledVector(cigaretteAxis,-.115)
const ash=pigment('detail','#89828d','#5e4956')

export const digitPaths=[
  [[496,507,320,0],[521,485,319,24],[540,462,304,23],[563,440,281,21],[576,419,262,20],
   [590,404,250,20],[611,393,241,17],[641,391,226,16],[660,392,214,16],[673,392,204,15],[682,390,196,11],[688,389,192,0]],
  [[507,527,349,0],[532,499,353,29],[558,476,359,26],[580,471,351,24],[612,472,331,21],
   [644,473,307,21],[660,479,293,19],[676,488,282,18],[684,493,271,18],[697,498,255,15.5],[706,500,244,11],[711,501,240,0]],
  [[499,556,375,0],[521,542,388,26],[542,538,392,22],[575,528,392,21],[611,532,372,20],
   [645,539,347,20],[658,546,338,18],[671,552,327,17],[679,557,319,16.7],[691,560,308,15],[698,562,300,11],[703,563,295,0]],
  [[481,600,412,0],[518,594,417,23],[541,593,423,20],[574,588,424,19],[596,589,411,18],
   [623,597,389,18.8],[632,602,381,16],[643,606,373,15],[650,608,368,14.8],[662,610,356,13],[670,611,347,10],[674,611,342,0]],
  [[463,605,354,0],[485,573,347,32],[492,546,302,33],[507,517,267,29],[523,487,244,26],
   [548,477,221,25],[565,466,221,23],[581,457,226,21],[599,447,236,20],[612,439,248,18],[620,436.4,256,12],[626,435,260,0]]
]
const strip=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const glint=ink('#ffefbc')

// Broad wrist, thenar pad and arched metacarpals. Turn the sections from
// the angle of the cuff to the line of the knuckles.
const palmCurves=(()=>{
  const sections=[
    [395,703,361,  0,0,0,    0,0,0],
    [404,688,366,  18,33,26,-12,-8,33],
    [425,663,373,  25,48,32,-15,-15,44],
    [451,635,382,  26,53,40,-12,-16,47],
    [482,607,377,  24,57,46,-13,-20,47],
    [505,575,370,  21,57,57,-15,-18,47],
    [520,552,365,  26,58,64,-17,-19,46],
    [526,543,365,  24,63,63,-16,-18,41],
    [531,527,363,  17,60,60,-15,-13,32],
    [542,516,361,  11,55,45,-10,-10,19],
    [551,514,365,  0,0,0,     0,0,0]
  ]
  return [0,3,6].map(i=>new T.CatmullRomCurve3(sections.map(v=>V(...v.slice(i,i+3)))))
})()
// Start the palm at the same ring as the shirt. Continuing the wrist
// under the cuff pushes its closed end through the cloth on a deep bend.
export const palmRings=45
export function palmSurface(s,u,v) {
  v=mix(1/6,1,v)
  const a=u*tau
  const [center,width,depth]=palmCurves.map(c=>c.getPoint(v))
  const f=sin(a),h=cos(a)
  const mound=bell(v-.68,.24)*Math.max(0,f)
  // The tendons spread from a narrow wrist into four distinct knuckles.
  const channels=3.2*mound*cos(h*10+v*1.6)
  const ridge=3.2*bell(v-.46,.026)+2.5*bell(v-.54,.03)+4.6*bell(v-.65,.039)
  const side=h*(1+.12*f*f)
  const p=center.addScaledVector(width,side)
    .addScaledVector(depth,f*(1+.25*h*h)+channels/47)
  p.x-=ridge*bell(h+.87,.4)
  return inHand(s,p.toArray())
}
// The wrist has a thin first wash. The second wash settles on the
// gripping fingers, with a lighter touch on the index and little finger.
const palmLoad=.17
function glaze(part,load){
  const width=part.userData.panelWidth
  const rings=part.attributes.position.count/width-1
  paintLayers(part,(_x,_y,_z,i)=>[load(Math.floor(i/width)/rings),0,1])
}
function palm(w,s) {
  const {bind,mesh}=w
  bind('Hand'+s)
  const local=p=>inHand(s,p).toArray()
  const back=mesh(knuckle,48,palmRings,(u,v)=>palmSurface(s,u,v))
  glaze(back,t=>palmLoad*T.MathUtils.smoothstep(t,.1,.47))
  const dorsal=w.relief(back)
  const mark=(p,r=.86,m=pen)=>dorsal(p.map(([x,y])=>local([x,y,385])),r,m,.74)
  // Long dry hairs cross the wrist contour at a slant. Give each strand
  // a partly loaded root and a fine, almost straight trailing end.
  const hairline=[.12,.85,.69,.61,.64,.48,.06]
  mark([[397,601],[398,608],[401,615]],.98)
  mark([[402,600],[401,615],[404,626],[409,638]],hairline)
  mark([[405,592],[406,600],[410,616],[412,624]],hairline)
  mark([[420,578],[422,589],[422,594],[425,605],[427,614]],hairline,sepia)
  mark([[431,565],[433,573],[438,585],[441,601]],hairline)
  mark([[434,570],[435,579],[438,585]],.61,sepia)
  mark([[449,552],[447,558],[447,565],[449,570]],.75,sepia)
  mark([[463,528],[466,533],[468,540]],.94)
  mark([[464,530],[461,542],[461,553],[466,571]],hairline,sepia)
  mark([[412,603],[420,594],[431,579],[440,569],[450,556],[464,540]],.84,sepia)
  mark([[440,606],[445,599],[461,584],[475,573]],.84)
  mark([[445,599],[463,589],[479,581]],.88,sepia)
  mark([[475,587],[484,578],[493,569]],1.02)
  // Flat, hooked strokes where the dorsal skin folds at the knuckles.
  mark([[479,557],[482,548],[487,541],[491,532],[495,530],[502,530],[514,524]],1.07)
  mark([[480,527],[491,518],[504,511]],.92,sepia)
  mark([[486,518],[495,511],[502,507],[510,505]],.98)
  mark([[486,562],[496,554],[504,554],[516,552]],.9)
  mark([[494,560],[500,555],[506,555]],.7,sepia)
  mark([[494,667],[503,664],[515,658],[523,651]],1)
  mark([[506,631],[516,634],[531,634],[539,631],[553,619]],.93,sepia)
  mark([[530,617],[542,619],[551,613],[558,612]],.92)
  mark([[530,566],[536,569],[547,568],[556,566]],1.12)
  mark([[529,512],[536,514],[548,511],[558,508]],.96)
  mark([[449,704],[457,697],[464,696],[480,694],[500,679]],.92)
  mark([[494,485],[502,487],[518,480]],.98)
  // Interrupted lifeline, transverse folds and the crease at the wrist.
  const inside=w.relief(back,V(0,0,-1))
  const crease=(p,r=1)=>inside(p.map(([x,y])=>local([x,y,385])),r,sepia,1.2)
  crease([[419,663],[447,659],[472,653],[487,634]])
  crease([[431,623],[455,620],[468,606],[481,578],[486,559]],1.23)
  crease([[447,628],[472,611],[476,599]],.83)
  crease([[453,544],[479,547],[489,554],[506,577],[515,595]],1.06)
  crease([[458,511],[497,531],[517,554],[531,578]])
  crease([[502,523],[514,529],[522,542]],.84)
}

// A local chart for each phalanx keeps the nail bed, knuckles and gold
// bands on the same surface under flexion. Zero angle faces the nail.
function finger(w,s,k) {
  const {joint,bind,mesh,line}=w
  const path=digitPaths[k],id=s+' '+k,base='Digit '+id,tip='Tip '+id
  const a=inHand(s,path[2]),b=inHand(s,path[5]),axis=b.clone().sub(a)
  joint(base,'Hand'+s,...a)
  joint(tip,base,...axis)
  const unit=axis.clone().normalize(),length=axis.length()
  bind(base,(x,y,z)=>{
    const t=(x*unit.x+y*unit.y+z*unit.z)/length
    return t<0?['Hand'+s,-t*2.2]:[tip,(t-.62)*1.37]
  })
  const centerline=new T.CatmullRomCurve3(path.map(p=>inHand(s,p).sub(a)))
  const thumb=k===4
  const out=thumb?V(s*.37,.05,-1):V(-s*.06,.12+.062*k,1)
  function at(t,angle,lift=0){
    const v=sat(t/11)
    const center=centerline.getPoint(v),tangent=centerline.getTangent(v)
    const lateral=tangent.clone().cross(out).normalize().multiplyScalar(-s)
    const face=lateral.clone().cross(tangent).normalize().multiplyScalar(-s)
    const i=Math.min(10,Math.floor(t)),f=t-i
    const r=i===10 ? path[10][3]*Math.sqrt(1-f) : mix(path[i][3],path[i+1][3],f)
    const c=cos(angle),d=sin(angle)
    const nailPlane=1-.118*bell(t-8.91,1.21)*Math.max(0,c)**4
    const ridge=bell(t-5,.46),root=k===1?bell(t-2.73,.33):0
    const jointRidge=1+.066*ridge+.08*root+.042*bell(t-7.25,.43)
    const extensor=k>0&&!thumb?Math.max(0,-d)*(.083*ridge+.106*root):0
    return center.addScaledVector(lateral,d*(r*(1+c*c*.057+extensor)+lift))
      .addScaledVector(face,c*(r*(1+.11*d*d)*nailPlane*jointRidge+lift))
  }
  const digit=mesh(knuckle,26,55,(u,v)=>at(v*11,tau*u))
  const load=[.174,.395,.32,.075,.09][k]
  glaze(digit,t=>mix(palmLoad,load,T.MathUtils.smoothstep(t,.04,.28))*(1-.22*T.MathUtils.smoothstep(t,.56,.95)))
  const trace=(pts,r=1.06,m=pen)=>line(pts.map(([t,a])=>at(t,a,1.05)),r,m)
  const bias=[.18,-.2,.12,-.09,.17][k]
  // The index and middle knuckles bear the grip. The little finger
  // hangs loose, so leave the face of its last two joints open.
  if(k===1){
    trace([[1.45,-.38],[1.89,-.26],[2.26,-.49],[2.61,-.86]],.94)
    trace([[2.69,-.55],[2.58,-.29],[2.42,.04],[2.29,.37]],1.05)
    trace([[2.48,-.43],[2.39,-.19],[2.21,.21],[2.11,.45]],.92,sepia)
    trace([[2.32,-.31],[2.26,-.19],[2.23,-.14]],1.12)
    trace([[4.63,-.57],[4.55,-.23],[4.58,.15],[4.67,.46]],1.06)
    trace([[4.63,-.29],[4.67,-.58],[4.78,-.39],[4.74,-.02],[4.73,.32]],1.05)
    trace([[4.71,-.6],[4.7,-.32],[4.68,-.06]],.78,sepia)
    trace([[3.13,.87],[3.33,1.03],[3.54,1.17]],1)
  }else if(k===2){
    trace([[4.74,.24],[4.75,-.12],[4.81,-.56],[4.85,-.31],[4.95,.04],[5.08,.36]],1.1)
    trace([[4.96,.22],[5.04,.36],[5.1,.25]],.87,sepia)
  }else if(k===0){
    trace([[2.31,-.68],[2.23,-.34],[2.24,.06],[2.16,.57]],1.16)
    trace([[2.12,-.61],[2.11,-.26],[2.09,.06]],.84,sepia)
    trace([[5.24,-.89],[4.91,-.36],[4.48,.11],[4.12,.49]],.98)
    trace([[5.04,-.68],[4.69,-.27],[4.2,.34]],.85,sepia)
    trace([[6.82,-.88],[6.6,-.1],[6.55,.18],[6.79,.5]],.82,sepia)
  }else if(thumb){
    trace([[5.07,-.45],[4.98,-.22],[5.06,-.05],[5.02,.45],[5.11,.77]],1.09)
    trace([[5.16,-.3],[5.11,.04],[5.17,.44]],.91)
    trace([[7.14,-.66],[7.03,-.33],[7.15,.12],[7.16,.34]],.88,sepia)
  }
  if(k<2){
    trace([[1.06,-.76],[1.38,-.57],[1.64,-.5],[1.81,-.71]],.97)
  }
  for(const t of [4.9,7.2]){
    trace([[t,2.36],[t-.06,2.84],[t+.09,3.39],[t,3.97]],1.06,sepia)
    trace([[t+.14,2.69],[t+.1,3.14],[t+.23,3.55]],.88,sepia)
  }
  // Follow the digit's curved nail plane. The cuticle is squarer than
  // the free edge and there is a break in its ink on the lit side.
  function bed(u,v,lift=.6){
    const x=2*u-1
    const t=mix((k===0?8.13:7.45)+.32*x*x,9.56-.28*x**4,v)
    return at(t,x*(.586+.054*v)+bias*.5+.14,lift+.41*(1-x*x))
  }
  mesh(nail,12,11,(u,v)=>bed(u,v))
  line(strip(7,t=>bed(0,t,1.14)),.95,pen,1)
  line(strip(9,t=>bed(t,1,1.14)),.76,sepia,1)
  line(strip(7,t=>bed(1,1-t,1.14)),.99,pen,1)
  line(strip(9,t=>bed(1-t,0,1.14)),1.09,pen,1)
  if(k===2||k===3){
    const center=k===2?2.86:2.87
    const half=k===2?.208:.236
    const around=(angle,h,r)=>at(center+h*half-.31*cos(angle),angle,r)
    const section=[[-1,-2],[-1,1.1],[-.84,3.54],[-.47,4.19],[.31,4.56],[.73,4.06],[1,2.27],[1,-2],[-1,-2]]
    mesh(band,36,section.length-1,(u,v,i,j)=>around(u*tau,...section[j]))
    for(const side of both)line(radial(36,t=>around(t,side*.95,3.1)),[.94,.86,.72,.94],pen,1)
    line(strip(14,t=>around(-.28+t*.96,-.41,4.63)),1.6,glint,1)
    line(strip(6,t=>around(1.15+t*.35,.57,4.4)),1.22,glint,1)
  }
}

function cigarette(w) {
  const {joint,bind,mesh,line}=w
  const start=cigaretteStart,axis=cigaretteAxis
  const right=axis.clone().cross(V(0,1,0)).normalize()
  const up=right.clone().cross(axis).normalize()
  function tube(t,a=0,r=0) {
    return axis.clone().multiplyScalar(t).addScaledVector(up,r*cos(a)).addScaledVector(right,r*sin(a))
  }
  joint('Cigarette','Hand-1',...start)
  bind('Cigarette')
  const filter=pigment('detail','#b4662d','#763720')
  function roll(m,rows){
    mesh(m,28,rows.length-1,(u,v,i,j)=>tube(rows[j][0],tau*u,rows[j][1]))
  }
  roll(filter,[[-.014,0],[-.013,6.4],[0,7.18],[.11,9.16],[.337,8.61],[.378,8.36]])
  roll(cotton,[[.37,8.81],[.48,8.12],[.86,7.44],[.949,7.24]])
  const end=[[.941,7.4],[.954,7.07],[.97,7.64],[.987,7.32],[.996,7.43],[1,5.64],[.999,3],[.998,0]]
  function cinder(j,a,raised=0){
    const k=Math.min(end.length-2,Math.floor(j))
    const t=mix(end[k][0],end[k+1][0],j-k),r=mix(end[k][1],end[k+1][1],j-k)
    const rag=sin(a*5+j*.62)+.49*sin(a*8-j*.74)
    return tube(t+.0027*rag*r/7,a,r*(1+.074*rag)+raised)
  }
  mesh(ash,28,end.length-1,(u,v,i,j)=>cinder(j,tau*u))
  line(radial(28,a=>tube(.372,a,8.78)),1.01,sepia,1)
  line(radial(28,a=>tube(.945+.003*sin(4*a),a,7.47)),.84,pen,1)
  // Ragged carbon flakes turn with the tip. Group the dark broken
  // marks along the charred paper and leave most of the hot core clear.
  const tooth=(i,j)=>.5+.5*sin(i*17.28+j*8.47+sin(i*.37+j*2.73))
  for(let i=0;i<25;i++){
    const a=tau*tooth(i,2),row=.62+2.95*tooth(i,3)
    const r=.5+tooth(i,7)**2*1.08
    mesh(i%4?black:sepia,7,2,(u,v)=>{
      const angle=tau*u,rough=.67+.3*sin(3*angle+i)+.17*cos(2*angle-i*.6)
      const z=r*v*rough
      return cinder(row+.35*z*(sin(angle)+.5*cos(angle)),a+z*cos(angle)/6,.43-v*.28)
    })
  }
  for(const [a,d,r] of [[.21,4.1,1.27],[.82,5.65,.81],[2.81,5.2,.76],[4.43,4.8,1.1],[5.54,1.5,.6]]){
    line([tube(1.001,a-.14,d-.5),tube(1.001,a,d),tube(1.001,a+.47,d+.77)],r,black,2)
  }
}

export function hand(w,s){
  palm(w,s)
  for(let k=0;k<5;k++)finger(w,s,k)
  if(s<0)cigarette(w)
}
