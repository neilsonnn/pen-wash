import { Q,sin,cos,PI,abs,both,bell,sat,mix,at,oval,pen,black,shale,skin,wool,lapel,pocket,cotton,silk,shoe } from './boss-tools.js'
import { palmSurface } from './boss-hand.js'

const torso=[
  [-281,.1,.1,-30],[-279,375,259,-6],[-269,401,270,-6],[-221,394,264,-6],[-108,383,253,-8],
  [5,374,248,-6],[125,359,248,-12],[206,357,254,-4],[283,360,259,4],[417,366,266,9],
  [536,373,270,14],[635,383,269,13],[723,405,257,4],[809,438,235,-4],[851,447,222,-5],
  [887,457,209,-5],[909,455,194,-3],[919,417,178,0],[931,319,163,0],[944,202,151,6]
]
function torsoPoint(row,a,fit){
  const [y,w,d,z]=row
  const fold=2.89*sin(7*a+y*.024)+2.02*sin(11*a-y*.017)+1.2*cos(15*a+y*.086)
  const b=.25*sat((192-y)/310)
  const neck=sat((963-y)/77), mantle=sat((y-585)/262)
  const width=mix(1,mix(fit.build,fit.shoulders,mantle),neck)
  const hem=sat((-185-y)/82)
  const angle=Math.atan2(sin(a),cos(a))
  const drop=hem*(23*sin(a)**2-17*bell(angle-.25,.24)-8*bell(angle+.14,.24))
  const stand=(53*sat((y-851)/93)+9*bell(y-929,11))*bell(angle,.38)
  return [width*(w+fold)*sin(a)*(1+b*cos(a)**2),y-drop,z+stand+mix(1,fit.build,neck)*(d+fold)*cos(a)*(1+b*sin(a)**2)]
}
function subdivide(rows,spacing){
  const result=[rows[0]]
  for(let i=1;i<rows.length;i++){
    const last=rows[i-1],r=rows[i],steps=Math.ceil((r[0]-last[0])/spacing)
    for(let k=1;k<=steps;k++)result.push(last.map((v,j)=>mix(v,r[j],k/steps)))
  }
  return result
}

