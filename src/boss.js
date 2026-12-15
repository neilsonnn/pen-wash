import { markDelayed } from './orbit-cards.js'
import { characterTime } from './character-time.js'
import * as T from 'three'
import { V,Q,sin,sqrt,both,atelier,pigment,brim,underside,felt,wool,lapel,pocket,silk,ear,hair,skin,knuckle } from './boss-tools.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { face,complexion,sleepingComplexion } from './boss-face.js'
import { layerColors,glazeColor } from './paint.js'
import { eyeControls } from './portrait-eyes.js'
import { exhale } from './boss-smoke.js'
import { hat,fitFedora } from './boss-hat.js'
import { jacket,limbs,poseCollar } from './boss-body.js'
import { hand,digitPaths,inHand,cigaretteStart,cigaretteAxis } from './boss-hand.js'

import { replaceFigures,sameMeasurements,fitMeasurements } from './figure-fit.js'
import { makeLookAt } from './look-at.js'

export const bossSections=[
  ['Tailoring & hat',[
    ['build','Jacket fullness',1,.92,1.08],['shoulders','Shoulder span',1,.94,1.06],
    ['brim','Brim width',1,.88,1.1],['crown','Crown height',1,.89,1.11],
  ]],
  ['Face & color',[
    ['jaw','Jaw width',1,.92,1.08],['nose','Nose profile',1,.87,1.15],
    ['bridge','Bridge width',1,.9,1.1],['eyes','Lid opening',1,.86,1.22],
    ['brow','Brow weight',1,.86,1.18],['flush','Eye wash',1,0,1.45],
    ['bounce','Reflected blue',1,0,1.3],
  ]],
]

function tailor(m){
  const root=new T.Group()
  const w=atelier(root),b=w.joint
  b('Pelvis',null,0,0,0)
  b('Spine','Pelvis',0,320,0)
  b('Chest','Spine',0,270,0)
  b('Neck','Chest',0,344,15)
  b('Head','Neck',0,180,130)
  b('Fedora','Head',0,87,0)
  for(const s of both){
    b('Lid'+s,'Head',0,0,0)
    b('Brow'+s,'Head',0,0,0)
    b('Shoulder'+s,'Chest',s*187,216,0)
    b('Arm'+s,'Shoulder'+s,s*(441*m.shoulders-187),-13,0)
    b('Elbow'+s,'Arm'+s,0,-552,0)
    b('Hand'+s,'Elbow'+s,0,-463,0)
    b('Thigh'+s,'Pelvis',s*173,0,0)
    b('Knee'+s,'Thigh'+s,0,-845,0)
    b('Ankle'+s,'Knee'+s,0,-885,0)
  }
  face(w,m)
  hat(w,m)
  const bindCollar=jacket(w,m)
  for(const s of both){
    limbs(w,s,m)
    hand(w,s)
  }
  w.finish()
  bindCollar(root)
  return root
}

function orient(bone,q){
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q))
}
function point(bone,from,to,hint){
  const y=from.clone().sub(to).normalize(),x=V().crossVectors(y,hint).normalize(),z=V().crossVectors(x,y)
  orient(bone,new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)))
}
function raise(bones,endpoint){
  const a=bones['Arm-1'].getWorldPosition(V())
  const axis=endpoint.clone().sub(a),length=axis.length()
  axis.normalize()
  const pole=V(-.34,-1,.1)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const d=(552**2-463**2+length**2)/(2*length)
  const elbow=a.clone().addScaledVector(axis,d).addScaledVector(pole,sqrt(Math.max(0,552**2-d**2)))
  point(bones['Arm-1'],a,elbow,V(-.61,0,.82))
  point(bones['Elbow-1'],elbow,endpoint,V(-.86,.32,.1))
  orient(bones['Hand-1'],Q())
}

export const bossCycle=12

function beat(t,a,b,c,d){
  return T.MathUtils.smoothstep(t,a,b)*(1-T.MathUtils.smoothstep(t,c,d))
}

// A quick change of aim followed by a held drawing. Keep the opening
// gaze through the first beat and return to it before the loop joins.
function glance(t){
  return -.64*beat(t,1,1.15,2.06,2.24)
    +.96*beat(t,3.96,4.12,5.89,6.06)
    -.76*beat(t,5.97,6.12,7.02,7.2)
    +.46*beat(t,8.38,8.5,9.32,9.53)
    -.39*beat(t,9.44,9.6,10.57,10.73)
}

