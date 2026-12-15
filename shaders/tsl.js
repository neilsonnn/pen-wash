// Build-time TSL only. These pure fragment functions take material and camera
// parameters from the shared draw bindings, so they need no renderer or GPU.
import { WGSLNodeBuilder } from 'three/webgpu'
import { Fn, If, abs, dot, mix, sin, smoothstep, uint, vec3 } from 'three/tsl'

const washGrade = Fn(([color, palette]) => {
  const luma = dot(color, vec3(.26, .58, .16))
  const middle = sin(luma.mul(3.14))
  const result = color.toVar()
  If(palette.equal(uint(1)), () => {
    const blue = mix(vec3(.045, .086, .18), vec3(.81, .97, 1), luma)
    result.assign(mix(color, blue.add(vec3(-.12, .05, .03).mul(middle)), .63))
  }).ElseIf(palette.equal(uint(2)), () => {
    const plum = mix(vec3(.135, .068, .18), vec3(1, .87, .68), luma)
    result.assign(mix(color, plum.add(vec3(.15, -.07, .02).mul(middle)), .61))
  }).ElseIf(palette.equal(uint(3)), () => {
    result.assign(mix(vec3(.077, .072, .1), vec3(.98, .96, .91), luma))
  })
  return result
}).setLayout({
  name: 'washGrade', type: 'vec3',
  inputs: [{name:'color', type:'vec3'}, {name:'palette', type:'uint'}]
})

// Signed deviation from the local paint load. The paper shows through
// thin paint, diluting the hue. Denser pigment absorbs more light, with
// greater separation between its strong and weak color channels.
const pigmentLoad = Fn(([color, paper, load]) => {
  const luma = dot(color, vec3(.25,.64,.11))
  const pool = load.max(0)
  const thin = load.negate().max(0)
  const chroma = color.sub(luma)
  const stain = color.add(chroma.mul(pool.mul(.45).sub(thin.mul(.31))))
  const absorb = pool.mul(.30).oneMinus()
  const lift = thin.mul(luma.mul(.08).add(.235))
  return mix(stain.mul(absorb), paper, lift)
}).setLayout({
  name:'pigmentLoad', type:'vec3',
  inputs:[{name:'color', type:'vec3'}, {name:'paper', type:'vec3'}, {name:'load', type:'float'}]
})

// Each pose carries its own forward vector. Flatten the front light, draw a
// harder terminator in profile, then widen the shadow behind the ear.
// Return the primary shadow, secondary wash and rim multiplier together.
const washTerminator = Fn(([normal, front, view, region, light, threshold, key]) => {
  const facing = dot(front, view).toConst('facing')
  const profile = smoothstep(.09, .74, abs(facing)).oneMinus().toConst('profile')
  const behind = smoothstep(-.76, -.18, facing).oneMinus().toConst('behind')
  const tone = light.toVar('tone')
  const edge = threshold.toVar('edge')
  If(region.equal(uint(0)), () => {
    const cheek = dot(normal, front).mul(.62).add(normal.y.mul(.29)).add(light.mul(.23))
    tone.assign(mix(light, cheek, profile.mul(key).mul(.73)))
    const face = smoothstep(.45, .9, facing)
    edge.addAssign(profile.mul(.11).add(behind.mul(.09)).sub(face.mul(.19)).mul(key))
  }).ElseIf(region.lessThanEqual(uint(2)), () => {
    edge.addAssign(behind.mul(.15).sub(profile.mul(.095)).add(normal.y.mul(.06)).mul(key))
  })
  const shadow = smoothstep(edge.sub(.042), edge.add(.042), tone).oneMinus()
  const secondary = smoothstep(edge.sub(.39), edge.sub(.31), tone).oneMinus()
  const rim = profile.mul(.48).sub(behind.mul(.33)).mul(key).add(1)
  return vec3(shadow, secondary, rim.mul(smoothstep(-.18, .45, tone)))
}).setLayout({
  name: 'washTerminator', type: 'vec3',
  inputs: [
    {name:'normal', type:'vec3'}, {name:'front', type:'vec3'}, {name:'view', type:'vec3'},
    {name:'region', type:'uint'}, {name:'light', type:'float'}, {name:'threshold', type:'float'},
    {name:'key', type:'float'}
  ]
})

export function compileWash() {
  const builder = new WGSLNodeBuilder(null, {debug: {diagnostics: {keywords: true}}})
  builder.setShaderStage('fragment')
  return [washGrade, washTerminator, pigmentLoad].map(fn => builder.buildFunctionCode(fn.shaderNode)).join('\n')
}
