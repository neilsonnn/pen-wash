import { studies } from './studies.js'

// A positive fraction enters from the left, a negative one from the right.
// Clay remains available to the manual inspection controls only.
export function wipe(left,right,amount){
  const x=Math.max(0,Math.min(1,amount))
  const part=layer=>layer===left?x:layer===right?x-1:0
  return {left,right,x,reference:part('reference'),watercolor:part('watercolor'),clay:part('clay')}
}

function ease(t,start,end){
  const x=Math.max(0,Math.min(1,(t-start)/(end-start)))
  return x*x*(3-2*x)
}

function cornellFrame(){
  return wipe('watercolor','reference',1)
}

export function loopFrame(time,duration=12,cornell=false){
  const t=time/duration%1
  if(cornell)return cornellFrame()
  return t<.6?wipe('watercolor','reference',ease(t,.12,.34)):
    wipe('reference','watercolor',ease(t,.7,.93))
}

// Keep the other visible layer when scrubbing either side of a wipe.
// Bringing in a third layer uses the larger of the two as its backdrop.
export function scrub(frame,key,percent){
  const amount=percent/100
  if(frame.left===key)return wipe(key,frame.right,amount)
  if(frame.right===key)return wipe(frame.left,key,1-amount)
  return wipe(key,frame.x>=.5?frame.left:frame.right,amount)
}

export const reelScenes=studies.map(study=>study.id)
export const shotSeconds=8
export function reelFrame(time){
  const shot=Math.floor(time/shotSeconds)%reelScenes.length
  const local=time%shotSeconds
  const id=reelScenes[shot]
  // Leave six frames of the opening pose across the splice. Cornell's
  // drawing is live geometry, so switch the scene itself at this cut.
  if(shot===reelScenes.length-1&&local>=shotSeconds-.25){
    return {id:reelScenes[0],local:0,frame:cornellFrame()}
  }
  const frame=shot===0?cornellFrame():
    wipe('watercolor','reference',ease(local,1.3,3.65))
  return {id,local,frame}
}

export function makeRecording({frame,comparison,image,study,aspect,settings,begin,changed,manual}){
  let view=wipe('watercolor','reference',1)
  let active=false
  function apply(next){
    if(!active){
      begin()
      active=true
      frame.style.setProperty('--aspect',aspect)
      frame.classList.add('recording')
    }
    if(study.ref&&image.getAttribute('src')!==study.ref){
      image.src=study.ref
      image.alt=study.title+' reference'
    }
    view=next
    settings.clay=view.clay
    settings.drawing=study.ref?0:view.reference
    comparison.hidden=!study.ref||!view.reference
    comparison.classList.toggle('right',view.reference<0)
    comparison.style.setProperty('--visible',Math.abs(view.reference)*100+'%')
    frame.style.setProperty('--seam',view.x*100+'%')
    frame.classList.toggle('wiping',view.x>0&&view.x<1)
  }
  function adjust(layer,value){
    manual()
    controls.loop=false
    apply(scrub(view,layer,value))
    changed()
  }
  const controls={
    loop:false,seconds:study.live?.loopSeconds??12,
    get active(){return active},
    get reference(){return Math.round(100*Math.abs(view.reference))},
    set reference(v){adjust('reference',v)},
    get watercolor(){return Math.round(100*Math.abs(view.watercolor))},
    set watercolor(v){adjust('watercolor',v)},
    get clay(){return Math.round(100*Math.abs(view.clay))},
    set clay(v){adjust('clay',v)},
    apply,
    tick(t){
      if(controls.loop)apply(loopFrame(t,controls.seconds,study.id==='cornell'))
    },
    exit(){
      if(!active)return
      active=controls.loop=false
      view=wipe('watercolor','reference',1)
      settings.clay=settings.drawing=0
      comparison.hidden=true
      comparison.classList.remove('right')
      frame.classList.remove('recording','wiping')
      changed()
    }
  }
  return controls
}
