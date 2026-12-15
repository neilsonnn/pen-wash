import * as T from 'three'
import { ink,paint,paintLayers } from './paint.js'
import { profile } from './humanoid.js'
import { viewDrawing } from './view-lines.js'
import { drawEyes } from './portrait-eyes.js'
import { V,Q,sin,cos,PI,exp,abs,both,sat,mix,bell,pen,sepia,black,ear,hair,faceWhite } from './boss-tools.js'

// Sections from the tip of the chin through the temples. Combined cheek,
// orbital and bridge relief keeps the big hooked nose continuous in profile.
// [height, half width, forehead, ear plane, back, nose length, bridge width]
const skull=[
  [-229,.05,151,151,151,0,23],[-226,19,164,140,119,0,23],[-219,35,173,121,90,0,23],
  [-213,43,180,103,69,0,23],[-207,58,181,81,37,0,23],
  [-197,84,181,62,10,0,23],[-190,100,179,46,-2,0,23],[-180,109,174,30,-13,0,23],
  [-170,113,169,23,-33,0,23],[-161,115,163,21,-43,0,23],
  [-157,116,165,20,-48,0,23],[-151,117,174,17,-56,0,23],[-146,119,178,16,-62,0,23],
  [-139,122,169,16,-75,0,23],[-134,123,157,14,-77,0,23],[-129,124,162,13,-82,0,23],
  [-121,124,159,12,-87,0,23],[-114,123,154,11,-91,0,23],[-111,125,154,9,-98,1,9],
  [-107,125,154,9,-101,4,9],[-105,126,154,9,-102,8,10],[-103,126,153,8,-106,13,11],
  [-99,127,153,8,-109,30,13],[-96,128,153,7,-111,44,15],[-93,130,152,6,-115,53.6,18],[-89,132,152,4,-118,56.7,20],[-82,134,150,3,-121,60,22],
  [-74,138,148,1,-133,60,24],[-67,139,148,0,-139,59,25],[-58,139,147,-1,-144,59,26],
  [-49,138,146,-1,-151,56,24],
  [-41,133,145,-2,-155,54,23],[-30,135,143,-2,-159,52,21],[-18,138,144,-2,-161,45,20],
  [-9,139,144,-1,-163,39,20],[0,139,145,0,-164,35,20],[15,138,144,0,-165,28,19],
  [27,138,143,1,-166,22,18],[39,139,146,2,-165,14,20],[56,143,151,2,-163,6,22],
  [73,147,150,3,-158,0,23],[99,141,144,2,-145,0,23],[138,126,119,0,-121,0,23],
  [165,121,101,0,-100,0,23],[183,79,69,0,-62,0,23],[200,.02,0,0,0,0,23]
]
const curves=profile(skull)
// Sample the broader cheek on its own intervals. The closely spaced
// nose stations should not produce transverse creases below the socket.
const cheekCurve=profile([[-190,100,46],[-180,109,30],[-170,113,23],
  [-151,117.7,17],[-129,123,13],[-111,125,9],[-94,129,6],[-67,138.5,0],
  [-40,136.6,-2],[-18,138,-2],[-9,139,-1],[15,138,0]])
function rowAt(y){
  const values=curves(y)
  if(y>-180 && y<-9){
    const [width,side]=cheekCurve(y)
    values[0]=width
    values[2]=side
  }
  return [y,...values]
}
// The zygomatic arch is widest just under the far socket. The two
// cheeks meet the jowl at slightly different heights.
const cheekWidth=profile([[-179,0],[-138,7.9],[-114,8.4],[-68,6],[-43,10],[-29,13.7],[-18,11],[-1,1.4],[7,0]])
function cheekX(x,y,z) {
  const t=T.MathUtils.smoothstep(abs(x),50,106)*T.MathUtils.smoothstep(z,14,87)
  return x+Math.sign(x)*t*cheekWidth(y)[0]*(x>0?.82:1.02)
}
// Break the bridge toward the far corner of the eye. At the other end
// the underside turns back up before meeting the philtrum.
function reliefY(x,y,z) {
  // The whole cross section curls upward below the tip. A change of
  // height at constant depth avoids a flat ledge on either side of it.
  const {smoothstep}=T.MathUtils
  // Cut in below the chin, then roll the underside into the masseter.
  // The lower edge has two high spots between the central point and the
  // corners of the mandible. The same relief carries all crease paths.
  if(y<-137){
    const chin=16*smoothstep(-y,137,225)
    const hollow=9*bell(z-102,26)*smoothstep(-y,176,224)
    const jowl=10*bell(abs(x)-89,28)*bell(z-42,42)*smoothstep(-y,145,194)
    return y+chin+hollow-jowl
  }
  const base=smoothstep(-y,57,100)*smoothstep(y,-119,-102)
  const ledge=smoothstep(z,160,174)*(1-smoothstep(z,171,205))
  return y+20.9*ledge*base*(1-smoothstep(abs(x),19,32))
}
// The profile contains the lip roll. Let that relief fall away at the
// mouth corners so it cannot continue as rings across the masseters.
const jawEnvelope=profile([[-213,180],[-202,181],[-180,174],[-158,166],
  [-133,161],[-111,154],[-89,152],[-74,148]])
