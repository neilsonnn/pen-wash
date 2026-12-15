import { profile } from './humanoid.js'
import { sin,cos,abs,both,tau,sat,mix,bell,at,radial,pen,black,shale,pigment,hair,curl,brim,underside,felt,hatband } from './boss-tools.js'
import { scalpSurface } from './boss-face.js'

export function hat(w,measurements={}){
  const {bind,mesh,sweep,line,lathe}=w
  bind('Head')
  // A close cut with longer waves raked back over the ear. The scallops
  // follow the skull around the occiput and turn back under at the nape.
  const ash=pigment('hair','#453e43','#322d36',.086,'#837f8f')
  const cut=[
    [0,99],[.67,101],[.91,96],[1.08,64],[1.18,55],[1.27,31],
    [1.35,-41],[1.466,-36],[1.527,6],[1.62,8],[1.77,26],
    [1.94,42],[2.088,23],[2.15,-43],[2.25,-71],[2.47,-81],[2.7,-111],[3.15,-118]
  ]
  function coiffure(a,v,d=0){
    const start=at(cut,abs(a))[1]+4*sin(12*a)+1.6*cos(28*a)
    const y=mix(start,135,v)
    const curl=sin(14*a+5*v)*3+sin(21*a-7*v)*2.1+6*bell(y+16,27)
    const swell=mix(13+4*bell(a,1.5)+curl,3,sat((y-19)/36))-7*bell(a+1.31,.39)*bell(y+3,38)
    const temple=bell(abs(a)-1.31,.31)*sat((68-y)/41)
    return scalpSurface(a,y,d+mix(-3,mix(swell,4.1,temple),sat(v*22)))
  }
  mesh(hair,144,28,(u,v)=>coiffure((u-.5)*tau,v))
  for(const s of both){
    const lock=(pts,r,m=hair)=>sweep(m,pts.map(([a,y,d])=>scalpSurface(s*a,y,d)),r,10,4)
    const stroke=(pts,r=1.14,m=black)=>line(pts.map(([a,y,d])=>scalpSurface(s*a,y,d)),r,m)
    // The barber's razor follows the cheekbone. Two grey-black facets
    // remain inside the contour, finer and cooler at the lower tip.
    const side=profile([
      [0,-42,1.279,1.527,5],[.22,-21,1.304,1.523,6],
      [.48,7,1.274,1.554,8],[.65,30,1.25,1.631,8],
      [.79,49,1.143,1.711,7],[.92,65,1.033,1.739,3],[1,83,.981,1.64,2]
    ])
    const sideburn=(u,v,d=0)=>{
      const [y,a,b,lift]=side(v)
      const h=y+(u-.5)*10.2*(1-v)+.79*sin(13*u+v*4)
      const depth=lift*(1-.52*(2*u-1)**2)-9*(sat((.12-u)/.12)+sat((u-.88)/.12))
      return scalpSurface(s*mix(a,b,u),h,d+depth)
    }
    mesh(ash,19,25,(u,v)=>sideburn(u,v))
    for(const [v,width,rise,span] of [
      [.018,1.25,.026,.98],[.056,.85,.015,.79],[.101,1.14,.014,1],
      [.191,1.09,.009,.91],[.278,.85,-.028,.77],[.364,1.26,-.014,.99],[.507,.98,-.017,.86]
    ]){
      const edge=sideburn(.088,v-.011,3)
      edge[2]+=4+1.83*sin(23*v)
      line([edge,sideburn(.22,v,1.2),sideburn(.48,v+.017,2.1),
        sideburn(.69,v+.01+rise,1.89),sideburn(span,v+rise,2.1)],width,black)
    }
    line([sideburn(.11,.01,4),sideburn(.18,.108,1.3),sideburn(.15,.21,1.7),sideburn(.18,.39,1.5),sideburn(.11,.48,1.2)],1.09,black)
    lock([[1.01,85,0],[1.078,65,2],[1.15,56,5],[1.2,47,5],[1.28,30,3]],[2,5,7,5,.2])
    for(let k=0;k<3;k++){
      stroke([[.987+k*.022,75-k*5,8],[1.041,65-k*6,11],[1.106,60-k*7,15],[1.24,55-k*6,12]],1.24)
    }
    stroke([[.998,78,12],[1.01,62,13],[1.11,52,6],[1.16,48,3]])
    // Small lifted ends at the temples, swept with the larger wave.
    lock([[1.27,61,3],[1.19,59,9],[1.075,62,12],[1.04,69,10],[1.044,75,5]],[3,8,6,3,.1],curl)
    stroke([[1.16,61,15],[1.097,60,16],[1.03,66,13],[1.015,74,8]],1.28)
    stroke([[1.12,63,13],[1.08,63,15],[1.035,67,16],[1.01,77,11],[1.03,79,9]],1.3)
    stroke([[1.17,54,10],[1.113,54,13],[1.055,58,11],[1.02,62,9]],.98)
    stroke([[1.28,33,19],[1.2,39,13],[1.15,41,7],[1.17,39,6]],1.08)
    // Comb the temple back above the rolled rim of the ear.
    lock([[1.49,38,1],[1.58,31,4],[1.72,39,3],[1.81,45,3],[1.91,53,3]],[2,6,5,4,.3])
    stroke([[1.163,25,9],[1.228,19,9],[1.31,22,11],[1.382,28,10]],1.19)
    stroke([[1.196,22,10],[1.268,19,12],[1.372,21,10],[1.401,25,10]],.84)
    // Feather the edge and leave slivers of skin between the points.
    for(let k=0;k<9;k++){
      const a=2.195+k*.105, y=at(cut,a)[1], flare=sin(k*2.4+s)
      const tip=y-6+7*flare
      lock([[a-.14,y+46,7],[a-.037,y+26,14],[a,y+10,10],[a-.046,tip,5+6*flare]],[4,9,6,.1],k%3?hair:curl)
      stroke([[a-.13,y+38,12],[a-.05,y+16,20],[a-.043,y+2,12],[a-.072,tip-6,10]],k%2?1.07:1.6)
    }
    for(let k=0;k<3;k++){
      const a=2.064+k*.105
      stroke([[a-.36,75,4],[a-.17,65,6],[a,51-k*3,11],[a+.18,29-k*5,13],[a+.23,19-k*5,16]],1.27)
    }
    stroke([[2.16,5,16],[2.25,-23,23],[2.33,-31,19],[2.4,-48,11]],1.6)
    stroke([[2.21,-23,17],[2.25,-39,23],[2.22,-48,20],[2.2,-47,18]],1.42)
    stroke([[2.19,-16,21],[2.23,-24,25],[2.2,-37,15]],1.04)
  }
  // A stray S of fringe on the low side of the part.
  sweep(curl,[[-116,61,95],[-103,54,118],[-82,55,137],[-68,62,142],[-65,68,141]],[2,9,8,4,.1],10)
  line([[-115,58,102],[-98,47,131],[-80,49,145],[-65,58,149],[-71,67,150]],1.34,black)
  line([[-112,64,106],[-100,52,126],[-92,51,139],[-80,52,143]],1.45,black)
  line([[-121,41,102],[-117,35,106],[-103,31,112],[-99,33,115]],1.3,black)
  bind('Fedora')
  const radius=measurements.brim??1
  const height=measurements.crown??1

  // Measure around the block every 30 degrees, starting over the nose.
  // Join the samples with a periodic cubic so both position and tangent
  // agree at the back seam. The crown, brim and ink share this chart.
  function ring(values){
    return a=>{
      const t=(a/tau+2)*values.length,i=Math.floor(t),f=t-i
      const point=k=>values[(i+k)%values.length]
      const x=point(-1),y=point(0),z=point(1),w=point(2)
      return y+f*.5*(z-x+f*(2*x-5*y+4*z-w+f*(3*(y-z)+w-x)))
    }
  }
  // The ribbon and the cut edge both follow the bend of the brim. In
  // profile, the low front turns down sharply then rises over the brow.
  const breadth=ring([294,290,288,285,283,284,290,294,296,299,300,295])
  const span=a=>breadth(a)-7*(bell(sin(a*.5),.27)-bell(sin(a*.5),.061))+7*bell(sin(a*.5+.592),.126)+1.12*sin(9*a-1.7)
  const droop=ring([-29,-30,-27,-30,-24,-19,-13,-6,-2,-2,-10,-22])
  const turn=ring([6,15,19,7,-4,-9,-11,-7,2,15,21,21])
  const bow=ring([2,15,8,-16,-19,-6,4,10,15,11,11,15])
  const taper=ring([7,4,2,0,4,5,0,4,7,10,12,11])
  function brimHeight(a,u){
    const fall=6*bell(sin(a*.5),.058)+6.1*bell(sin(a*.5+.61),.15)+5*bell(sin(a*.5+.156),.127)
    const curl=sin(7*a+.52)*1.62+sin(10*a+.4)*.83
    return mix(turn(a),droop(a),u)+u*(1-u)*bow(a)+(curl-fall)*u*u
  }
  function brimPoint(a,u,delta=0){
    const r=mix(128,span(a)*radius,u)
    return [sin(a)*r,brimHeight(a,u)+delta,cos(a)*r]
  }
  function join(x,z,y,t){
    const angle=Math.atan2(x,z)
    const u=sat((Math.hypot(x,z)-128)/(span(angle)*radius-128))
    return mix(brimHeight(angle,u)+y+6.7,y,t)
  }
  const block=profile([
    [0,-6,151,166],[1,33,151,167],[2,55,150,169],
    [3,66,151,168],[4,80,152,167],[5,94,152,165],[6,109,149,162],
    [7,124,145,158],[8,137,143,155],[9,147,140,150],[10,153,133,144],
    [11,156,122,136],[12,157,112,127],[13,156,99,121],[14,150,86,112],
    [15,143,73,103],[16,139,54,90],[17,138,41,77],[18,138,27,52],
    [19,136,13,25],[20,136,0,0]
  ])
  // The high, round front rolls into a much flatter table. Press two
  // thumb dents just behind it and let the sides taper at different rates.
  const ridge=ring([14,3,1,-8,-8,1,-1,-1.5,-1,-2,-5,5])
  const shoulder=ring([0,-5,-8,-16,-11,3,11,7,4,-1,-14,-11])
  const welt=ring([-6,-1,4,8,3,1,3,1,1,-2,-10,-7])
  function crown(a,t,d=0){
    const [y,w,l]=block(t)
    const f=sat((t-2)/3)*sat((20-t)/4)
    const pinch=12*bell(abs(a)-.66,.27)*bell(t-7.8,3.29)
    const swell=welt(a)*bell(t-4.35,2)+shoulder(a)*sat((t-4)/4)
    const hand=1.23*sin(8*a+.4*t)+.67*cos(12*a-.16*t)
    const dentSide=bell(a+.93,.36)
    const ripple=dentSide*(7*bell(t-6.65,1.45)-4*bell(t-9.23,.94))
    const add=f*(swell-pinch+hand+ripple)+d-taper(a)*sat(1-t/5)
    const brow=bell(a+.02,.353)*bell(t-7.64,2.03)*10
    const x=sin(a)*(w+add), z=cos(a)*(l+add)-brow
    const dent=5.6*bell(a-.348,.14)+4*bell(a-1.11,.32)+4*bell(a-1.82,.394)
    const h=join(x,z,y,sat(t*.5))+Math.max(0,y-51)*(height-1)+f*(ridge(a)-dent)*sat((t-5)/5)
    // The low crown setting flattens the trough against the skull.
    const clearance=148-.00115*(x*x+z*z)
    return [x,t>8?Math.max(h,clearance):h,z]
  }
  mesh(felt,116,40,(u,v)=>crown((u-.5)*tau,v*20))
  const ribbon=([y,w,d],a)=>{
    const hem=sat(1-y/50)
    const x=sin(a)*(w+1.25*sin(4*a)+13*hem-taper(a))
    const z=cos(a)*(d+13*hem+12*sat(-cos(a))*hem-taper(a))
    const trim=1.1*sin(7*a)+1.53*cos(3*a)+5*bell(sin(a*.5+.265),.28)
    return [x,join(x,z,y*1.31+trim*sat(y/40),1-hem),z]
  }
  lathe(hatband,[[-6,148,163],[-4,156,170],[4,157,172],[26,157,174],[46,154,170],[49,153,169],[51,145,162]],96,ribbon)
  for(const row of [[48,154,170],[4,157,172]]){
    line(radial(96,a=>ribbon(row,a)),[.86,.95,.75,.81,.7,1,.86],black,1)
  }

  const crease=(pts,r=.93,m=shale)=>line(pts.map(([a,t])=>crown(a,t,1.42)),r,m)
  crease([[.201,9.59],[.209,9.32],[.207,8.85],[.205,7.96],[.221,6.67],[.288,6.02],[.413,5.51]],1.19)
  crease([[.544,5.38],[.716,5.92],[.893,6.65],[.986,6.97],[1.011,7.01],[1.013,7.19],[1.067,7.34]],1.04)
  crease([[-.22,9.55],[-.21,8.13],[-.237,6.85],[-.275,5.42],[-.28,5.67]],1.04)
  crease([[-.38,5.16],[-.44,5.22],[-.42,5.58],[-.355,6]],1.26)
  crease([[-.61,8.22],[-.55,7.44],[-.54,7.11],[-.38,6.37]],.83)
  crease([[.503,8.64],[.511,8.83],[.541,8.94],[.563,9.13]],.68)
  for(const s of both){
    crease([[s*1.94,3.8],[s*1.89,5.34],[s*1.92,6.5],[s*2.01,7.7]],.82)
    crease([[s*.41,11.5],[s*.58,12],[s*.79,12.27],[s*.95,12.36],[s*1.18,12.48],[s*1.37,12.6],[s*1.56,12.7],[s*1.87,12.76],[s*2.08,12.8],[s*2.2,12.9]],.95)
    crease([[s*2.76,7.6],[s*2.72,6.8],[s*2.73,5.94],[s*2.8,5.39]],.98)
  }
  // Two thicknesses of felt joined by a rolled edge and broken binding.
  for(const s of both)mesh(s===1?brim:underside,128,14,(u,v)=>brimPoint(u*tau,v,s*2.3))
  for(const edge of [0,1])mesh(brim,128,1,(u,v)=>brimPoint(u*tau,edge,(v-.5)*4.6))
  line(radial(128,a=>brimPoint(a,1,.45)),[.88,1.08,.78,1.1,.76,.92],shale,1)
  for(const [a,y] of [[.095,.548],[.133,.605],[.158,.571],[.192,.664]]){
    line([brimPoint(a+.014,y+.026,-2.99),brimPoint(a,y-.028,-3.1),brimPoint(a+.014,y-.061,-3.14)],1.03,black)
  }
  for(const [a,b,r] of [[-1.4,-.34,.9],[-.48,.24,.99],[.16,.94,.87],[.83,1.54,.79],[1.61,2.94,.91],[3.14,4.76,1.02]]){
    for(const s of both)line(radial(18,t=>brimPoint(mix(a,b,t/tau),.962-.007*sin(t),s*3.1)),r,shale,2)
  }
}

const fit=[
  [-9,65,4,-.036,.079],
  [0,83,0,-.02,.043],
  [-3,59,-7,-.222,-.007],
]
export function fitFedora(bone,index){
  const [x,y,z,pitch,roll]=fit[index]
  bone.position.set(x,y,z)
  bone.rotation.set(pitch,.021*sin(2.23+index),roll)
}
