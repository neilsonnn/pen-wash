import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Vector2 } from 'three'
import { studies,initial } from './studies.js'
import { makeRenderer } from './renderer.js'
import { timelineFps } from './wash-cycle.js'
import { createPlayback, rhythms } from './character-time.js'
import { makeRecording,reelFrame,reelScenes } from './recording.js'
import { makeViews,makeTurnaround } from './views.js'
import { makeStudio } from './studio.js'
import { makePicker } from './picker.js'
import { viewLines } from './view-lines.js'
import { figureReserve,lift } from './reserve.js'
import GUI from 'three/addons/libs/lil-gui.module.min.js'
import { showGrabTrack } from './box-reel.js'
import { grabControls } from './box-controls.js'
import { makeBoxNotes } from './box-notes.js'
import './style.css'

const $=q=>document.querySelector(q)
const divider=$('#divider')
const query=new URLSearchParams(location.search)
const aspectOf=study=>study.aspect??1456/816
let referenceAspect,recording,reel=false
const art=$('#art'), compare=$('#comparison'), original=$('#original')
let renderer,current,settings,scene,orbit,refresh,views,gui,picker
let turnaround
let dirty=true,playing=true,lifting=false,portrait=false,failed=false
let cameraMoved=false,seeking=false,viewTime=0
let grab,reelGrab,notes,step=0,time=0,previous=0,split=50

// Commands shared by lil-gui and keyboard shortcuts. Model, lens and paint
// values are bound directly to the active scene's settings in the GUI.
const ui={
  get scene(){return current.id},
  set scene(id){selectStudy(id).catch(fail)},
  get playing(){return playing},
  set playing(active){playing=active;previous=0},
  get view(){return views.active},
  set view(i){frameView(i)},
  get portrait(){return portrait},
  set portrait(active){frameView(views.active,active)},
  get canTurn(){return views.list.length>0},
  get turning(){return !!turnaround},
  toggleTurnaround(){
    if(!ui.canTurn)return
    turnaround=turnaround?null:makeTurnaround(orbit)
    refresh()
  },
  get lifting(){return lifting},
  set lifting(active){
    if(active)settings.lineOnly=false
    setLifting(active)
    change()
  },
  get edge(){return !settings.vignette?0:settings.surfaces?2:1},
  set edge(mode){
    settings.vignette=mode?(settings.vignette||.28):0
    if(mode)settings.surfaces=mode===1?0:.89
    change()
  },
  get split(){return compare.hidden||recording?.active?0:split},
  set split(value){setCompare(value>0,value)},
  loop(enabled){
    reel=false
    if(!enabled){recording.exit();return}
    time=0
    ui.playing=true
    art.focus({preventScroll:true})
    recording.loop=true
    recording.tick(0)
    refresh()
  },
  reel(){startReel()},
  exitRecording(){
    if(reel)picker.show(true)
    reel=false
    recording.exit()
  },
  resetCamera,resetBodies,resetStudy,stepFrame
}

function fail(error) {
  if(failed)return
  failed=true
  console.error(error)
  const message=$('#loading')
  message.hidden=false
  message.setAttribute('role','alert')
  message.textContent=error.message||'WebGPU could not initialize.'
}

function change(){
  if(!settings)return
  if(recording?.active&&(settings.topology||settings.lineOnly))ui.exitRecording()
  if(settings.lineOnly || settings.marks.length>=32)setLifting(false)
  if(scene.refit && scene.refit(settings.shape,settings.marks)){
    scene.lines=viewLines(scene.scene,scene.camera)
  }
  renderer.apply(settings,current)
  notes?.refresh()
  refresh()
  dirty=true
}

function frameView(i,closeup=current.figureEdge!=null){
  turnaround=null
  // Frame the asset in its native lens, then make room for the width
  // of the head or body in narrow portrait windows.
  if(i&&!views.list[i-1][2])project(true)
  views.set(i,closeup,closeup?figureReserve(current):null)
  portrait=views.solo&&closeup
  project()
  refresh?.()
  dirty=true
}
function resetCamera(){
  grab?.end()
  scene.reset?.()
  frameView(0)
}

