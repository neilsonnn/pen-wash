// Keep the drawing controls alive when a scene replaces its lil-gui settings.
export function makePicker(gui,ui){
  const tools=document.querySelector('#tools')
  const picker=tools.querySelector('#picker')
  const choices=tools.querySelectorAll('[data-scene]')
  const slider=tools.querySelector('#reveal')
  const turnaround=tools.querySelector('#turnaround')
  const settings=tools.querySelector('#settings')
  gui.domElement.id='studio'
  for(const button of choices){
    button.onclick=()=>{ui.scene=button.dataset.scene}
  }
  turnaround.onclick=ui.toggleTurnaround
  tools.querySelector('#reset-view').onclick=ui.resetCamera
  slider.oninput=()=>{ui.split=slider.valueAsNumber}
  function panel(open){
    gui.show(open)
    settings.setAttribute('aria-expanded',String(open))
    if(!open&&gui.domElement.contains(document.activeElement))settings.focus()
  }
  function show(visible){
    if(!visible)panel(false)
    if(!visible&&tools.contains(document.activeElement))document.querySelector('#art').focus({preventScroll:true})
    tools.hidden=!visible
  }
  function togglePanel(){
    show(true)
    panel(settings.getAttribute('aria-expanded')!=='true')
  }
  function setSplit(value){
    if(slider.valueAsNumber!==value)slider.value=value
    slider.setAttribute('aria-valuetext',value+'%')
    slider.parentElement.style.setProperty('--reveal',value+'%')
  }
  settings.onclick=togglePanel
  panel(false)
  show(true)
  return {
    show,togglePanel,setSplit,
    toggle:()=>show(tools.hidden),
    get hidden(){return tools.hidden},
    get expanded(){return settings.getAttribute('aria-expanded')==='true'},
    refresh(study,style){
      settings.title='Settings (S)'
      for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.scene===study.id))
      picker.classList.toggle('linework',!study.ref)
      const bg=study.live.scene.background
      const dark=style.dark??(bg?.isColor&&Math.max(bg.r,bg.g,bg.b)<.18)
      tools.classList.toggle('dark',!!dark&&!style.topology&&!style.lineOnly)
      slider.setAttribute('aria-label',study.ref?'Reference':'Linework')
      turnaround.hidden=!ui.canTurn
      turnaround.setAttribute('aria-pressed',String(ui.turning))
      setSplit(ui.split)
    }
  }
}
