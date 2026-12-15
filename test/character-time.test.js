import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { characterTime,defaultCharacterTiming,createPlayback,exposureAt,rhythms } from '../src/character-time.js'

const split={cardOrbit:true,animationRhythm:'threes',cardRhythm:'fours',cameraRedraw:true,refresh24:true}

test('facial strokes and gaze read the held view when a pose lands between two camera samples',()=>{
  const camera=new PerspectiveCamera(),clock=createPlayback()
  clock.sample(0,split,{camera})
  camera.rotation.y=.2
  const pose=clock.sample(3/24,split,{camera,moved:true})
  assert(pose.update&&!pose.redraw)
  assert.equal(pose.view.rotation.y,0)
  const turn=clock.sample(4/24,split,{camera})
  assert.equal(turn.time,pose.time)
  assert(turn.view.quaternion.equals(camera.quaternion))
  camera.rotation.y=.28
  clock.sample(5/24,split,{camera,moved:true})
  camera.rotation.y=.2
  const same=clock.sample(8/24,split,{camera,moved:true})
  assert.equal(same.ink,turn.ink)
  assert(!clock.pending)
})

test('free orbit can repaint on fours while every object rotates smoothly',()=>{
  const camera=new PerspectiveCamera(),clock=createPlayback()
  const settings={...split,cardOrbit:false}
  let last
  for(let f=0;f<=12;f++){
    camera.position.x=f
    const d=clock.sample(f/24,settings,{camera,moved:true})
    assert.equal(d.view,camera)
    assert(d.present)
    if(last)assert.equal(last.wash.base!==d.wash.base,f%4===0)
    last=d
  }
})

test('during a drag the set follows every move, actors pose on threes and the entire drawing repaints on fours',()=>{
  const clock=createPlayback(),camera=new PerspectiveCamera()
  let previous
  for(let frame=0;frame<=24;frame++){
    camera.rotation.y=frame*.03
    const now=frame/24,pose=Math.floor(frame/3)*3/24
    const d=clock.sample(now,split,{camera,moved:frame>0})
    assert(d.present,'the room must follow the live camera')
    assert.equal(d.time,pose)
    assert.deepEqual(characterTime(now,split),{body:pose,eyes:pose,hand:pose})
    assert.equal(d.redraw,frame%4===0)
    if(previous)assert.equal(d.ink!==previous.ink,frame%4===0)
    assert.deepEqual(d.wash,{cel:d.ink,base:d.ink,motion:d.ink})
    previous=d
  }
})

test('idle poses keep their ink and wash until the 24-frame sheet refresh',()=>{
  const clock=createPlayback(),camera=new PerspectiveCamera()
  for(let frame=0;frame<=48;frame++){
    const d=clock.sample(frame/24,split,{camera})
    const stamp=Math.floor(frame/24)
    assert.equal(d.time,Math.floor(frame/3)*3/24)
    if(frame%3===0)assert(d.present,'a pose change must reach the renderer')
    assert.equal(d.ink,stamp)
    assert.deepEqual(d.wash,{cel:stamp,base:stamp,motion:stamp})
  }
})

test('a short drag while paused settles on the next fourth frame without advancing the pose',()=>{
  const clock=createPlayback(),camera=new PerspectiveCamera()
  const sample=(frame,moved=false)=>clock.sample(3/24,split,{camera,moved,viewSeconds:frame/24})
  const first=sample(0)
  camera.position.x=1
  for(let frame=1;frame<4;frame++){
    const held=sample(frame,frame===1)
    assert(!held.redraw&&clock.pending)
    assert.equal(held.ink,first.ink)
    assert.deepEqual(held.wash,first.wash)
  }
  const next=sample(4)
  assert(next.present&&next.redraw&&!clock.pending)
  assert.equal(next.time,3/24)
  assert.notEqual(next.ink,first.ink)
  assert.deepEqual(next.wash,{cel:next.ink,base:next.ink,motion:next.ink})
})

test('on 24s every surface and ink share a stamp, independent of character rhythm and playback order',()=>{
  const camera=new PerspectiveCamera()
  for(const key of [null,...Object.keys(rhythms)]){
    const settings={cardOrbit:!!key,cardRhythm:key,cameraRedraw:!!key,refresh24:true}
    const clock=createPlayback()
    for(const frame of [0,1,2,3,4,8,23,24,25,72,47,48,0]){
      const now=frame/24
      const d=clock.sample(now,settings,{camera})
      const id=Math.floor(frame/24)
      assert.equal(d.ink,id)
      assert.deepEqual(d.wash,{base:id,cel:id,motion:id})
      assert.deepEqual(characterTime(now,settings),{body:d.time,eyes:d.time,hand:d.time})
    }
  }
})

test('with card orbit on threes a turn settles after three frames even while paused',()=>{
  const clock=createPlayback(),camera=new PerspectiveCamera()
  const settings={cardOrbit:true,cardRhythm:'threes',cameraRedraw:true,refresh24:false}
  const sample=(f,moved=false)=>clock.sample(0,settings,{camera,moved,viewSeconds:f/24})
  const first=sample(0)
  camera.position.x=2
  const held=sample(1,true)
  assert.equal(held.redraw,false)
  assert(held.present&&clock.pending)
  assert.equal(sample(2).ink,first.ink)
  const next=sample(3)
  assert(next.redraw&&!clock.pending)
  assert.notEqual(next.ink,first.ink)
  assert.equal(clock.sample(2,settings,{camera}).ink,next.ink)
  camera.zoom=2
  assert.notEqual(clock.sample(3,settings,{camera}).ink,next.ink)
})

test('camera changes add redraws without pushing the one-second boundary back',()=>{
  const clock=createPlayback(),camera=new PerspectiveCamera()
  const settings={cardOrbit:true,cameraRedraw:true,refresh24:true}
  const first=clock.sample(0,settings,{camera})
  camera.rotation.y=.12
  const turn=clock.sample(21/24,settings,{camera,moved:true})
  assert.notEqual(first.ink,turn.ink)
  assert.equal(clock.sample(23/24,settings,{camera}).ink,turn.ink)
  assert.notEqual(clock.sample(1,settings,{camera}).ink,turn.ink)
})

test('stuttering changes drawing durations while the clock keeps time',()=>{
  const frames=Array.from({length:13},(_,i)=>exposureAt(i/24,'stutter').time*24)
  assert.deepEqual(frames,[0,0,2,2,4,4,4,4,4,9,9,9,12])
  const clock=createPlayback()
  assert.equal(clock.sample(.5,{cardOrbit:true}).ink,4)
  assert.equal(clock.sample(.5,{inkRedraw:2}).ink,6)
})

test('head and eyes hold on twos, hand on threes, independently of playback order',()=>{
  for(let i=192;i>=0;i--){
    const t=characterTime(i/24,defaultCharacterTiming)
    assert.equal(t.body,Math.floor(i/2)*2/24)
    assert.equal(t.eyes,t.body)
    assert.equal(t.hand,Math.floor(i/3)*3/24)
  }
  const settings={headFrames:2,handFrames:2,eyeFrames:0}
  assert.deepEqual(characterTime(.1,settings),{body:2/24,hand:1/24,eyes:.1})
  assert.equal(characterTime(0,settings).hand,-1/24)
})
