// One tile shared by every deposit in the exposure. Each pigment samples
// its own part of the tile. The paper and the pen never read it.
@group(0) @binding(0) var<uniform> recipe: vec2u;
@group(0) @binding(1) var wash: texture_storage_2d<rgba8unorm, write>;

fn random4(keys: vec4u) -> vec4f {
  var v = keys + recipe.x * 0x9e3779b9u;
  v = (v ^ (v >> vec4u(16))) * 0x7feb352du;
  v = (v ^ (v >> vec4u(15))) * 0x846ca68bu;
  return vec4f(v ^ (v >> vec4u(16))) * (2.0 / 4294967296.0) - 1.0;
}

// Smooth periodic noise. Wrap the lattice before hashing so warped pools
// meet cleanly on the opposite side, even across a triplanar projection.
fn field(uv: vec2f, cells: u32) -> f32 {
  let p = fract(uv) * f32(cells);
  let corners = (vec4u(floor(p).xyxy) + vec4u(0,0,1,1)) & vec4u(cells - 1u);
  let key = corners.xzxz + corners.yyww * cells + cells * cells;
  let v = random4(key);
  let t = smoothstep(vec2f(0.), vec2f(1.), fract(p));
  let row = mix(v.xy, v.zw, t.y);
  return mix(row.x, row.y, t.x);
}

// The four nearest grid corners each carry one curved stroke. Constrain
// its reach to the adjacent cells and vary direction, taper and pressure.
fn strokes(uv: vec2f) -> f32 {
  let p = uv * 24.;
  var sum = 0.;
  for (var i = 0u; i < 4u; i++) {
    let corner = floor(p) + vec2f(f32(i & 1u), f32(i >> 1u));
    let cell = vec2u(corner) % vec2u(24);
    let key = 4u * (cell.x + cell.y * 24u) + 0x800000u;
    let pen = random4(key + vec4u(0,1,2,3));
    let d = p - corner - pen.xy * .20;
    let axis = normalize(pen.zw + vec2f(.00001));
    let along = dot(d, axis) / (.60 + .12 * pen.y);
    let across = dot(d, vec2f(-axis.y, axis.x)) + .067 * along * along * pen.x;
    let width = (.145 + .060 * pen.x) * (1. - .26 * along);
    let edge = abs(across) / max(.01, width);
    let tip = 1. - smoothstep(.72, 1., abs(along));
    let bristle = .74 + .26 * sin(across * 113. + pen.y * 14. + along);
    sum += sign(pen.z) * tip * (1. - smoothstep(.57, 1., edge)) * bristle;
  }
  return sum * .28;
}

// Stamp a loaded brush. Bend a bundle of bristles along a common arc.
// Stagger rows to let one pull glaze the next. Each stamp runs out of
// water at a different point, with a ridge at the heel and split hairs
// at the end. Stay inside the two adjacent cells for a seamless tile.
fn pull(uv: vec2f, stamp: u32, tooth: f32) -> f32 {
  let p = uv * vec2f(6., 16.);
  let filbert = stamp==1u;
  let flat = stamp==2u;
  let dry = stamp==3u;
  var tone = 0.;
  for (var j=0u;j<2u;j++) {
    let row = floor(p.y)+f32(j);
    let stagger = fract(row*.375)*1.91;
    let x = p.x+stagger;
    for(var i=0u;i<2u;i++) {
      let column = floor(x)+f32(i);
      let k = u32(16.*(column%6.) + (row%16.))*8u + 0x140000u;
      let shape = random4(k+vec4u(0,1,2,3));
      let water = random4(k+vec4u(4,5,6,7));
      let t = (x-column-.094*shape.y)/(.78+.115*shape.x);
      let arch = (.125*shape.w*t+.17*shape.z)*t;
      let across = p.y-row+.103*water.z+arch;
      let breadth = (.523+.088*water.y)*(1.-.114*t);
      let u = across/breadth;
      let track = vec2f(water.x*.5+.012*t, u*.039+water.z);
      let split = field(track,128u)+.63*field(track,256u);
      let groove = .5*split+.38*field(track*vec2f(.18,1.),512u);
      let hair = groove+tooth*.52;
      let taper = select(.26,.036,flat);
      let end = abs(t)+u*u*taper + hair*select(.109,.27,dry);
      let side = abs(u)+.084*hair;
      let extent = max(end,side);
      let fill = 1.-smoothstep(select(.66,.84,flat),1.,extent);
      let settle = smoothstep(.63,.86,extent)*(1.-smoothstep(.87,1.,extent));
      // The soft, wet point drains gradually. Its fine tracks converge at
      // the end of the stroke and leave a small bead at the lower tip.
      let pressure = select(.26*water.x + .12*water.w - .057*t,
                             .14*water.x + .05*water.w - .024*t,filbert);
      // Split the wet point into soft groups of hairs. Vary their load
      // over a longer run than the paper tooth.
      var gaps = select(.098,.31,dry)*hair;
      if(filbert){
        gaps=.21*groove+.15*field(track,64u)+.031*tooth;
      }
      let bead = select(.078,.019+.072*smoothstep(.34,.92,t),filbert);
      tone += (pressure+gaps)*fill + bead*settle;
    }
  }
  return clamp(tone,-.5,.5);
}

@compute @workgroup_size(8, 8)
fn repaint(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(wash);
  let uv = (vec2f(id.xy) + .5) / vec2f(size);
  let fleck = field(uv, 256u);
  let grit = field(uv, 512u);
  let warp = vec2f(.026 * field(uv, 8u) + .009 * field(uv, 32u) + .003 * field(uv, 128u) + .001 * grit,
                   .019 * field(uv, 16u) + .006 * field(uv, 64u) + .002 * fleck);
  let q = uv + warp;
  let eddy = field(q, 64u);
  // Put most water in mid-sized pools. A single low-frequency stain
  // across an entire face would make its illumination pulse on each cel.
  let tide = .42 * field(q, 16u) + .30 * field(q, 32u) + .18 * eddy + .10 * field(q, 128u) + .026 * grit;
  let rim = abs(tide + .18);
  let pool = .31 * max(0., 1. - 18. * rim) - .106 * max(0., 1. - 4. * rim);
  let dust = random4((id.y * size.x + id.x) + vec4u(0x100000u,0x200000u,0x300000u,0x400000u));
  let flakes = (dust.x + dust.y) * .5;
  var stroke:f32;
  if(recipe.y==0u){
    stroke = strokes(uv + warp * .094);
  } else {
    stroke = pull(fract(uv+warp*vec2f(.043,.076)),recipe.y,grit*.52+flakes*.48);
  }

  // Same channel meanings as the fixed wash in paper.js.
  let body = .11 * field(uv, 8u) + .54 * tide + select(.31,.05,recipe.y>0u) * stroke;
  let bloom = .133 * eddy + .094 * field(q, 128u) + .098 * fleck + .078 * grit + .12 * flakes + pool;
  let granulation = .23 * grit + .118 * fleck + .294 * flakes;
  textureStore(wash, id.xy, .5 + vec4f(body, bloom, stroke, granulation));
}