export function jacket(w,measurements={}){
  const {bind,line,mesh,bead}=w
  const rollJoint=w.joint('Collar','Chest',0,344,15)
  const napeJoint=w.joint('Nape','Neck',0,0,0)
  const fit={build:1,shoulders:1,...measurements}
  bind('Spine',(x,y)=>y<380?['Pelvis',(380-y)/380]:['Chest',(y-380)/244])
  // All pieces share the same draped block, including the flared skirts.
  const local=([x,y,z])=>[x,y-320,z]
  function chest(x,y,h=2,back=false){
    const row=at(torso,y)
    const a=Math.asin(Math.max(-.997,Math.min(.997,x/row[1])))
    const point=torsoPoint(row,back?PI-a:a,fit)
    point[2]+=back?-h:h
    return local(point)
  }
  function seam(pts,r=1.09,h=3,back=false,m=pen){
    const path=[]
    for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[u,v]=pts[i]
      const count=Math.ceil(Math.hypot(u-x,v-y)/19)
      for(let k=0;k<count;k++)path.push(chest(mix(x,u,k/count),mix(y,v,k/count),h,back))
    }
    path.push(chest(...pts.at(-1),h,back))
    line(path,r,m,1)
  }
  // Insets resting on the tailored block, with a turned edge on every side.
  function panel(m,rows,depth,edges=[],n=14){
    const sections=subdivide(rows,11)
    const point=(u,[y,l,r],lift=0)=>chest(mix(l,r,u),y,(typeof depth==='function'?depth(u,y):depth)+lift)
    const last=sections.length-1
    mesh(m,n,last,(u,v,i,j)=>point(u,sections[j]))
    for(const u of [0,1]){
      mesh(m,1,last,(t,v,i,j)=>{
        const row=sections[j]
        return t?point(u,row):chest(row[1+u],row[0],-2)
      })
      if(edges.includes(u))line(sections.map(row=>point(u,row,1.65)),1.23,pen,1)
    }
    for(const row of [sections[0],sections[last]]){
      mesh(m,n,1,(u,v)=>v?point(u,row):chest(mix(row[1],row[2],u),row[0],-2))
    }
    return (u,y,h,side=0)=>{
      const row=at(rows,y),p=point(u,row,h)
      if(side>0)p[2]=mix(p[2],chest(row[1+u],y,-2)[2]+h,side)
      return p
    }
  }
  // A single open coat: join the side and back arc to the two pressed
  // fronts. The shirt fills only the gap between their turned edges.
  const rails=[
    [323,0,0,0,0],[424,-119,-57,-57,40],[521,-185,-103,-103,114],
    [574,-213,-152,-107,148],[637,-236,-192,-93,178],[710,-244,-156,-1,187],
    [762,-239,-145,36,190],[830,-219,-126,72,193],[883,-192,-109,92,195],
    [923,-178,-111,96,178],[944,-163,-115,93,163]
  ]
  const ys=[...new Set([...torso,...rails].map(r=>r[0]))].sort((a,b)=>a-b)
  const stations=subdivide(ys.map(y=>[y]),13).map(([y])=>y)
  const fronts=stations.filter(y=>y>=323)
  function back(u,y){
    const row=at(torso,y),[,l,,,r]=at(rails,y)
    const angle=mix(Math.asin(r/row[1]),2*PI+Math.asin(l/row[1]),u)
    return local(torsoPoint(row,angle,fit))
  }
  const roll=y=>mix(14+5*bell(y-730,120),5,sat((y-916)/28))*sat((y-323)/161)
  function lap(s,u,y,lift=0){
    const [,l,a,b,r]=at(rails,y)
    const depth=roll(y)*(u+.31*sin(PI*u))
    return chest(s<0?mix(l,a,u):mix(r,b,u),y,depth+lift)
  }
  function shirt(u,y){
    const [,,l,r]=at(rails,y)
    const x=mix(l,r,u)
    const dart=bell(abs(x)-35,.21*(952-y)+5)*bell(y-859,57)
    return chest(x,y,mix(roll(y),5,sat((y-521)/73))+4*dart*sin(PI*u)*sat((944-y)/30))
  }
  const nBack=76,nCotton=24,nLapel=22
  mesh(wool,nBack,stations.length-1,(u,v,i,j)=>back(u,stations[j]))
  const opening=fronts.filter(y=>y>=521)
  mesh(cotton,nCotton,opening.length-1,(u,v,i,j)=>shirt(u,opening[j]))
  for(const s of both){
    mesh(lapel,nLapel,fronts.length-1,(u,v,i,j)=>lap(s,s>0?1-u:u,fronts[j]))
    mesh(lapel,1,opening.length-1,(u,v,i,j)=>u?lap(s,1,opening[j]):shirt(s<0?0:1,opening[j]))
    line(opening.map(y=>lap(s,1,y,1.8)),1.11,pen,1)
    line(fronts.filter(y=>y<897).map(y=>lap(s,0,y,1.8)),1.22,pen,1)
  }
  const blade=panel(silk,[[678,-80,-77],[686,-104,-44],[694,-88,-16],[731,-69,19],[770,-47,25],[806,-30,21],[839,-18,9],[861,-7,9]],
    (u,y)=>9+16*bell(y-801,66)+5*bell(y-758,47)+6*sin(PI*u)+3*bell(u-.32,.18)*bell(y-846,33),[0])
  const knot=panel(silk,[[844,-12,10],[854,-22,20],[877,-34,34],[908,-26,22],[918,-19,16],[925,-11,12]],
    (u,y)=>14-6*bell(y-929,28)+4*sin(PI*u),[0,1])
  // Roll the diagonal weave over each return so the pattern remains
  // legible when the narrow edge of the tie faces the viewer.
  function regimental(surface,y,rise,width){
    const p=(u,v,h)=>surface(u,y+rise*u+v*width-1.8*sin(PI*u),h)
    mesh(cotton,24,3,(u,v)=>p(u,v,1.9))
    for(const v of [0,1])line(Array.from({length:13},(_,i)=>p(i/12,v,3)),.87,pen,2)
    for(const u of [0,1]){
      const turn=(t,v,h=1.3)=>surface(u,y+rise*u+v*width+10*t*(u?1:-1),h,t)
      mesh(cotton,5,3,(t,v)=>turn(t,v))
      for(const v of [0,1])line(Array.from({length:6},(_,i)=>turn(i/5,v,2.2)),.68,pen,1)
    }
  }
  regimental(blade,692,73,17)
  regimental(blade,798,32,12)
  regimental(knot,893,23,10)
  line([knot(.03,854,4),knot(.21,847,7),knot(.63,846,7),knot(.94,851,4)],.97,pen)
  line([805,791,774,760,744,726].map(y=>blade(1,y,1.7,.67)),1.06,pen)
  line([knot(.09,888,2),knot(.22,871,2),knot(.29,850,2)],1.05,pen)
  seam([[-101,838],[-63,823],[-45,805],[-26,855],[-31,898]],1.17,10)
  seam([[47,814],[25,848],[21,873],[41,903],[63,928]],1.06,11)
  seam([[24,867],[39,877],[65,887]],1.22,14)
  seam([[41,839],[57,854],[74,863]],.96,15)
  seam([[35,826],[47,833],[68,837]],1.14,15)
  seam([[-107,737],[-69,763],[-55,775]],1.04,10)
  seam([[15,719],[29,702],[55,684],[98,683],[131,686],[177,682]],1.15,24)
  seam([[40,698],[69,656],[87,620]],1.03,24)
  seam([[89,575],[121,597],[165,628]],1.15,20)
  seam([[0,323],[36,266],[43,119],[62,-118],[88,-237],[135,-271]],1.28,6)
  for(const s of both){
    const draw=(pts,r=1.21,back=false,h=4)=>seam(pts.map(([x,y])=>[x*s,y]),r,h,back)
    draw([[137,394],[205,472],[268,521],[297,571]])
    draw([[180,426],[213,459],[275,503]],.96)
    draw([[285,272],[275,111],[289,-61],[323,-255]],1.04)
    draw([[133,927],[242,913],[358,897],[407,867]],1.19,true)
    draw([[319,872],[342,793],[322,711],[285,467],[277,259],[289,25],[332,-271]],1.19,true)
    draw([[249,721],[274,739],[308,771]],.98,true)
    draw([[99,189],[164,228],[206,239],[232,253]],1.09,true)
    draw([[221,-265],[215,-133],[194,-15]],1.19,true)
    const welt=panel(pocket,[[22,142,306],[35,127,312],[88,126,310],[96,131,311]].map(([y,l,r])=>[y,s*l,s*r]),u=>9+3*sin(PI*u),[0,1])
    for(const y of [22,91])line([0,.3,.75,1].map(u=>welt(u,y,2)),1.29)
  }
  panel(pocket,[[485,193,312],[519,192,314],[549,306,314]],9,[1])
  seam([[193,521],[241,531],[286,542],[314,548]],1.39,12)
  seam([[0,942],[1,852],[-1,732],[0,345],[-1,157],[0,-274]],1.11,4,true)
  for(const y of [275,122]){
    const [x,h,z]=chest(-9,y,8)
    bead(pen,[x,h,z],[21,21,6])
    bead(pocket,[x,h,z+4],[18,18,7])
    for(const s of both)bead(pen,[x+s*6,h,z+12],[2.5,2.5,1.4])
  }
  // Follow the actual last course of the garment all the way around,
  // including the reversed edges of the right lapel. Keep common positions
  // and common weights at every boundary between the paint batches.
  bind('Neck',(_,y)=>y<=40?['Chest',(40-y)/30]:['Head',(y-137)/52])
  const side=1.33,shoulder=1.93
  const arcs=[
    [nCotton,cotton,-side,side,u=>shirt(u,944)],
    [nLapel,lapel,side,shoulder,u=>lap(1,1-u,944)],
    [nBack,wool,shoulder,2*PI-shoulder,u=>back(u,944)],
    [nLapel,lapel,2*PI-shoulder,2*PI-side,u=>lap(-1,u,944)]
  ]
  const rim=[]
  for(const [n,,a,b,start] of arcs){
    for(let i=0;i<n;i++){
      const [x,y,z]=start(i/n)
      rim.push({a:mix(a,b,i/n),foot:[x,y-614,z-15]})
    }
  }
  const n=rim.length
  rim.push(rim[0])
  const easing=t=>t*t*(3-2*t)
  // The nape is high above the front ends. Sweep the collar around a
  // sloping oval; the lapel and stand meet at a pressed, rolled ridge.
  function throat(a,t=0){
    const nape=(1-cos(a))*.5
    const y=21+109*Math.pow(easing(nape),.69)
    const breadth=mix(71,98,t)-4*sin(PI*t)
    const depth=mix(119-43*nape,88+12*nape,t)+7*bell(nape,.072)*sin(PI*t)**.66
    return [breadth*sin(a),mix(y,189,t),mix(72,84,t)+depth*cos(a)-6*sin(PI*t)*cos(a)]
  }
  function stand(a,r,h){
    const [x,y,z]=throat(a)
    return [x+r*.64*sin(a),y+h,z+r*cos(a)]
  }
  function facing(a,r=0,h=0){
    const nape=(1-cos(a))*.5
    const fall=easing(sat((nape-.25)*1.7))
    const [x,y,z]=stand(a,6+37*fall+r,0)
    return [x,Math.max(14,y-5-16*fall-46*bell(nape-.413,.247))+h,z]
  }
  function collar(i,t,lift=0){
    const {a,foot}=rim[i],top=facing(a)
    const fall=(1-cos(a))*.5
    const h=t-(.24+.21*fall)*sin(PI*t)/PI
    const bulge=(1.4+5*fall)*sin(PI*t)
    return [mix(foot[0],top[0],t)+bulge*sin(a),
      mix(foot[1],top[1],h)+lift,mix(foot[2],top[2],t)+bulge*cos(a)]
  }
  const fold=[[0,0],[-1,.5],[-2.2,.4],[-2.7,.3]]
  const outside=12,inside=10,ledge=outside+fold.length-1,courses=ledge+inside
  // Continue the front shirt right to the skin. The return fold dies
  // into its corners where the lapels turn away from the placket.
  function placket(i,t,p){
    if(i===0||i>=nCotton)return p
    const {a,foot}=rim[i],top=stand(a,3,1.4)
    const u=easing(sat((side-abs(a))/.43))
    return p.map((v,k)=>mix(v,mix(foot[k],top[k],t),u))
  }
  let first=0
  for(const [count,m] of arcs){
    mesh(m,count,outside,(u,v,i)=>placket(first+i,v*outside/courses,collar(first+i,v)))
    if(m===lapel){
      const i=first===nCotton?first:first+count
      line(Array.from({length:outside+1},(_,j)=>collar(i,j/outside,1.4)),.96,pen,1)
    }
    first+=count
  }
  // The outside rim turns back on itself like the folded edge of a
  // suit. A separate curved band of cotton flares out underneath it.
  const turn=(a)=>facing(a,...fold.at(-1))
  for(const [i,m] of [[0,cotton],[nCotton,lapel]]){
    mesh(m,i?n-nCotton:nCotton,fold.length-1,(u,v,k,j)=>placket(i+k,(outside+j)/courses,facing(rim[i+k].a,...fold[j])))
  }
  mesh(cotton,n,inside,(u,v,i)=>{
    const a=rim[i].a
    const low=turn(a),high=stand(a,3,1.4)
    return placket(i,(ledge+inside*v)/courses,[mix(low[0],high[0],v),mix(low[1],high[1],v)+1.11*sin(PI*v),mix(low[2],high[2],v)])
  })
  mesh(cotton,n,1,(u,v,i)=>v?throat(rim[i].a):stand(rim[i].a,3,1.4))
  mesh(skin,n,22,(u,v,i)=>throat(rim[i].a,v))
  line(Array.from({length:n+1},(_,i)=>stand(rim[(i+nCotton/2)%n].a,3,2)),[.83,.96,.92,.88,.94,.98,.83],pen,1)
  line(rim.slice(nCotton).map(({a})=>facing(a,.27,1.6)),[.51,.89,.82,.88,.81,.92,.51],pen,1)
  for(const s of both){
    line([throat(s*1.1,.88),throat(s*1.18,.58),throat(s*1.15,.11)],1.04)
  }
  // Bake the same collar influence on all sewn surfaces, including the
  // ink, shirt and tie. The contact ring uses coincident bind positions.
  return function bindCollar(root){
    const spine=w.joints.Spine.userData.id,neck=w.joints.Neck.userData.id
    for(const part of root.children){
      if(!part.isSkinnedMesh)continue
      const {position:p,skinIndex:id,skinWeight:weight}=part.geometry.attributes
      for(let i=0;i<p.count;i++){
        if(id.getX(i)!==spine&&id.getX(i)!==neck)continue
        const x=p.getX(i),y=p.getY(i)-934,z=p.getZ(i)-15
        const amount=easing(sat((z+44)/224))*sat((y+493)/251)*sat((132-y)/101)*sat((462-abs(x))/70)
        const nape=Math.min(1-amount,sat((y-11)/79)*sat((188-y)/58))
        if(!amount&&!nape)continue
        id.setZ(i,rollJoint.userData.id)
        id.setW(i,napeJoint.userData.id)
        const rest=1-amount-nape
        weight.setXYZW(i,weight.getX(i)*rest,weight.getY(i)*rest,amount,nape)
      }
    }
  }
}