function project(native=false){
  const {width,height}=art.getBoundingClientRect()
  if(!width||!height)return
  const aspect=width/height
  const {camera}=scene
  // Fit the painting and the camera to the same inset, even before the wipe opens.
  const inset=.04*Math.min(width,height)
  const pageHeight=Math.min(height-2*inset,(width-2*inset)/referenceAspect)
  const fit=height/pageHeight
  const framed=current.ref&&!views?.solo
  const minWidth=views?.solo?Math.max(views.minAspect,portrait?.75:.53):scene.minAspect??1.16
  const scale=native?1:framed?fit:Math.max(1,minWidth/aspect)
  const span=current.span*scale
  if(camera.isOrthographicCamera){
    camera.left=-span*aspect/2
    camera.right=-camera.left
    camera.top=span/2
    camera.bottom=-camera.top
  }else{
    camera.fov=360/Math.PI*Math.atan(span/2)
    camera.aspect=aspect
  }
  camera.updateProjectionMatrix()
  if(native)return
  settings.penScale=1/scale
  compare.style.setProperty('--page-width',current.ref?pageHeight*referenceAspect+'px':'100%')
  compare.style.setProperty('--page-height',current.ref?pageHeight+'px':'100%')
  // Keep the lens's unit radius pinned to the original corners, including
  // when they fall well inside a phone or ultrawide display.
  settings.lensExtentSq=framed?
    fit*fit*(aspect*aspect+1)/(referenceAspect*referenceAspect+1):1
  dirty=true
}

function resize(){
  project()
  renderer.resize(art.clientWidth,art.clientHeight)
}

function prepareStudy(study){
  if(study.live)return
  study.live=study.create()
  const {scene,camera,target}=study.live
  const range=camera.isOrthographicCamera?1:camera.position.distanceTo(target)
  study.homeDistance=range
  study.span=camera.isOrthographicCamera?
    (camera.right-camera.left)/aspectOf(study):2/camera.projectionMatrix.elements[5]
  study.referencePlane={origin:target.clone(),height:study.span*range}
  study.live.lines=viewLines(scene,camera)
  study.live.clock=createPlayback()
  study.settings=initial(study)
  if(study.settings.cardOrbit!=null&&query.has('cards')){
    const rhythm=query.get('cards')
    study.settings.cardOrbit=rhythm!=='0'
    study.settings.cardLock=rhythm==='locked'
    if(Object.hasOwn(rhythms,rhythm))study.settings.cardRhythm=rhythm
  }
}