function blink(t){
  return 1-Math.max(
    beat(t,1.99,2.08,2.15,2.32),
    beat(t,3.87,3.97,4.04,4.2),
    beat(t,5.76,5.91,6,6.24),
    beat(t,9.25,9.36,9.48,9.7))
}

function pose(root,index,m){
  const middle=index===0,left=index===1
  root.visible=middle
  const bones={}
  root.traverse(o=>{if(o.isBone)bones[o.name]=o})
  root.name=['Boss · central','Boss · profile','Boss · eyes closed'][index]
  const target=[V(23,102,0),V(-473,11,-1000),V(466,80,-1730)][index]
  const scale=[1,.779,.57][index]
  const torsoAngle=[-.463,-Math.PI/2,-.18][index]
  const headAngle=[-.583,-Math.PI/2,-.13][index]
  const dip=[-.144,.305,.132][index]
  const roll=[.267,.1,-.103][index]
  // The cool portrait sits on its own rose ground. Keep the shared
  // eyelid and face materials intact for the animated eye controller.
  const rose=pigment('skin','#ffdfd6','#fcd8c9',.076)
  const source=root.children.find(o=>o.material===underside)
  if(middle){
    const palm=pigment('skin','#ffddc0','#f9c4ad',.07,'#ffe8dc',{seed:205.87142})
    const rim=pigment('skin','#ffdec2','#fdd4bf')
    for(const mesh of root.children){
      if(mesh.material===knuckle){
        mesh.userData.pigment=palm.userData.pigment
        layerColors(mesh,'#f3ab6b',1,brim,0)
      }else if(mesh.material===ear)mesh.userData.pigment=rim.userData.pigment
    }
  }else{
    const replacements=new Map([
      [wool,pigment('cloth','#b1b7da','#757994',.13,'#cad3ea',{unink:1,seamInk:left?.07:1})],
      [lapel,pigment('cloth','#929ac0','#777c91',.09,'#c1c6e5',{unink:1,seamInk:left?.22:1})],
      [pocket,pigment('cloth','#959abe','#828ba0',.07,'#c7caef',{unink:1})],
      [silk,pigment('detail','#4663cf','#1c327f',.26)],
      [brim,pigment('detail','#adb8ec','#7c8bd5',.22)],
      [underside,pigment('detail',left?'#acb4f2':'#93a2e4',left?'#617de1':'#6878ae',.11)],
      [felt,pigment('detail',left?'#a2aef8':'#a5ade1','#7b80b2',.11)],
    ])
    if(left){
      replacements.set(ear,rose)
      replacements.set(skin,rose)
      replacements.set(hair,pigment('hair','#363137','#252229',.11,'#9995a3'))
    }
    root.traverse(o=>{
      if(o.isSkinnedMesh&&replacements.has(o.material))o.material=replacements.get(o.material)
    })
    bones.Cigarette.scale.setScalar(0)
  }
  poseCollar(bones,left?1:0)
  const eyes=eyeControls(bones.Head)
  root.traverse(mesh=>{
    if(mesh.material!==complexion)return
    glazeColor(mesh,'#b84628',middle?m.flush:0)
    if(!middle)mesh.userData.pigment=(left?rose:sleepingComplexion).userData.pigment
    layerColors(mesh,middle?'#f59567':left?'#a65945':'#f2b588',m.flush*(middle?.9:left?.711:.15),
      source.material,m.bounce*(middle?.328:left?.734:.12),left?1.94:middle?.34:0)
  })
  root.scale.setScalar(scale)
  bones.Pelvis.rotation.y=torsoAngle
  bones.Head.position.x=middle?-33:left?-8:0
  bones.Head.position.y=left?124:180
  bones.Head.position.z=left?227:130
  root.position.subVectors(target,bones.Head.getWorldPosition(V()))
  if(left)bones.Shoulder1.position.z=-86
  for(const s of both){
    bones['Thigh'+s].rotation.set(-.048*s,0,.079*s)
    bones['Knee'+s].rotation.x=.046
    bones['Ankle'+s].rotation.y=.235*s
    bones['Shoulder'+s].rotation.z=-.053*s
    bones['Arm'+s].rotation.set(left&&s===1?-.098:.091,.117*s,.142*s)
    bones['Elbow'+s].rotation.set(-.345,.052*s,-.106*s)
    const hand=bones['Hand'+s]
    const Z=inHand(s,digitPaths[0][2]).sub(inHand(s,digitPaths[3][2])).normalize()
    const Y=inHand(s,digitPaths[1][2]).negate()
    Y.addScaledVector(Z,-Z.dot(Y)).normalize()
    const X=V().crossVectors(Y,Z)
    hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X,Y,Z)).invert()
    hand.quaternion.premultiply(Q(-s*.23,.20,s*.103))
    if(index===2)bones['Brow'+s].position.y=-5
    for(let j=0;j<5;j++){
      const digit=bones['Digit '+s+' '+j],tip=bones['Tip '+s+' '+j]
      const bend=sin(j*.63)
      if(middle&&s===-1){
        // The index and thumb hold the filter. Keep the free fingers
        // in their relaxed opening curl without animating the pinch.
        digit.rotation.y=j>0&&j<4?.013*bend:0
        tip.rotation.y=1.42*digit.rotation.y
      }else{
        const forward=V(-s*.19,-1,.063-.022*j)
        if(j===4)forward.set(-s*.13,-.77,.89)
        const dir=forward.normalize().applyQuaternion(hand.quaternion.clone().invert())
        const a=inHand(s,digitPaths[j][7]).sub(inHand(s,digitPaths[j][2])).normalize()
        digit.quaternion.setFromUnitVectors(a,dir)
        const hook=V(0,0,1).applyQuaternion(hand.quaternion.clone().multiply(digit.quaternion).invert())
        tip.quaternion.setFromAxisAngle(hook,-s*(.16+.045*j+.018*bend))
      }
    }
  }

  // Solve the reference pose once per fit. The grip is authored with
  // its axes in world space, so an identity wrist seats the filter.
  const restHead=Q(headAngle,dip,roll)
  orient(bones.Head,restHead)
  fitFedora(bones.Fedora,index)
  let smoke
  if(middle){
    const axis=cigaretteAxis.clone().normalize().applyQuaternion(restHead.clone().invert())
    const bite=V(...bones.Head.userData.lipContact).addScaledVector(axis,-14)
    bones.Head.userData.bite=bite.toArray()
    raise(bones,bones.Head.localToWorld(bite).sub(cigaretteStart))
    smoke=exhale(bones.Head,root)
  }

  const follow=makeLookAt({neck:bones.Neck,head:bones.Head,follow:0,
    restNeck:bones.Neck.getWorldQuaternion(Q()),restHead,
    eyes:(x,_y,open)=>eyes(open,Math.tanh(x*3.12))})
  return (time,gaze,direction,eyeTime)=>{
    smoke?.(time)
    if(index===2){eyes(0,0);return}
    const t=(eyeTime+index*2.6)%bossCycle
    const open=gaze==='still'?1:blink(t)
    if(middle&&gaze==='camera')follow({direction,open})
    else eyes(open,(left?.075:0)+(gaze==='idle'?glance(t):0))
  }
}

