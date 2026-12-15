struct Frame {
  view: mat4x4f,
  projection: mat4x4f,
  // width, height, clockTime, ink exposure
  screen: vec4f,
  // strategy, palette, reserved, scaleOnModel
  mode: vec4f,
  // wet, rough, coverage, viewAware
  style: vec4f,
  // xyz paperColor, w lineOnly
  paper: vec4f,
  // xyz keyLight, w shadeEdge
  key: vec4f,
  // xyz shadeTint, w shade
  shade: vec4f,
  // xyz keyTint, w spark
  glint: vec4f,
  // xyz fillLight, w fillEdge
  fill: vec4f,
  // xyz fillTint, w fillShade
  fillShade: vec4f,
  // xyz glintTint, w fillSpark
  fillGlint: vec4f,
  // 0..5 mask, 6 markCount, 7 orthographic
  blank: array<vec4f, 2>,
  holes: array<vec4f, 32>,
  holeIds: array<vec4f, 8>,
  // x overscan, y mesh wander in painting units, zw field scale and salt granulation
  optics: vec4f,
  // authored reserves, object-space jacket limit, world-space limit, space
  mask: vec4f,
  // Fixed pigment boundary in world coordinates, measured in frame heights
  plane: vec4f,
  fromLight: mat4x4f,
  // sequence, shadow load, depth bias and diffusion
  lighting: vec4f,
  // follow surfaces, patch scale, vignette, broad background wash
  flow: vec4f,
  // Cornell only. Inverse transforms, local half extents & sphere radius.
  inverseBody: array<mat4x4f,3>,
  bounds: array<vec4f,3>,
  // emitter size, power, bounce, world-space wash lift
  room: vec4f,
  // Stamp, longitudinal and transverse frequencies, pigment contrast.
  brush: vec4f,
  // Spatial cut (0 off, 1 open, 2 sealed), height, roughness, shaped edge.
  clip: vec4f,
  edge: array<vec4f,4>,
  // Drying band strength and bristle contrast.
  filbert: vec2f,
  leftCut: f32,
  penShift: f32,
  heldProjection: mat4x4f,
}
struct Draw {
  model: mat4x4f,
  normalView: mat4x4f,
  // xyz base, w encoded overlap pressure
  base: vec4f,
  // xyz dark, w region
  dark: vec4f,
  // xyz bright, w spec
  bright: vec4f,
  // seed, unink, geometryId, stroke(1 if ink, 0 otherwise)
  info: vec4f,
  reserve: vec4f,
  // skinned, morph, sprite (1) or negative wash ID / nib flag, opacity or layer shift
  params: vec4f,
  accent: vec4f,
  reflected: vec4f,
  clipFromWorld: mat4x4f,
  padding: array<vec4f,2>,
  // Optional pigment for a signed final glaze. Negative strength uses
  // the default undertone channel before the first coat.
  glaze: vec4f,
  view: mat4x4f,
  // Pivot offset in NDC, eye depth change, and image scale (zero for live).
  card: vec4f,
}
struct Vertex {
  @builtin(position) pos: vec4f,
  @location(0) N: vec3f,
  @location(1) view: vec3f,
  @location(2) rest: vec3f,
  @location(3) axis: vec3f,
  @location(4) world: vec3f,
  @location(5) forward: vec3f,
  @location(6) uv: vec2f,
  @location(7) anchor: vec4f,
  @location(8) undertone: f32,
  @location(9) layers: vec3f,
  @location(10) @interpolate(flat) span: f32,
  @location(11) @interpolate(flat) center: vec3f,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var washMap: texture_2d<f32>;
@group(0) @binding(2) var washSampler: sampler;
@group(0) @binding(3) var pigmentMap: texture_2d<f32>;
@group(1) @binding(0) var<uniform> draw: Draw;
@group(1) @binding(1) var<storage,read> bones: array<mat4x4f>;