function faceZ(row,x){
  const [y,w,front,side,,nose,bridge]=row
  const X=abs(x), t=X/w
  const crook=bell(y-16.6,12.8)
  const dorsal=abs(x+10.4*crook)
  const sockets=bell(X-63,36)*bell(y-27,20)
  const maxilla=bell(X-94,32)*bell(y+22,25)
  const ala=bell(X-31,14)*bell(y+37,18)
  const tip=bell(x,20)*bell(y+77,20)
  const ridge=bell(x,11)*bell(y+34,45)
  const philtrum=bell(x,8)*bell(y+115,12)
  const mouth=bell(x,59)*bell(y+132,26)
  const lip=bell(x,21)*(11.8*bell(y+121,5)+16.84*bell(y+112,9.73))
  const seal=bell(x+8,19)*(4*bell(y+138,5)+2*bell(y+125,4)+3*bell(y+133,4))
  const pouch=bell(X-61,35)*bell(y-7,9)
  const sulcus=bell(X-41+.548*(y+56),6.5)*bell(y+101,51)
  const cheek=T.MathUtils.smoothstep(X,6,67)
  const plane=y>-213 && y<-74?mix(front,jawEnvelope(y)[0],cheek):front
  const base=side+(plane-side)*Math.pow(sat(1-t**2.52),.51)
  const jaw=bell(y+193,29)
  const lower=bell(y+150,26)
  const pinch=sat(t)**2
  const chinPlane=jaw*(27*pinch+9*bell(X-53,17))+lower*4*pinch
  return base+(1-t**8)*(-chinPlane+(nose+crook*2.72-1.12*tip+4.65*bell(y+93,11))*exp(-((dorsal/bridge)**3.22))+ala*23-9.3*sockets+
    (x<0?39.4:29.1)*maxilla+4.9*mouth+lip+seal+1.3*ridge+4.1*pouch+1.7*tip-3*philtrum-2.12*sulcus)
}
export function scalpSurface(a,y,d=0) {
  const row=rowAt(y),x=sin(a)*row[1],t=cos(a)
  const z=t>=0?faceZ(row,x):row[3]+(row[3]-row[4])*t
  return [cheekX(x,y,z)+sin(a)*d,reliefY(x,y,z),z+d*t]
}