export function createBoss(values={}){
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-728,728,409.5,-409.5,1,24000)
  const target=V()
  camera.position.set(0,0,7200)
  camera.lookAt(target)
  const direction=V()
  let measurements,motion
  function update(t,dt,settings,view=camera,solo=false){
    if(!solo&&settings?.supportingPortraits!=null){
      scene.children[1].visible=scene.children[2].visible=settings.supportingPortraits
    }
    const gaze=settings?.gaze??'idle'
    view.getWorldDirection(direction).negate()
    const {body,eyes}=characterTime(t,settings)
    for(const animate of motion)animate(body,gaze,direction,eyes)
  }
  function refit(values,marks=[]){
    const m=fitMeasurements(bossSections,values)
    if(sameMeasurements(measurements,m))return false
    const central=tailor(m)
    const portraits=[central,clone(central),clone(central)]
    motion=portraits.map((root,index)=>{
      const rig=root.children.find(o=>o.isSkinnedMesh).skeleton
      root.traverse(o=>{
        if(o.isSkinnedMesh)o.skeleton=rig
        if(!index&&o.material?.userData.region==='cloth')o.userData.jacketCut=true
      })
      return pose(root,index,m)
    })
    for(const actor of portraits)markDelayed(actor,actor.getObjectByName('Head'))
    replaceFigures(scene,portraits,marks)
    measurements=m
    update(0)
    return true
  }
  refit(values)
  return {scene,camera,target,update,refit,loopSeconds:bossCycle,get measurements(){return measurements}}
}
