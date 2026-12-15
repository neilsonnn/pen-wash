// Color an existing mark with the wash under its nib. Work in the same
// display RGB as the paper. Blue felt picks up indigo, skin a warm umber,
// and an empty reserve leaves a neutral, slightly diluted charcoal.
fn penStain(base:vec3f, wet:vec3f, tint:f32) -> vec3f {
  let light=dot(wet,vec3f(.25,.63,.12));
  let hue=wet-light;
  let chroma=hue/(1.+2.4*abs(hue));
  let stain=base*(.61+.67*light)+.051*light+.51*chroma;
  return mix(base,clamp(stain,vec3f(.035),vec3f(.54)),tint);
}

fn hash(cell: vec2f) -> f32 {
  var h = fract(cell.xyx * vec3f(0.1031, 0.11369, 0.13787));
  h = h + vec3f(dot(h, h.yzx + vec3f(19.19)));
  return fract((h.x + h.y) * h.z);
}

fn noise(point: vec2f) -> f32 {
  let p = floor(point);
  let t = fract(point);
  let w = t*t*(vec2f(3.0) - 2.0*t);
  return mix(
    mix(hash(p), hash(p + vec2f(1.0,0.0)), w.x),
    mix(hash(p + vec2f(0.0,1.0)), hash(p + vec2f(1.0,1.0)), w.x), w.y
  );
}

// All distances are in pixels on the fitted 816-high drawing.
// Pressure and surface tooth stay on the page. Only a new drawing
// changes the lifts and the optional registration of the strokes.
struct Impression {
  offset:vec2f,
  returnPath:vec2f,
  flow:f32,
  echo:f32,
}

// Scatter short lifts across the page. Jitter both the point and the
// length of the taper. A centre can move .28 cells and its influence
// extends by at most .71, so just the four nearby corners can contribute.
fn liftDistance(cell:vec2f,delta:vec2f,reach:f32) -> f32 {
  var h=fract(cell.xyx*vec3f(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  let seed=fract((h.xxy+h.yzz)*h.zyx);
  let d=delta-.56*(seed.xy-.5);
  let r=reach*(.56+.84*seed.z);
  return dot(d,d)/(r*r);
}
fn penContact(p:vec2f,breaks:f32) -> f32 {
  if(breaks<=0.){return 1.;}
  let q=mat2x2f(.8,.6,-.6,.8)*p/(17.5-6.5*breaks);
  let cell=floor(q);
  let uv=fract(q);
  let reach=.5*sqrt(breaks);
  let x=vec2f(1.,0.);
  let a=min(liftDistance(cell,uv,reach),liftDistance(cell+x,uv-x,reach));
  let b=min(liftDistance(cell+x.yx,uv-x.yx,reach),liftDistance(cell+1.,uv-1.,reach));
  return smoothstep(.21,1.,sqrt(min(a,b)));
}

fn redraw(p:vec2f,cel:f32,rough:f32,variation:f32,breaks:f32,scrawl:f32) -> Impression {
  let shift=fract(vec2f(.75487767,.5698403)*cel);
  let chatter=vec2f(noise(p*.29),noise(p.yx*.32+31.))-.5;
  let roll=vec2f(noise(p*.048),noise(p.yx*.053+72.))-.5;
  let tooth=hash(floor(p*1.83))-.5;
  let pressure=noise(p*.067+vec2f(8.7,63.2))-.5;
  let skip=penContact(p+shift*683.,breaks);
  let offset=roll*(.44*rough+.68*scrawl)+rough*(.06*tooth+.21*chatter);
  let load=1.02+.47*variation*pressure+rough*(.34*roll.x+.13*tooth+.13*chatter.y);
  let echo=scrawl*scrawl*.24*smoothstep(.02,.44,pressure+.5*roll.y);
  return Impression(offset,vec2f(1.46,1.7)+roll*4.7+chatter,skip*load,min(.52,echo));
}