function switchStudy(study,fromReel=false) {
  if(!renderer||!study)return
  if(current===study){refresh();return}
  if(!fromReel&&reel)ui.exitRecording()
  if(orbit){
    recording.exit()
    compare.hidden=true
    settings.drawing=0
    endGrabTrack()
    grab?.dispose()
    notes?.dispose()
    grab=notes=null
    setLifting(false)
    resetCamera()
    orbit.dispose()
    refresh=null
  }
  const previous=settings
  current=study
  split=50
  // Decode behind the live scene so the first wipe already has its image.
  if(current.ref){
    original.src=current.ref
    original.alt=current.title+' reference'
    compare.style.setProperty('--paper',current.paper)
  }
  divider.setAttribute('aria-label',current.ref?'Reference width':'Linework width')
  referenceAspect=aspectOf(current)
  prepareStudy(current)
  settings=current.settings
  if(previous){
    settings.strategy=previous.strategy
    settings.redraw=previous.redraw
    for(const key of ['headFrames','handFrames','eyeFrames','inkRedraw'])settings[key]=previous[key]
    settings.repaintMotion=previous.repaintMotion
    settings.inkVariation=previous.inkVariation
    settings.linkPaper=previous.linkPaper
    if(previous.linkPaper){
      for(const k of ['vignette','surfaces','patchSize','torn','softness','keepInk','worldCut','slope','bottomCut','clipSpace','clipRoll','clipTilt','clipRough','clipModels','clipProfile'])settings[k]=previous[k]
    }
  }else{
    const edge=Number(query.get('edge'))
    if(edge>0&&edge<=1)settings.vignette=edge
  }
  scene=current.live
  // Enter each loop on its opening composition. A requested hold at
  // startup and the reel's own clock take precedence.
  if(!fromReel && scene.loopSeconds)time=0
  const box=!!scene.lab
  art.classList.toggle('boxStudy',box)
  portrait=false
  resize()
  art.setAttribute('aria-label',box?'Drag a solid to grab it. Scroll while holding for depth. Drag elsewhere to orbit.':'Drag to orbit the scene. Scroll to zoom. Double-click to reset.')
  if(!previous&&box){
    if(query.get('light')==='light')settings.dark=false
    if(query.has('unpaint'))settings.notes=false
  }
  orbit=new OrbitControls(scene.camera,art)
  // OrbitControls installs an inline "auto" cursor. The drawing surface
  // owns its pointer, grab and paint-lifting states.
  art.style.removeProperty('cursor')
  orbit.target.copy(scene.target)
  orbit.rotateSpeed=.4
  orbit.minZoom=.35
  orbit.maxZoom=5
  orbit.minDistance=orbit.getDistance()*.18
  orbit.maxDistance=orbit.getDistance()*2.1
  orbit.minPolarAngle=.25
  orbit.maxPolarAngle=Math.PI-.25
  if(box){
    orbit.minAzimuthAngle=-.655
    orbit.maxAzimuthAngle=.655
    orbit.minPolarAngle=1.09
    orbit.maxPolarAngle=1.91
    orbit.minDistance=3.85
    orbit.maxDistance=11.2
    orbit.rotateSpeed=.23
    grab=grabControls(art,scene,settings,orbit,()=>!reel&&!lifting)
    notes=makeBoxNotes(art,scene,settings,change)
    const start=scene
    scene.ready.then(()=>{if(scene===start)dirty=true},fail)
  }
  orbit.update()
  orbit.saveState()
  views=makeViews(scene,current.id,orbit)
  if(views.list.length)views.set(0)
  orbit.addEventListener('change',()=>{cameraMoved=true})
  orbit.addEventListener('start',stopTurnaround)
  orbit.enabled=!lifting
  recording=makeRecording({
    frame:$('#frame'),comparison:compare,image:original,study:current,aspect:referenceAspect,settings,
    begin(){
      if(lifting)setLifting(false)
      if(settings.topology||settings.lineOnly){
        settings.topology=settings.lineOnly=false
        change()
      }
      dirty=true
    },
    changed(){dirty=true;refresh?.()},
    manual(){reel=false}
  })
  const updateStudio=makeStudio(gui,settings,current,{scene,views,notes,ui,change,recording})
  refresh=()=>{
    picker.refresh(current,settings)
    updateStudio()
  }
  if(location.hash!=='#'+current.id)history.replaceState(null,'','#'+current.id)
  change()
}