// Anchor the brush pickup so the palette can change without moving the grain.
export const complexion=paint('#fddbc0',{region:'skin',shadow:'#f9bc9d',spec:.085,seed:211.831745})
export const sleepingComplexion=paint('#ffdfbc',{region:'skin',shadow:'#efb79d',spec:.085})
export function face(w,m={}){
  const {bind,mesh,line}=w
  const nose=m.nose??1, jaw=m.jaw??1, width=m.bridge??1
  const expand=y=>1+(jaw-1)*T.MathUtils.smoothstep(-y,38,176)
  const warp=(x,y,z)=>{
    const onNose=bell(x,36)*bell(y+59,73)*T.MathUtils.smoothstep(z,111,156)
    return [x*expand(y)+x*(width-1)*onNose,y,z+(nose-1)*56*onNose]
  }
  const fp=(x,y,d=0)=>{
    const z=faceZ(rowAt(y),x)
    return warp(cheekX(x,y,z),reliefY(x,y,z),z+d)
  }
  const map=(a,y,d=0)=>warp(...scalpSurface(a,y,d))
  const depth=(x,y)=>fp(x,y)[2]
  // The skin, crease ink and prop all use this point on the fitted face.
  const crease=[-8,-130]
  const contact=fp(...crease)
  w.joints.Head.userData.lipContact=contact
  // The two emitters sit at the inside return of the drawn alar folds.
  // Sample the fitted surface so the breath follows bridge and jaw edits.
  w.joints.Head.userData.nostrils=both.map(s=>map(s*.286,-47,1.2))
  w.joint('Lips','Head',...contact)
  const mouthWeight=(x,y,z)=>{
    if(z<124||y> -104||y< -170)return
    const u=(x-contact[0])/60,v=(y-contact[1])/(y>contact[1]?26:35)
    return ['Lips',1-T.MathUtils.smoothstep(Math.hypot(u,v),.35,1)]
  }
  bind('Head',mouthWeight)
  const rows=skull.slice(0,-1).flatMap(([y],i)=>{
    const end=skull[i+1][0],n=Math.ceil((end-y)/(y<-154?2.3:y>70?8:y<-74&&y>-115?1.15:2.16))
    return Array.from({length:n},(_,k)=>mix(y,end,k/n))
  }).concat(200)
  const shell=mesh(complexion,300,rows.length-1,(u,v,i,j)=>{
    const a=u<=.8?PI*(u/.8-.5):PI*(.5+(u-.8)/.2)
    return map(a,rows[j])
  })
  const origin=w.joints.Head.getWorldPosition(V())
  function field(x,y,z){
    const side=abs(x),a=Math.atan2(x,z), h=sat((z+17)/48)
    const orbit=bell(side-57,56)*bell(y-17,54)
    const ala=bell(x+21,32)*bell(y+36,57)
    const hollow=bell(side-91,31)*bell(y+16,28)
    // Edge of the brim and its continuation along the planes of the
    // hooked nose. Distance units expand near the eye and taper at the tip.
    const edge=-10+3*sin(5*a)+4.6*sin(11*a+.2)+50*sat(abs(a)-.57)
    const fleck=1.24*sin(15*a+.079*y)+1.2*cos(.094*x)
    const shade=(y-edge+fleck)/7.1
    const bridge=Math.min((y+100)/5,(z-165)/6,(-x-16)/23)
    const far=Math.min((y+69-25*bell(x+134,29))/3.7,(-x-37)/6,(x+156)/11)
    const mask=Math.max(shade,bridge,far)
    const heat=Math.max(.86*orbit+.46*ala+.78*hollow,1.28*bell(x,34)*bell(y+75,49))
    const red=sat(.98+.14*sin(.049*x-.04*y))
    // Pull a little burnt sienna from the inner socket down the hook,
    // stop at the alar crease and wick water off the jaw and chin.
    const socket=bell(x-9,25)*bell(y-28,24)
    const hook=bell(x-13,22)*bell(y+53,48)
    const cheek=bell(x+79,32)*bell(y+19,24)*T.MathUtils.smoothstep(y,-47,-42)
    const chin=bell(x-26,54)*bell(y+194,28)
    const jawLight=bell(x-122,26)*bell(y+104,74)
    const brow=bell(x-75,30)*bell(y-51,20)
    const lid=bell(x-66,22)*bell(y-1,12)
    const load=.36*socket+.069*hook+.257*cheek-.119*chin-.06*jawLight-.094*brow-.158*lid
    return [sat(heat*red)*h,(.152+.84*T.MathUtils.smoothstep(side,43,124))*h,mask,load*h]
  }
  paintLayers(shell,(x,y,z)=>field(x-origin.x,y-origin.y,z-origin.z))
  // Follow the actual facial relief even between short drawing knots.
  function draw(path,r=1,col=pen,d=2.24,mapper=fp){
    const c=new T.CatmullRomCurve3(path.map(([x,y])=>V(x,y,0)))
    const steps=4*(path.length-1)
    const sampled=Array.from({length:steps+1},(_,i)=>{
      const p=c.getPoint(i/steps)
      return mapper(p.x,p.y,d)
    })
    line(sampled,r,col,1)
  }
  // The eyelid is a curved ruled surface, with a distinct medial and
  // lateral canthus. Its upper edge sits behind an overhanging brow.
  const eyeSize=m.eyes??1
  // Flat inner corner, lifted lid with a broken crest, and a much
  // tighter outer corner. The far eye squints more than the near eye.
  const lids=[
    profile([[0,20.7,28.7],[.107,18,28.26],[.285,14.11,26.57],[.47,12.6,25.81],
      [.592,12.91,25.2],[.76,16.23,24.84],[.914,21.8,24.74],[1,24.16,24.16]]),
    profile([[0,26.1,34.65],[.094,25.37,34.6],[.247,24.8,34.41],[.47,24.19,33.94],
      [.65,23.97,33.47],[.791,24.91,32.8],[.93,27.02,31.78],[1,29.2,29.2]])
  ]
  drawEyes({head:w.joints.Head,skin:complexion,field,white:faceWhite,pen:black,eyes:ink('#3d2b2b'),
    span:s=>s>0?[42.73,93.79]:[37.65,101.8],forward:s=>s>0?58.94:62.18,travel:9.52,
    pupil:s=>s>0?[5.53,5.14]:[7.07,4.92],depth:(x,y)=>depth(x,y)+1.83,
    limits:(side,u)=>{
      const [lo,hi]=lids[side>0?1:0](u)
      return [hi-(hi-lo)*eyeSize,hi]
    }})
  for(const s of both){
    const pts=p=>p.map(([x,y])=>[x*s,y])
    const l=(path,r=1,col=pen,d=3.4)=>draw(pts(path),r,col,d)
    const cheek=(path,r=1,col=pen)=>draw(pts(path),r,col,2.34,map)
    // Carve one substantial arch, then split its ends into individual hairs.
    bind('Brow'+s)
    const thick=m.brow??1
    const arch=s===1?7.25:1.7
    const brow=profile([[0,10,59,0],[.11,16,56,5.5],[.23,32,54,11.16],[.46,58,62.4+arch,13.79],
      [.68,87,73+arch,14.59],[.858,106,72,10.88],[1,117,50,.04]])
    const tuft=(t,v,d=0)=>{
      const [x,y,r]=brow(t)
      const h=y+(r*thick+.73*sin(t*46+v))*(sin(v))
      return fp(x*s,h,10.4+r*.75*cos(v)+d)
    }
    mesh(hair,16,51,(u,t)=>tuft(t,2*PI*u))
    for(const edge of [-1,1]){
      line(Array.from({length:26},(_,i)=>tuft(i/25,edge*1.43,1.1)),1.27,black)
    }
    for(let i=0;i<7;i++){
      const a=i*.034
      l([[9+i*2.6,65-i*.93],[13+i*2.8,55-1.22*i],[24+i*2.4,48-i*.48],
        [36+i*3.76,49+i*.92]],[.03,1.14,1.72,.98,.06],i%2?hair:black,13+a)
    }
    for(let k=0;k<5;k++){
      l([[103+k,65-1.3*k],[111+k,57-1.84*k],[115+k,47-1.6*k],[112+k,40-.61*k]],
        [.045,1.49,1.25,.12],k%2?hair:black,10)
    }
    for(let k=0;k<5;k++)line(Array.from({length:10},(_,i)=>tuft(.59+.041*i,1.12-.38*k-.018*i,2)),.94,k%2?ink('#4c3a33'):black)
    bind('Head')
    l(s>0?[[39,36],[47,47],[62,52.4],[82,51],[91.5,46.9],[98,32]]:
      [[34,34],[48,41],[67,39],[88,35],[99,29],[105,22]],1.14,pen,3.15)
    // Fine rays start just beyond the canthus, with unequal pressure
    // and a strip of skin between the upper and lower branches.
    l([[100,33],[108,34],[119.8,38.7],[125,40.9],[128.1,39.7]],[.08,1.03,.79,.87,.59,.03])
    l([[100.4,27.8],[113.4,28.9],[120.1,27.7],[127,25.7]],[.08,1.04,.86,.76,.49,.04])
    l([[103.8,24.5],[112.9,22.1],[118.6,20.3],[121.6,16.1]],1.03)
    if(s>0){
      l([[77,61],[84,60],[89,58],[95,50],[98,43]],.91)
      l([[47,21.1],[76,6],[96,-2],[102,-2.4],[105,5],[111,14],[111,20],[103,24]],.981)
      l([[46,19],[56,9],[67,-2],[79,-10],[87,-14]],.857)
      l([[38,44],[36,35],[32,30],[34,25],[40,21]],1.1)
      l([[28,24],[36,19],[45,18]],.929)
    }else{
      l([[38,26],[37,31],[44,35],[47,34]],.922)
      l([[38,18],[53,5],[79,-14],[104,-27]],1.06)
      l([[78,3],[89,-1],[99,5],[109,5]],.938)
    }
    l([[13,41],[17,37],[16,32],[13,27]],1.01)
    l([[5,39],[9,29],[8,22]],.78)
    // Use separate pressure envelopes for the three-quarter turn and
    // the profile. Both drawings lie on the same continuous cheek surface.
    const main=viewDrawing(w.joints.Head,pen,'Jowl '+s,{side:s,from:-40,to:62,fade:11,defaultOn:true})
    const turn=viewDrawing(w.joints.Head,pen,'Profile '+s,{side:s,from:54,to:127,fade:12})
    const far=viewDrawing(w.joints.Head,pen,'Far cheek '+s,{side:s,from:-63,to:-13,fade:14})
    const nearLine=(points,width)=>main.path((a,y,d)=>map(s*a,y,d),points,width)
    const sideLine=(points,width)=>turn.path((a,y,d)=>map(s*a,y,d),points,width)
    const farLine=(points,width)=>far.path((a,y,d)=>map(s*a,y,d),points,width)
    // The nostril joins the underside of the hook. Keep the nib on the
    // near plane rather than running through the overhang.
    if(s>0){
      l([[11,19],[12,14],[12,9],[10,4]],.84,sepia,1.46)
      l([[9,3],[10,-1],[8,-5],[7,-9]],.93,pen,1.47)
    }else{
      l([[22,43],[22,34],[21,30],[24,26]],.97)
      l([[19,24],[22,19],[21,14],[19,11]],.88,pen,.92)
    }
    nearLine([[.055,-94],[.087,-94],[.113,-93],[.131,-90],[.147,-87],[.157,-82],[.162,-78],[.171,-71],[.197,-63],[.252,-51],[.286,-47],
      [.311,-46],[.327,-48],[.365,-43],[.384,-32],[.358,-23],[.251,-9],[.203,-8],[.16,-22]],
      [.96,.9,.8,.84,.82,.95,1.12,1.08,1.08])
    nearLine([[.234,-54],[.266,-48],[.294,-45],[.317,-46],[.324,-49]],[.02,1.9,1.67,1.36,.03])
    // Two uninterrupted pressure strokes wrap the mouth and jowl.
    // Parameterize in angle rather than x to continue around the jaw.
    nearLine([[.224,-9],[.275,-12],[.366,-21],[.464,-29],[.538,-35],[.6,-48],
        [.682,-76],[.792,-96],[.972,-120],[1.076,-138],[1.091,-144],
        [1.055,-157],[1.009,-167],[.985,-171],[.932,-174],[.714,-177]],
      [1.28,1.03,.93,.8,1.04,.98,.83,.94,.84,1.1,.93,1.36,1.46])
    nearLine([[.735,-16],[.756,-19],[.867,-26],[.979,-34],[1.039,-44],[.992,-61],
        [1.014,-75],[1.092,-99],[1.218,-139],[1.311,-163],[1.327,-176],
        [1.274,-185],[1.202,-189],[1.138,-190],[.963,-197],[.894,-202],[.8,-207]],
      [1.19,1.13,.85,.9,.83,1.04,.93,.98,.79,1,.86,1.2,.98,1.2])
    nearLine([[.796,-26],[.909,-35],[.988,-44],[.972,-56],[.965,-63],[.989,-72]],.97)
    cheek([[1.318,5],[1.248,-10],[1.096,-29],[1.059,-36]],1.14)
    cheek([[1.34,2],[1.276,-11],[1.158,-29],[1.107,-36]],1.02)
    nearLine([[1.401,-51],[1.436,-77],[1.518,-107],[1.534,-134],[1.482,-141],[1.369,-154],[1.31,-169]],1.08)
    nearLine([[1.607,-124],[1.523,-145],[1.336,-161]],.98)
    nearLine([[1.385,-128],[1.361,-143],[1.306,-153]],.82)
    sideLine([[.208,-32],[.245,-35],[.277,-40],[.304,-43],[.31,-51],[.36,-59],[.43,-65],[.6,-91],[.76,-124],[.824,-139]],
      [1.03,1.28,1.02,.89,.84,.9])
    sideLine([[.198,-39],[.254,-38],[.289,-44],[.324,-56]],1.37)
    sideLine([[.327,-55],[.287,-59],[.254,-63],[.216,-70],[.183,-80],[.149,-87],[.109,-91]],.924)
    sideLine([[.411,-10],[.608,-27],[.672,-49],[.79,-65],[.944,-78],[.997,-96]],.947)
    sideLine([[1.56,-82],[1.598,-99],[1.644,-115],[1.647,-127],[1.626,-143],[1.568,-157],[1.52,-168],[1.53,-186]],1.14)
    sideLine([[1.704,-109],[1.707,-124],[1.649,-136]],1.15)
    sideLine([[1.617,-143],[1.411,-153],[1.236,-158],[1.028,-166]],1.03)
    sideLine([[1.519,-155],[1.373,-163],[1.242,-168],[1.114,-175]],.98)
    sideLine([[1.51,-166],[1.53,-176],[1.552,-188]],.83)
    sideLine([[.493,-138],[.618,-143],[.697,-148],[.78,-154],[.817,-164]],1.24)
    sideLine([[.859,-210],[.951,-205],[1.041,-199]],.91)
    sideLine([[1.18,-5],[1.10,-23],[1.044,-35],[.94,-58]],.967)
    farLine([[.622,1],[.708,-5],[.767,-10],[.804,-8],[.86,-7]],1.12)
    farLine([[.561,-11],[.559,-21],[.568,-42],[.613,-60]],1.07)
    farLine([[.693,-10],[.718,-16],[.793,-19],[.815,-23]],1.01)
    main.finish()
    turn.finish()
    far.finish()
    l([[17,-107],[17,-112],[19,-118],[21,-122]],1.04)
    l([[8,53],[14,46],[22,42]],.94)
    l([[12,49],[8,45],[5,42]],.92)
    l([[72,-146],[82,-152],[85,-157]],[.04,2.17,1.98,.18])
    l([[4,-153],[27,-153],[49,-159]],1.04)
    l([[13,-157],[30,-158],[42,-164]],.8,sepia)
    l([[26,-193],[32,-200],[32,-214]],.87)
    l([[32,-198],[36,-202],[37,-207]],.84)
    // An ear with a rolled cartilaginous rim and detached lobe.
    const earQ=Q(s*1.135,-.14,-s*.093)
    const earP=(x,y,d)=>V(x*s*1.34,y*1.346,d).applyQuaternion(earQ).add(V(s*136,-23,-53)).toArray()
    const path=[[-25,34],[-20,49],[-4,58],[15,55],[30,40],[34,17],[27,1],[14,-20],[10,-31],[16,-49],[9,-58],[-9,-60],[-15,-55],[-20,-27],[-30,-8],[-28,15],[-25,34]]
    const loop=new T.CatmullRomCurve3(path.slice(0,-1).map(([x,y])=>V(x,y,0)),true)
    const shell=mesh(ear,64,32,(u,v)=>{
      const e=loop.getPoint(u%1),r=sin(v*PI)
      const x=e.x*r,y=e.y*r
      const helix=6.4*bell(r-.82,.12)-8*bell(x+6,12)*bell(y-5,19)
      return earP(x,y,22*cos(v*PI)+(v<.5?helix:0))
    })
    const cart=w.relief(shell,V(0,0,1).applyQuaternion(earQ))
    const eline=(p,r=1.17)=>cart(p.map(([x,y,z])=>earP(x*.94,y*.94,z)),r)
    eline([[-26,21,4],[-16,47,6],[6,54,3],[30,38,6],[35,9,4],[13,-30,4]],1.13)
    eline([[-15,31,15],[1,40,14],[14,30,16],[21,21,15]],1.25)
    eline([[-22,-13,12],[-15,6,18],[-22,17,12],[-12,28,17],[-4,21,20],[18,24,14]],1.1)
    eline([[-4,21,20],[4,15,21],[9,6,21],[-4,-15,21],[-11,-23,18]],1.03)
    eline([[-9,24,20],[1,35,15],[7,31,15],[9,25,15]],.93)
    eline([[11,-31,4],[14,-44,7],[15,-49,6],[10,-54,7],[0,-59,5]],1.14)
    eline([[-20,4,8],[-13,1,8],[-9,-7,12],[-13,-14,10]],.93)
    eline([[22,10,17],[18,-9,18],[2,-30,17],[-3,-42,12]],1.04)
    eline([[-20,-13,6],[-18,-38,4],[-13,-58,6],[6,-60,6]],1.13)
  }
  draw([[-12,-83],[-5,-87],[1,-91],[5,-93],[8,-94]],1.14,pen,1.6)
  bind('Head',mouthWeight)
  draw([[-11,-118],[-9,-121],[1,-122],[9,-121],[11,-118]],.97)
  draw([[-85,-161],[-83,-154],[-74,-147],[-57,-137],[-28,-128],[-17,-128],crease,
    [3,-128],[15,-125],[28,-127],[57,-137],[74,-147],[83,-154],[85,-161]],
    [.06,.84,.91,.79,1.1,1.62,1.45,1.12,.96,.81,1.02,.17])
  draw([[-39,-164],[-13,-156],[11,-160],[24,-161]],1.33)
  draw([[-32,-220],[-16,-225],[6,-226]],1.01)
}
