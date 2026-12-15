// A clipping edge is a physical cut through paint, depth and all ink.
// All frequencies and the sixteen optional offsets live in the cut frame.
fn edgeOffset(t:f32, heights:array<vec4f,4>) -> f32 {
  let x=clamp(t,0.,1.)*15.;
  let i=min(14u,u32(x));
  let a=heights[i/4u][i%4u];
  let b=heights[(i+1u)/4u][(i+1u)%4u];
  return mix(a,b,smoothstep(0.,1.,x-f32(i)));
}

// Fixed wash coordinates keep the same broken edge on the walls, floor,
// objects and pen. The two boundaries use different brush pickups.
fn leftEdge(p:vec3f, sheet:texture_2d<f32>, brush:sampler, offset:f32) -> f32 {
  let uv=p.yz*vec2f(.16,.19)+p.x*vec2f(.093,-.054)+offset;
  let tide=textureSampleLevel(sheet,brush,uv,0.).rg-.5;
  let hair=textureSampleLevel(sheet,brush,uv*6.4+tide*.03,0.).gba-.5;
  return dot(tide,vec2f(.78,.39))+dot(hair,vec3f(.17,.12,.09));
}

fn leftDistance(p:vec3f, amount:f32, sheet:texture_2d<f32>, brush:sampler) -> f32 {
  // Start well outside the room so the ink ground clears gradually
  // when the slider first leaves zero, even in a wide viewport.
  let edge=mix(-3.6,-.4,amount)-8.*(1.-smoothstep(0.,.42,amount));
  return p.x-.145*p.z-edge+leftEdge(p,sheet,brush,.19)*.39;
}
