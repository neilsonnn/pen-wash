import {MathUtils} from 'three'
import {profile} from './humanoid.js'
import {ink,paintLayers,layerColors,glazeColor} from './paint.js'
import {Q,PI,sin,cos,abs,sqrt,mix,bell,both,pigment,band} from './boss-tools.js'

const cotton=pigment('cloth','#f1f2f9','#c9cfe3',.06,'#fbfcff',{seamInk:.18})
const wool=pigment('cloth','#bcc9e1','#9faed0',.08,'#dae4f9')
const silkSegments=36
const silk=pigment('detail','#e34b35','#a92327',.12)
const enamel=pigment('detail','#201f2a','#131122',.34,'#efead5')
const pen=ink('#242234')
const seam=ink('#393449')
// Keep filled shadows in their own batch so pen lifts only break the seams.
const foldInk=ink('#202032').clone()
foldInk.name='Cloth shadows'

// Half width, depth and centre of the jacket at the hem, waist,
// sleeve head and neck. Cut both lapels from the same chest surface.
const coat=profile([
  [-522,571,312,22],[-515,607,339,23],[-464,629,365,21],
  [-288,624,373,18],[-252,615,370,15],[-203,621,360,15],
  [-83,588,320,16],[-33,560,297,16],[-15,543,283,17],
  [37,406,253,23],[117,236,193,39],[164,172,146,58],[175,141,114,64],
])
function front(x,y,lift=0){
  const [width,depth,z]=coat(y)
  return [x,y,z+depth*sqrt(Math.max(0,1-(abs(x)/width)**2.65))+lift]
}