// Pull the jacket at the throat as the neck leans forward. The rear of
// the collar stays on the nape, and the knot follows the cotton underneath.
export function poseCollar(bones,lean){
  bones.Collar.position.set(0,344-82*lean,15+17*lean)
  bones.Collar.rotation.x=.184*lean
  bones.Nape.position.set(-8*(1-lean),-57*(1-lean),0)
}

// Sleeves are cut with a generous round at each elbow. The sleeve and cuff
// share the forearm rotation. Irregular seam lines follow the actual cloth.
export function limbs(w,s,measurements={}){
  const {bind,lathe,line}=w
  const {build=1}=measurements
  const segment=(rows,material,n=40)=>{
    function shape(row,a){
      const [y,x,z]=row
      const t=sat(Math.min(x,z)/40)
      const ripple=t*(2.54*sin(7*a+.022*y)+1.41*sin(11*a-.014*y)+2.2*sin(3*a+y*.048))
      const girth=mix(1,build,.7)
      return oval([y,girth*(x+ripple),girth*(z+ripple),row[3]||0,row[4]||0],a)
    }
    lathe(material,subdivide(rows,23),n,shape)
    const seam=(p,r=1.14,m=pen)=>{
      const marks=[]
      for(let i=1;i<p.length;i++){
        const [h,a]=p[i-1],[k,b]=p[i],steps=Math.ceil(Math.max(abs(k-h)/16,abs(b-a)*8))
        for(let j=0;j<steps;j++){
          const angle=s*mix(a,b,j/steps),row=at(rows,mix(h,k,j/steps))
          row[1]+=3.8
          row[2]+=3.8
          marks.push(shape(row,angle))
        }
      }
      line(marks,r,m,1)
    }
    return {seam,edge:a=>shape(rows[0],a)}
  }
  bind('Arm'+s,(_,y)=>['Elbow'+s,(-y-503)/98])
  const {seam:sleeve,edge}=segment([
    [-832,120,126],
    [-809,117,131],[-738,121,135],[-684,132,132],[-635,138,140],[-593,145,148],
    [-567,144,156],[-552,146,164],[-528,143,156],[-500,138,149],[-466,132,148],
    [-420,126,144],[-389,131,146],[-373,129,140],[-332,143,144],[-310,144,138],[-282,132,151],
    [-218,137,150],[-189,141,153],[-110,147,158],[-64,141,151],[-26,154,165],[42,148,153],[78,127,141],
    [106,106,127],[117,85,111],[122,51,78],[124,.05,.05]
  ],wool,48)
  sleeve([[98,1.55],[96,1.38],[93,1.26],[68,1.01],[5,.64],[-42,.43],[-74,.18]],[.3,1.27,1.09,.77,1.36,.19])
  sleeve([[104,1.49],[101,1.46],[95,1.45],[93,1.39]],1.05)
  sleeve([[61,2.1],[-44,2.28],[-217,2.34],[-345,2.37],[-426,2.47]],1.31)
  sleeve([[-222,1.21],[-275,1.11],[-303,.91],[-316,.48],[-313,.27]],1.24)
  sleeve([[-323,1.19],[-351,.88],[-402,.55]],1.15)
  sleeve([[-403,-.41],[-493,-.27],[-528,-.05],[-551,.33]],1.22)
  sleeve([[-449,-.56],[-491,-.51],[-514,-.32]],1.07)
  sleeve([[-574,-.59],[-607,-.12],[-613,.19],[-631,.51]],1.36)
  sleeve([[-621,-.26],[-639,-.01],[-650,.25]],1.08)
  sleeve([[-639,2.68],[-719,2.49],[-810,2.18]],1.27)
  turnback(w,s,build,edge)
  bind('Thigh'+s,(x,y)=>y<-745?['Knee'+s,(-y-745)/205]:['Pelvis',(y+83)/172])
  const {seam:leg}=segment([
    [-1755,.01,.01],[-1747,110,136],[-1738,132,158],[-1719,148,172],[-1699,141,167],
    [-1667,131,161],[-1644,129,166],[-1624,147,169],[-1583,139,161],[-1453,126,151],
    [-1338,135,154],[-1139,149,163],[-980,151,162],[-922,153,168],[-878,147,160],
    [-843,149,158],[-804,157,172],[-772,151,158],[-676,144,174],
    [-564,150,189],[-432,157,195],[-226,150,189],[-100,150,187],[1,158,174],[77,132,144],[85,.1,.1]
  ],lapel)
  leg([[-198,1.39],[-514,1.44],[-853,1.53],[-1380,1.54],[-1641,1.49],[-1736,1.53]],1.87)
  leg([[-274,.03],[-463,0],[-608,-.06],[-706,-.09]],1.69)
  leg([[-793,.66],[-815,.49],[-836,.04],[-892,-.41]],1.16)
  leg([[-882,.78],[-905,.25],[-951,.05]],1.04)
  leg([[-954,0],[-1109,.02],[-1370,.03],[-1599,-.02]],1.61)
  leg([[-1597,1.18],[-1630,.79],[-1660,.12],[-1686,-.38]],1.31)
  leg([[-1648,-.92],[-1678,-.18],[-1692,.38]],1.18)
  leg([[-740,2.2],[-802,2.78],[-831,3.66]],1.23)
  leg([[-861,2.14],[-837,2.84],[-817,3.19]],1.12)
  leg([[-1611,2.59],[-1647,2.96],[-1673,3.87]],1.21)
  bind('Ankle'+s)
  oxford(w,s)
}

