import * as T from 'three'

export const regions = ['skin','hair','cloth','detail','set','light']
export const brush = { viewAware:{value:1} }
const materials=new Map()
const color=hex=>new T.Color(hex).convertLinearToSRGB()

// The surfaces are normal double-sided Three.js materials for the scene
// graph and the raycaster. Their pigment records feed the native wash pass.
export function paint(hex, options={}) {
  const key=JSON.stringify([hex,options])
  if(materials.has(key))return materials.get(key)
  const m=new T.MeshBasicMaterial({color:hex,side:T.DoubleSide})
  const base=color(hex)
  const {region='detail',shadow,highlight,spec=.24,unink=0,reserve=[0,0,0,0]}=options
  const seed=options.seed ?? (base.r*117.9+base.g*37.1+base.b*83.4)
  const dark=shadow!=null?color(shadow):base.clone().multiply(new T.Color(.67,.69,.79))
  const bright=highlight!=null?color(highlight):base.clone().lerp(color('#fff4eb'),.8)
  // Encode the pen pressure at an overlap, leaving room for the
  // hand-drawn stencil (0) and open paper (1) in the contour guide.
  const overlap=options.ink===false?0:.125+.375*T.MathUtils.clamp(options.seamInk??1,0,1)
  m.userData.ink=options.ink!==false
  m.name=region+' / '+hex
  m.userData.region=region
  m.userData.glaze=!!options.glaze
  if(options.water)m.userData.water=true
  m.userData.pigment=[...base,overlap,...dark,Math.max(0,regions.indexOf(region)),...bright,spec,seed,Number(unink),0,0,...reserve]
  materials.set(key,m)
  return m
}

export function ink(hex='#181520') {
  const key='ink'+hex
  if(!materials.has(key)){
    const m=new T.MeshBasicMaterial({color:hex,side:T.DoubleSide})
    m.name=key
    m.userData.pigment=[...color(hex),.024,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0]
    materials.set(key,m)
  }
  return materials.get(key)
}

function light(out,offset,source){
  const az=source.angle*Math.PI/180, el=source.elevation*Math.PI/180
  out.set([Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el),source.edge,
    ...color(source.tint),source.shade,...color(source.glint),source.spec],offset)
}

export function setPaint(out,settings,study) {
  brush.viewAware.value=Number(settings.viewAware)
  out.set([settings.strategy,settings.palette,0,study.scale,
    settings.wet,settings.rough,settings.coverage,brush.viewAware.value,
    ...color(study.paper),Number(settings.lineOnly)],36)
  light(out,48,settings.figure)
  light(out,60,settings.environment)
  out.set(regions.map(k=>Number(settings.blank.includes(k))),72)
  out[78]=settings.marks.length
  if(out.length>=248){
    const cut=settings.cut??0
    out.set([1,settings.warp??0,study.scale,settings.salt??0],240)
    out.set([Number(settings.authored??true),665+cut,-293+cut,Number(settings.world??false)],244)
  }
  if(out.length>=252){
    const angle=settings.slope*Math.PI/180
    const {height,origin}=study.referencePlane
    const x=Math.sin(angle)/height,y=Math.cos(angle)/height
    out.set([x,y,settings.worldCut-.5+origin.x*x+origin.y*y,Number(settings.worldCut>0)],248)
  }
  if(out.length>=276)out.set([settings.surfaces,settings.patchSize,settings.vignette,0],272)
  for(const [i,mark] of settings.marks.entries()){
    out.set(mark.spot,80+i*4)
    out[208+i]=mark.geometry
  }
}

// Author pigment coverage in bind space once, then choose colours for
// each performance without duplicating geometry. The third channel is a
// signed distance to the edge of the reflected wash, in brush-width units.
export function paintLayers(geometry,field) {
  const p=geometry.attributes.position
  const weights=new Float32Array(p.count*3)
  let glaze
  for(let i=0;i<p.count;i++){
    const [heat,reflection,edge,load]=field(p.getX(i),p.getY(i),p.getZ(i),i)
    weights[3*i]=heat
    weights[3*i+1]=reflection
    weights[3*i+2]=edge
    if(load!=null){
      glaze??=new Float32Array(p.count)
      glaze[i]=load
    }
  }
  geometry.setAttribute('paintLayers',new T.BufferAttribute(weights,3))
  if(glaze)geometry.setAttribute('undertone',new T.BufferAttribute(glaze,1))
}
// Optional fourth component of paintLayers. A positive load adds the
// tint, a negative load lifts paint. Set strength to zero on a dry copy.
export function glazeColor(mesh,tint,strength=1){
  mesh.userData.glaze=[...color(tint),strength]
}
export function layerColors(mesh,accent,strength,bounce,amount,shift=0) {
  const rgb=value=>value?.isMaterial?value.userData.pigment.slice(0,3):color(value).toArray()
  mesh.userData.layerShift=shift
  mesh.userData.layers=[...rgb(accent),strength,...rgb(bounce),amount]
}