export function jacket(w){
  const {mesh,bind,line,bead}=w
  bind('Chest')
  const shadow=(path,widths,steps=3)=>w.sweep(foldInk,path,widths,6,steps)
  // Turn the shoulder in to an open neck ring. The chest recedes
  // under the shirt so its front edge never runs through the collar.
  function torso(u,y){
    const a=(u-.5)*PI*2
    const [width,depth,z]=coat(y),x=width*sin(a)
    const p=cos(a)>0?front(x,y):[x,y,z+depth*cos(a)]
    p[2]-=130*Math.max(0,cos(a))*MathUtils.smoothstep(y,35,132)
    const crease=y+163-.069*p[2]
    const fold=bell(crease,15)-.74*bell(crease-31,25)
    p[0]-=(x<0?16:3)*sin(a)*fold*MathUtils.smoothstep(abs(x),346,536)
    // The sleeve heads rise just above the turned-back jacket collar.
    p[1]+=11*bell(a-1.47,.205)*MathUtils.smoothstep(y,55,132)
    p[1]+=8*bell(a+1.25,.16)*MathUtils.smoothstep(y,56,132)
    return p
  }
  mesh(wool,116,96,(u,v)=>torso(u,mix(-522,132,v)))
  const between=(a,b,t)=>a.map((value,i)=>mix(value,b[i],t))
  mesh(wool,116,3,(u,v)=>between([0,-522,22],torso(u,-522),v))
  mesh(wool,116,5,(u,v)=>{
    const a=(u-.5)*2*PI
    return between(torso(u,132),[123*sin(a),127,65+83*cos(a)],v)
  })

  // Cross sections from one collar point around the nape to the other.
  // Each shares a roll line between the pressed cotton and the wool.
  // The third point runs down the outside of the upper lapel to the notch.
  const sections=[
    [front(-94,-65,18),front(-114,-65,18),front(-332,-65,15)],
    [front(-91,-8,22),front(-94,-8,22),front(-306,-8,15)],
    [front(-47,41,25),front(-99,41,20),front(-270,41,15)],
    [[-88,85,234],[-117,79,246],[-255,76,221]],
    [[-118,130,155],[-146,126,178],[-216,113,144]],
    [[-133,157,68],[-162,153,83],[-223,130,49]],
    [[-91,172,-7],[-106,166,-35],[-161,126,-91]],
    [[10,185,-18],[7,174,-46],[0,124,-155]],
    [[110,187,13],[115,174,-11],[151,135,-91]],
    [[155,183,81],[168,173,74],[218,137,45]],
    [[161,155,119],[184,144,131],[236,120,126]],
    [[142,117,162],[194,108,181],[262,99,173]],
    [[119,83,216],[198,65,245],[293,68,220]],
    [front(45,32,25),front(197,15,19),front(306,15,15)],
    [front(76,-4,25),front(226,-21,18),front(320,-21,15)],
    [front(148,-74,19),front(250,-71,18),front(332,-65,15)]
  ]
  const rails=[0,1,2].map(i=>profile(sections.map((row,j)=>[j,...row[i]])))
  // The final shirt points are creased straight across the grain.
  function rail(i,t){
    if(t<1||t>13){
      const j=Math.min(14,Math.floor(t))
      return between(sections[j][i],sections[j+1][i],t-j)
    }
    const p=rails[i](t)
    if(i===2){
      // The sleeve head just clears the outside edge of the lapel.
      p[1]+=6*bell(t-9.56,.24)
      p[1]-=4*bell(t-9,.24)
    }
    return p
  }
  const section=(column,t,lift=0)=>{
    const p=rail(column,t),a=PI*MathUtils.smoothstep(t,2,7)+PI*MathUtils.smoothstep(t,7,13)
    return [p[0]-lift*sin(a),p[1]+lift*.38,p[2]+lift*cos(a)]
  }
  function strip(column,u,t,d=0){
    const taper=column===0?Math.min(1,t-1,15-t):1
    const lift=d+3*taper*sin(PI*u)
    const p=between(section(column,t,lift),section(column+1,t,lift),u)
    if(column===1){
      // Round the wide upper lapel over the chest without sinking its centre.
      const y=p[1],wrap=MathUtils.smoothstep(Math.abs(t-7),3,5)
      p[2]=mix(p[2],Math.max(p[2],front(p[0],y,13+lift)[2]),wrap*sin(PI*u))
    }else if(t>13){
      const tip=front(150,-75,19)
      const point=between(section(0,t,lift),between(section(1,13,lift),[tip[0],tip[1],tip[2]+lift],(t-13)/2),u)
      point[2]+=(t-13)*.8
      return point
    }
    return p
  }
  function edge(column,start,end,r,colour=pen){
    const n=Math.ceil((end-start)*8)
    line(Array.from({length:n+1},(_,i)=>section(column,mix(start,end,i/n),1.6)),r,colour,1)
  }
  for(const [column,m] of [[0,cotton],[1,wool]]){
    const length=column===0?14:15,from=15-length
    mesh(m,18,length*8,(u,v)=>strip(column,u,from+v*length))
    for(const t of [from,15])mesh(m,18,2,(u,v)=>strip(column,u,t,-6*v))
    // Fold the cotton into the neck and tuck the outer jacket edge
    // back under the shoulder. Both share the roll at the centre.
    mesh(m,4,length*8,(u,v)=>{
      const t=from+v*length
      const p=strip(column,column,t)
      const amount=MathUtils.smoothstep(t,1,3)*(1-MathUtils.smoothstep(t,11,13))
      const scale=u*amount*(column?.13:.18)
      return [p[0]*(1-scale),p[1]-u*amount*(column?34:12),mix(p[2]-u*(column?17:7)*(1-amount),80,scale)]
    })
  }
  // The rest of the roll is a shared seam. Only the short, exposed
  // return below the far point needs a wall of its own.
  mesh(wool,2,8,(u,t)=>strip(1,0,t,-6*u))
  edge(0,1,2,1.51)
  edge(0,2,13,1.36)
  edge(0,13,15,1.28)
  edge(1,0,13,1.65,seam)
  edge(1,13,15,1.52,pen)
  line(Array.from({length:17},(_,i)=>strip(0,1,13+i/8,1.71)),1.28,seam,1)
  line(Array.from({length:19},(_,i)=>strip(1,i/18,15,1.5)),1.32,pen,1)
  edge(2,0,15,1.3)
  // The shirt front is cut to the same V as the lower lapels.
  const shirt=profile([[-426,-61,-61],[-375,-108,-31],[-289,-172,26],
    [-122,-144,117],[-75,-112,150],[-8,-93,183],[15,-96,197],[41,-99,178],[85,-120,123]])
  mesh(cotton,42,76,(u,v)=>{
    const y=mix(-426,85,v),[l,r]=shirt(y)
    return front(mix(l-5,r+5,u),y,5-26*MathUtils.smoothstep(y,41,85))
  })
  // The far collar point presses into the dark roll.
  shadow([strip(0,0,1.4,2),strip(0,0,1.06,2),front(-99,-17,20),front(-106,-40,21),front(-110,-69,21)],
    [.1,2,4.5,4,.2])
  // Turn in at the gorge, then spring out to the lower lapel point.
  for(const s of both){
    const inner=y=>shirt(y)[s>0?1:0]
    const rows=s>0?[[15,197],[-21,226],[-71,250]]:[[-65,332],[-71,250]]
    rows.push([-122,323],[-289,164],[-375,93],[-426,70],[-478,12])
    const end=rows.length-1
    const lapel=(u,t,d=0)=>{
      const j=Math.min(rows.length-2,Math.floor(t))
      const [y,x]=between(rows[j],rows[j+1],t-j)
      // Match the upper panels point for point along the gorge.
      if(s<0&&t<1){
        return between(strip(1,u,0,d),front(mix(inner(-71),-250,u),-71,mix(18,15,u)+3*sin(PI*u)+d),t)
      }
      if(s>0&&t<=2){
        const edge=section(1,t+13,d)
        const fold=strip(0,1,t+13,d)
        return between(fold,edge,u)
      }
      if(s>0&&t<3){
        return between(between(strip(0,1,15,d),section(1,15,d),u),
          front(mix(inner(-122),323,u),-122,mix(18,15,u)+3*sin(PI*u)+d),t-2)
      }
      const left=y< -426?mix(-61,0,(-y-426)/52):inner(y)
      return front(mix(left,x*s,u),y,mix(18,15,u)+3*sin(PI*u)+d)
    }
    mesh(wool,18,8*end,(u,v)=>lapel(u,v*end))
    const start=s>0?2:0
    for(const u of [0,1]){
      mesh(wool,3,8*(end-start),(v,t)=>lapel(u,mix(start,end,t),-v*21))
      for(const [a,b] of u===0?[[start,end-1]]:[[end-5,end-4],[end-4,end]]){
        const n=(b-a)*8
        line(Array.from({length:n+1},(_,i)=>lapel(u,a+i/8,1.8)),1.38,seam,1)
      }
    }
    if(s>0){
      shadow(Array.from({length:36},(_,i)=>strip(1,.986,10+3.14*i/35,1.8)),[.12,3.4,5.5,3.2,.15],1)
      line(Array.from({length:32},(_,i)=>{
        const t=i/31,a=1.47-.565*t**.7
        const p=torso(.5+a/(2*PI),132-100*t)
        p[0]+=1.35
        p[2]+=.85
        return p
      }),1.28,pen,1)
    }
  }
  // Two quick creases at the edge of the tucked collar.
  shadow([front(-113,-34,24),front(-116,-60,21),front(-112,-87,15),front(-103,-104,14)],[.1,5.3,2,.1])
  shadow([front(-161,-221,11),front(-136,-226,10),front(-110,-224,10),front(-73,-235,11),front(-46,-238,10)],
    [.1,3,8,5,.3])
  const pocket=(x,y)=>front(x,y,2)
  line([pocket(274,-162),pocket(371,-170),pocket(436,-180),pocket(445,-190)],1.6,seam)
  // A small domed, gilt lapel pin with a flash on the enamel.
  const pin=front(303,-81,22)
  const p=(x,y,z)=>[pin[0]+x,pin[1]+y,pin[2]+z]
  bead(enamel,p(0,0,0),[32,23,14])
  bead(band,p(6,5,14),[8,7,3])
  bead(enamel,p(6,5,16),[6,5,2])
  line([p(-26,4,10),p(-16,12,12),p(-10,14,12)],2.21,ink('#fffcef'))
  line([p(-21,-10,10),p(-9,-14,12),p(4,-15,12),p(15,-12,11)],1.54,ink('#cebdab'))
  line([p(-18,-4,13),p(-7,-8,14),p(6,-7,15),p(21,-5,12)],1.41,ink('#faf7e0'))
  bead(ink('#fff9df'),p(9,8,18),[2.3,2,1])
  // The neckband runs under both collar points and behind the knot.
  const neckband=(x,v,d=0)=>{
    const t=Math.min(1,abs(x)/52)
    const y=mix(7+7*t,20+16*t,v)-.13*x
    const lift=15+5*MathUtils.smoothstep(x,29,50)+2*sin(PI*v)-10*MathUtils.smoothstep(abs(x),54,69)
    return front(x,y,lift+d)
  }
  const red=pigment('detail','#dd482a','#9b272d')
  mesh(red,48,10,(u,v)=>neckband(mix(-72,72,u),v))
  for(const edge of [0,1]){
    mesh(red,48,2,(u,v)=>neckband(mix(-72,72,u),edge,-9*v))
    line(Array.from({length:49},(_,i)=>neckband(-72+3*i,edge,1)),1.35,pen,1)
  }
  function stripe(at){
    mesh(band,36,3,at)
    for(const v of [0,1])line(Array.from({length:37},(_,i)=>at(i/36,v)),1.38,pen,1)
  }
  stripe((u,v)=>neckband(39-4*u+5*v,u,1))
  // Each ring closes all the way around the folded silk. Round the top
  // into the collar, then pinch the base around the emerging blade.
  const knot=profile([
    [-41,0,5,0,22],[-38,15,5,12,21],[-31,21,5,16,22],[-10,32,2,20,24],
    [9,37,-1,22,24],[18,36,-2,21,23],[26,27,-3,16,22],[32,11,-3,9,20],[34,0,-3,0,19]
  ])
  function fold(a,y,d=0){
    const [radius,center,depth,lift]=knot(y)
    const x=(radius+d)*sin(a)
    const tuck=bell(y+39,7)*bell(x,6)
    return front(x+center,y-.26*x+6*tuck,lift+(depth+d)*cos(a)-3*tuck)
  }
  mesh(silk,silkSegments,54,(u,v)=>fold((u-.5)*2*PI,mix(-41,34,v)))
  stripe((u,v)=>{
    const a=mix(-2.4,2.4,u)
    return fold(a,-14-11*sin(a)+13*cos(a)+5*v,1.1)
  })
  for(const s of both){
    line(Array.from({length:49},(_,i)=>fold(s*PI/2,mix(-41,34,i/48),.9)),1.45,pen,1)
  }
  const tail=profile([[-410,0,-60],[-379,39,-49],[-327,40,-22],[-262,35,-14],
    [-179,31,-11],[-97,19,-6],[-53,14,1],[-37,11,4],[-26,0,4]])
  const blade=(u,y,d=0,side=1)=>{
    const [r,x]=tail(y)
    const roll=Math.min(14,r)*sqrt(Math.max(0,1-u*u))
    const lift=10-7*MathUtils.smoothstep(-y,270,359)+4*MathUtils.smoothstep(y,-73,-39)
    const groove=4*bell(y+45,12)*bell(u+.24,.32)
    return front(x+u*r,y,lift+d+side*roll-groove)
  }
  mesh(silk,silkSegments,90,(u,v)=>{
    const y=mix(-410,-26,v),a=(u-.5)*2*PI
    return blade(sin(a),y,0,cos(a)>0?1:-1)
  })
  for(const [y,h] of [[-65,25],[-102,34],[-155,42],[-223,46],[-270,53],[-333,52]]){
    stripe((u,v)=>blade(u*2-1,y-h*u+5*v,2.1))
  }
  for(const s of both)line(Array.from({length:49},(_,i)=>blade(s*.993,mix(-410,-29,i/48),2)),1.49,pen,1)
  line([blade(.02,-35,2),blade(.08,-43,2),blade(.2,-52,2),blade(.23,-62,2)],[.3,2.5,1.8,.1],pen)
  line([blade(-.92,-236,7),blade(-.25,-239,7),blade(.68,-242,7)],[5,6,5],band)
}