function setLifting(active){
  if(active){
    grab?.end()
    setCompare(false)
  }
  lifting=active
  if(orbit)orbit.enabled=!active
  art.classList.toggle('lifting',active)
  refresh?.()
}
function setCompare(show,value=split||50){
  ui.exitRecording()
  if(show&&lifting)setLifting(false)
  if(!show&&document.activeElement===divider)art.focus({preventScroll:true})
  compare.hidden=!show
  moveDivider(value)
}
function resetStudy(){
  setLifting(false)
  setCompare(false)
  notes?.reset()
  resetBodies()
  const next=initial(current)
  // Preserve object identities bound to the lighting and fit controllers.
  for(const key of ['figure','environment','shape']){
    if(next[key])next[key]=Object.assign(settings[key],next[key])
  }
  Object.assign(settings,next)
  resetCamera()
  change()
}
function togglePlay(){
  ui.playing=!playing
  refresh()
}
function stopTurnaround(){
  if(turnaround){
    turnaround=null
    refresh()
  }
}
function resetBodies(){
  grab?.end()
  scene?.lab?.physics?.reset()
  dirty=true
}
function stepFrame(delta){
  if(scene?.lab)step=delta>0?1/timelineFps:0
  if(playing)togglePlay()
  time=Math.max(0,Math.round(time*timelineFps)+delta)/timelineFps
  seeking=true
}
art.addEventListener('dblclick',()=>{if(!lifting)resetCamera()})
function moveDivider(value){
  split=Math.min(100,Math.max(0,value))
  compare.style.setProperty('--offset',split/100-.5)
  divider.setAttribute('aria-valuenow',split)
  if(!current.ref){
    settings.drawing=ui.split/100
    dirty=true
  }
  picker.setSplit(ui.split)
}
// This narrow handle is a sibling of OrbitControls' event surface.
// The reference itself is transparent to mouse, touch and wheel events.
divider.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return
  divider.setPointerCapture(e.pointerId)
})
divider.addEventListener('pointermove',e=>{
  if(!divider.hasPointerCapture(e.pointerId))return
  const {left,width}=(current.ref?original:compare).getBoundingClientRect()
  moveDivider(Math.round((e.clientX-left)*100/width))
})
divider.addEventListener('lostpointercapture',()=>{if(!split)setCompare(false)})
divider.addEventListener('keydown',e=>{
  const step=e.shiftKey?10:1
  const value={ArrowLeft:split-step,ArrowRight:split+step,Home:0,End:100}[e.key]
  if(value==null)return
  e.stopPropagation()
  e.preventDefault()
  ui.split=Math.max(0,value)
})
art.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!lifting)return
  const {left,top,width,height}=art.getBoundingClientRect()
  const point=new Vector2(2*(e.clientX-left)/width-1,1-2*(e.clientY-top)/height)
  lift(scene,point,settings)
  change()
})

window.addEventListener('keydown',e=>{
  if(!scene||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.key==='Escape'){
    if(reel||recording.active){
      ui.exitRecording()
      picker.show(true)
    }
    else if(scene.lab?.physics?.held)grab.end()
    else if(lifting)setLifting(false)
    else if(picker.expanded)picker.togglePanel()
    else if(!compare.hidden)setCompare(false)
    else if(picker.hidden)picker.show(true)
    return
  }
  if(e.target.matches('input:not(#reveal),select,textarea'))return
  if(e.target.id==='reveal'&&e.key.startsWith('Arrow'))return
  const key=e.key.toLowerCase()
  if(['p','m','j','k'].includes(key)&&e.repeat)return
  const i=studies.indexOf(current)
  const controls={
    p:togglePlay,'0':resetCamera,f:picker.toggle,s:picker.togglePanel,h:picker.toggle,
    t:()=>{settings.topology=!settings.topology;change()},
    l:()=>{settings.lineOnly=!settings.lineOnly;change()},
    r:()=>{
      if(recording.active)ui.exitRecording()
      else if(notes){settings.notes=!settings.notes;change()}
      else setCompare(compare.hidden)
    },
    arrowleft:()=>switchStudy(studies[i<=0?studies.length-1:i-1]),
    arrowright:()=>switchStudy(studies[(i+1)%studies.length]),
    b:()=>{if(notes)resetBodies()},d:()=>{if(notes){settings.dark=!settings.dark;change()}},
    g:()=>{settings.vignette=settings.vignette?0:.28;change()},
    v:()=>frameView((views.active+1)%(views.list.length+1)),
    o:ui.toggleTurnaround,
    ',':()=>stepFrame(-1),'.':()=>stepFrame(1),
    '[':()=>{stopTurnaround();orbit.rotateLeft(Math.PI/12)},
    ']':()=>{stopTurnaround();orbit.rotateLeft(-Math.PI/12)},
  }
  if(controls[key]){e.preventDefault();controls[key]()}
  if(/^[1-9]$/.test(key))switchStudy(studies[Number(key)-1])
})

function endGrabTrack(){
  reelGrab?.dispose()
  reelGrab=null
}