// Pressed edge of the sleeve in the forearm frame. The long point at the
// vent rakes back towards the elbow, revealing the tucked shirt beneath.
// Stations are numbered around the same 48-sided ring as the palm.
const cuffEdge=[
  [0,0,-441,91],[3,39,-423,82],[6,57,-409,64],[8,69,-404,43],
  [10,80,-403,20],[13,88,-395,-12],[16,80,-388,-47],[19,56,-365,-70],
  [22,26,-348,-93],[24,0,-359,-118],[26,-35,-386,-150],
  [27,-43,-399,-115],[29,-53,-424,-73],[32,-65,-447,-35],
  [36,-77,-458,0],[39,-78,-462,33],[42,-64,-459,65],
  [45,-37,-452,86],[48,0,-441,91]
]
function turnback(w,s,build,edge){
  const {bind,line,mesh,bead,joints}=w
  const girth=mix(1,build,.36)
  bind('Elbow'+s)
  function fold(i,v=0){
    const [,x,y,z]=at(cuffEdge,i)
    const base=edge(-s*(i>24?i-48:i)*PI/24)
    const tension=1+.053*sin(v*PI)
    return [mix(-s*x*girth,base[0],v)*tension,mix(y,base[1]+552,v),mix(z*girth,base[2],v)*tension]
  }
  mesh(wool,48,6,(u,v,i)=>fold(i,v))
  const crease=(points,r=1.16)=>line(points.map(([i,v])=>{
    const [x,y,z]=fold(i,v)
    return [x*1.016,y-1.4,z*1.016]
  }),r)
  crease([[25,.06],[26,0],[28,0],[30,0],[32,0],[34,0]],1.31)
  crease([[26,.04],[27,.26],[28,.43]],1.02)

  for(let i=0;i<3;i++){
    const [x,y,z]=fold(32,.61+i*.195)
    bead(pen,[x+s*2,y,z-2],[7,11.5,11.5],Q(s*.52))
    bead(pocket,[x+s*7,y,z-5],[5.6,10.5,10.5],Q(s*.52))
  }

  // The hem follows the posed wrist; the opposite selvage is sewn to the
  // sleeve. Both are exact shared positions including under a full bend.
  const skinEdge=i=>palmSurface(s,(i+20)%48/48,0)
  const wrist=i=>skinEdge(i).lerp(skinEdge(i+24),-.024)
  const bridge=mesh(cotton,48,1,(u,v,i)=>{
    if(v)return fold(i)
    const p=wrist(i)
    return [p.x,p.y-463,p.z]
  })
  const hand=joints['Hand'+s].userData.id
  for(let i=0;i<=48;i++)bridge.attributes.skinIndex.setX(i,hand)
  bind('Hand'+s)
  mesh(cotton,48,1,(u,v,i)=>v?wrist(i):skinEdge(i))
  // Close the inside of the shirt so the back of the palm cannot show
  // through the open end of a sleeve sliced by the picture's lower edge.
  const center=skinEdge(0).lerp(skinEdge(24),.5)
  mesh(cotton,48,1,(u,v,i)=>v?skinEdge(i):center)
  line(Array.from({length:25},(_,i)=>wrist(i+26)),1.21,pen,1)
}

