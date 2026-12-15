let ready
export function loadRapier(){
  return ready??=import('@dimforge/rapier3d-compat').then(async R=>{
    await R.init()
    return R
  })
}