function startReel(){
  endGrabTrack()
  resetCamera()
  time=0
  reel=true
  ui.playing=true
  art.focus({preventScroll:true})
  picker.show(false)
  for(const id of reelScenes){
    const study=studies.find(s=>s.id===id)
    prepareStudy(study)
    if(study.ref){
      const plate=new Image()
      plate.src=study.ref
      plate.decode().catch(fail)
    }
  }
}
function animate(now){
  if(failed)return
  const elapsed=previous?Math.min((now-previous)/1000,.1):0
  if(!lifting)turnaround?.(elapsed)
  if(playing&&!(reel&&scene.lab&&!scene.lab.physics))time+=elapsed
  previous=now
  if(!reel&&reelGrab)endGrabTrack()
  const held=!reel&&scene.lab?.physics?.held
  if(playing||dirty||held||cameraMoved||seeking||scene.clock.pending){
    let poseTime=scene.loopSeconds ? time%scene.loopSeconds : time
    if(reel){
      const shot=reelFrame(time)
      if(current.id!==shot.id)switchStudy(studies.find(s=>s.id===shot.id),true)
      recording.apply(shot.frame)
      poseTime=shot.local
    }else if(recording.loop){
      recording.tick(time)
      poseTime=time%recording.seconds
    }
    // While paused, continue the current orbit hold only during a drag
    // and its final settle. Switching to wall time would jump the angle.
    if(playing||dirty)viewTime=poseTime
    else if(cameraMoved||scene.clock.pending)viewTime+=elapsed
    const drawing=scene.clock.sample(poseTime,settings,{
      camera:scene.camera,force:dirty,moved:cameraMoved,viewSeconds:viewTime
    })
    // The reel hand follows the same held transform as its solid.
    if(reel&&scene.lab?.physics){
      reelGrab??=showGrabTrack(art,scene,settings)
      reelGrab.draw(drawing.time)
    }
    const inspectGrab=scene.lab&&!playing&&(held||step)
    if(drawing.update||inspectGrab){
      const dt=(playing||held)?elapsed:step
      scene.update(drawing.time,reel&&scene.lab?0:dt,settings,drawing.view,views.solo)
      scene.lines(undefined,drawing.view)
    }else if(playing&&!reel){
      // Rapier keeps integrating between poses. Picking and note anchors
      // continue to see the last displayed transform until the next pose.
      scene.lab?.physics?.step(elapsed,false)
    }
    step=0
    // Orthographic orbit zooms the lens. Perspective orbit dollies.
    const zoom=scene.camera.isOrthographicCamera?scene.camera.zoom:current.homeDistance/orbit.getDistance()
    if(drawing.present||inspectGrab){
      scene.beforeRender?.(scene.camera,settings)
      renderer.render(scene,drawing,settings,views.solo,zoom)
    }
    grab?.draw()
    notes?.draw()
    dirty=false
    cameraMoved=false
    seeking=false
  }
  requestAnimationFrame(animate)
}
async function selectStudy(id){
  const study=studies.find(s=>s.id===id)
  if(!study&&current===studies[0])history.replaceState(null,'','#'+current.id)
  switchStudy(study??studies[0])
}
async function start(){
  renderer=await makeRenderer($('#gpu'),fail)
  gui=new GUI({width:252})
  picker=makePicker(gui,ui)
  if(query.has('reel')){
    switchStudy(studies[0])
    startReel()
  }else{
    await selectStudy(location.hash.slice(1))
    const model=Number(query.get('turntable'))
    const seek=Number(query.get('t'))
    if(query.has('loop')){ui.loop(true);picker.show(false)}
    else{
      // A held pose and a moving camera can be inspected independently.
      if(query.has('t')&&Number.isFinite(seek)&&seek>=0&&!scene.lab){
        time=Math.round(seek*timelineFps)/timelineFps
        ui.playing=false
        refresh()
      }
      if(Number.isInteger(model)&&views.list[model-1]?.length===2){
        frameView(model,true)
        if(query.get('clay')==='1')recording.clay=100
        ui.toggleTurnaround()
      }
    }
  }
  window.addEventListener('hashchange',()=>selectStudy(location.hash.slice(1)).catch(fail))
  document.addEventListener('visibilitychange',()=>{previous=0;dirty=true})
  new ResizeObserver(resize).observe(art)
  if(!failed)$('#loading').hidden=true
  document.body.classList.add('ready')
  // Use the same clock for every frame. The first RAF timestamp can
  // precede performance.now() when WebGPU finishes loading mid-frame.
  requestAnimationFrame(animate)
}
start().catch(fail)