// Last stations from heel to toe. Laces and cap stitching are evaluated on
// the vamp itself so the eyelets sit against the leather at any angle.
const last=[
  [-118,.1,.1,0],[-111,39,121,0],[-95,74,168,0],[-67,93,186,0],
  [-9,98,188,0],[42,91,181,2],[81,89,169,4],[109,91,151,6],
  [139,96,127,6],[181,105,110,5],[223,111,99,1],[259,110,94,-3],
  [297,98,82,-7],[322,79,68,-11],[341,51,49,-14],[348,.1,.1,-15]
]
function oxford(w,s){
  const {lathe,mesh,line,bead}=w
  const rows=subdivide(last,13)
  function vamp([z,width,height,x],a,offset=0){
    const c=cos(a),l=sin(a)
    return [x*s+(width+offset)*l*(1+.37*c*c),-175+height*(c>0?.27+.73*c:.27+.27*c)+offset*c,z]
  }
  mesh(shoe,40,rows.length-1,(u,v,i,j)=>vamp(rows[j],(u-.5)*2*PI))
  // Separate heel, bevelled welt and an upturned toe.
  lathe(black,[[-205,.1,.1,-20],[-204,87,87,-20],[-195,95,91,-19],[-159,98,93,-18]],32)
  const sole=[[-1,-158],[-1.04,-172],[-1.02,-197],[-.89,-202],[0,-202],[.89,-202],[1.02,-197],[1.04,-172],[1,-158],[0,-158],[-1,-158]]
  mesh(black,sole.length-1,rows.length-1,(u,v,i,j)=>{
    const [z,r,,x]=rows[j],[side,y]=sole[i]
    const arch=17*sat((130-z)/77)+11*sat((z-289)/56)
    return [x*s+r*side,y+arch*sat((-y-160)/39),z]
  })
  for(const side of both)line(rows.map(([z,r,,x])=>[x*s+r*side*1.044,-167,z]),2.2,shale,1)
  const stitch=(n,f,r=1.7,ink=black)=>line(Array.from({length:n+1},(_,i)=>{
    const [z,a]=f(i/n)
    return vamp(at(last,z),a,2.2)
  }),r,ink,2)
  stitch(28,t=>[258-43*sin(t*PI),(t-.5)*4.93],2.25)
  for(const side of both)stitch(18,t=>[186-137*t,side*(.29+t*1.94)],1.76)
  for(let i=0;i<5;i++){
    const z=110+16*i
    for(const side of both)bead(black,vamp(at(last,z),side*.34,1.9),[5,3,5],Q(),8)
    stitch(12,t=>[z+2*sin(t*PI),.68*(t-.5)],3.4,shale)
  }
}