export function coatWash(root){
  // The far shoulder catches a thin blade of light. Its inside edge curls
  // around the sleeve, opening at the elbow and narrowing along the fold.
  const sleeve=profile([[-166,316,113],[-144,288,117],[-123,260,117],
    [-103,236,126],[-84,221,132],[-54,204,138],[-36,191,141],[-21,171,160]])
  const foldLine=profile([[110,-126],[155,-126],[191,-120],[216,-122],
    [233,-124],[249,-134],[267,-149],[287,-155],[301,-160],[318,-166]])
  for(const mesh of root.children){
    if(mesh.material===foldInk)mesh.userData.inkFill=true
    if(mesh.material===cotton){
      paintLayers(mesh.geometry,(x,y)=>{
        const collar=bell(x+109+.16*y,43)*bell(y-28,92)
        const pinch=bell(x+79,36)*bell(y+229,9)
        return [collar+.81*pinch,0,1]
      })
      layerColors(mesh,'#adb9d9',.91,'#8a96b9',0)
    }
    if(mesh.material===silk){
      paintLayers(mesh.geometry,(x,y,z,i)=>{
        const t=i%(silkSegments+1)/silkSegments
        const shadow=Math.min(.436-.14*MathUtils.smoothstep(y,-17,8)-t,t-.17)
        return [.99,.45,shadow*18]
      })
      layerColors(mesh,'#3a2b3e',1,'#48476c',.44)
    }
    if(mesh.material!==wool)continue
    // One wash turns round the far shoulder and fades across the back.
    // Keep the open streak near the sleeve fold and the collar's shadow
    // in this pigment layer, away from the contour pass.
    paintLayers(mesh.geometry,(x,y,z)=>{
      const [edge,back]=sleeve(y),[bottom]=foldLine(z)
      const nick=bell(z-275,12)*bell(y+144+.44*(z-275),3.8)
      const fold=Math.min(edge-z,y-bottom,z-back,-21-y,-x-336)-7.7*nick
      const lift=.24*bell(x-594,28)+.19*bell(x-471,44)*bell(y+290,189)
        +(.44+.09*sin(y*.19))*MathUtils.smoothstep(fold,-3,7)
      const field=(-x-62-.2*y)/(36+435*MathUtils.smoothstep(-z,0,250))
      return [1,.05,Math.min(field,-fold/4.4),-lift]
    })
    glazeColor(mesh,'#a0aedd',1)
    layerColors(mesh,'#172a41',1,'#8489b2',.31)
  }
}
