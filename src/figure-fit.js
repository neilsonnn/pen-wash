export function sameMeasurements(previous,next){
  if(!previous)return false
  const keys=Object.keys(next)
  return keys.length===Object.keys(previous).length && keys.every(k=>previous[k]===next[k])
}

// Keep the order of the figures and their mesh batches stable across fits.
// Camera-dependent ink is rebuilt separately and has no paint to transfer.
export function replaceFigures(parent,figures,marks=[]){
  const retire=new Set(),remap=new Map()
  for(const old of parent.children)old.traverse(o=>{if(o.isMesh)retire.add(o.geometry)})
  function batches(figure){
    const meshes=[]
    figure.traverse(o=>{
      if(o.isMesh && !o.name.startsWith('View ink /'))meshes.push(o)
    })
    return meshes
  }
  figures.forEach((figure,i)=>{
    figure.traverse(o=>{if(o.isMesh)retire.delete(o.geometry)})
    const previous=parent.children[i]
    if(!previous)return
    figure.visible=previous.visible
    const before=batches(previous),after=batches(figure)
    for(let k=0;k<Math.min(before.length,after.length);k++){
      // Keep each panel's brush pickup when a fit replaces the Three meshes.
      after[k].userData.washSlot=before[k].userData.washSlot??Math.abs(before[k].id-parent.id)
      remap.set(before[k].geometry.id,after[k].geometry.id)
    }
  })
  for(const mark of marks)if(remap.has(mark.geometry))mark.geometry=remap.get(mark.geometry)
  parent.clear()
  parent.add(...figures)
  for(const geometry of retire)geometry.dispose()
}

export function fitMeasurements(sections,values={}) {
  return Object.fromEntries(sections.flatMap(([,rows])=>rows.map(([key,,value,min,max])=>
    [key,Number.isFinite(values[key])?Math.min(max,Math.max(min,values[key])):value])))
}
