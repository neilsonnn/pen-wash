// Vite prepends washGrade and washTerminator from shaders/tsl.js.
fn washDirection(v: vec3f) -> vec3f {
  return v * inverseSqrt(max(dot(v, v), 1e-16));
}

// The triplanar variant uses bind-pose coordinates. Its granulation stays on
// a sleeve through each pose, even when the camera rotates around the figure.
fn meshWash(input: Vertex, offset: vec2f, frequency: f32) -> vec4f {
  let axis = abs(washDirection(input.axis));
  let weights = axis * axis * axis * axis;
  let w = weights / max(dot(weights, vec3f(1.0)), 0.0001);
  let pavement = frame.lighting.x<0. && draw.dark.w==4.;
  let p = select(input.rest,input.world,pavement) * (frame.mode.w * frequency);
  return textureSampleLevel(pigmentMap, washSampler, p.yz + offset, 0.0) * w.x
       + textureSampleLevel(pigmentMap, washSampler, p.zx + offset, 0.0) * w.y
       + textureSampleLevel(pigmentMap, washSampler, p.xy + offset, 0.0) * w.z;
}
fn washLayer(input: Vertex, offset: vec2f, strategy: u32) -> vec4f {
  let frequency = select(1.,frame.brush.y,frame.brush.x==0.);
  if (strategy == 2u) {return meshWash(input,offset,frequency);}
  let uv = input.pos.xy * (frequency * 0.84 / frame.screen.y);
  return textureSampleLevel(pigmentMap, washSampler, uv + offset, 0.0);
}

// Blend three projections of the same brush in the rest pose. With
// side walls, hats and sleeves, the broad stroke runs around the form.
// In the screen experiments both axes instead live on the sheet.
fn rake(p:vec2f, bias:f32, off:vec2f) -> vec2f {
  let q=vec2f(p.x-bias*p.y,p.y+bias*p.x);
  return textureSampleLevel(pigmentMap,washSampler,q*frame.brush.yz+off,0.).ba-.5;
}
fn brushStroke(input:Vertex,off:vec2f, strategy:u32) -> f32 {
  if(strategy!=2u){
    return rake(input.pos.xy*(.84/frame.screen.y),.18,off).x;
  }
  let p=input.rest*frame.mode.w;
  let n=abs(input.axis);
  let weights=n*n*n*n;
  let w=weights/max(.0001,dot(weights,vec3f(1.)));
  return dot(w,vec3f(rake(p.zy,-.14,off).x,rake(p.xz,.27,off).x,rake(p.xy,-.18,off).x));
}

// A wet filbert moves from top to bottom. Paint each physical piece in
// its own local frame, including the cuts merged into one pigment batch.
// The changing exposure supplies fine hairs. A fixed, earlier deposit
// determines the height, spread and drying rate of the horizontal pools.
fn filbert(input:Vertex, off:vec2f, strategy:u32, marks:vec4f) -> vec4f {
  var p=vec3f(input.pos.x,-input.pos.y,0.)*(.84/frame.screen.y);
  var weights=vec3f(0.,0.,1.);
  var phase=off.x;
  var size=1.;
  if(strategy==2u){
    p=(input.rest-input.center)*frame.mode.w;
    let n=input.axis*input.axis;
    weights=n*n/max(dot(n,n),.0001);
    phase=fract(input.anchor.w+.39*off.x);
    size=mix(.62,1.15,smoothstep(.06,.71,input.span));
  }
  let hand=fract(phase*vec3f(3.71,7.29,11.37))-.5;
  let start=off+hand.xy;
  let tilt=.26*hand.x;
  let scale=frame.brush.y/size;
  // Vary the lateral drift per stroke group. Start on the upper face
  // along -Z and pull down -Y on both vertical faces of the form.
  let tracks=weights.x*rake(vec2f(-p.y,p.z),tilt,start)
            +weights.y*rake(vec2f(-p.z,p.x),tilt-.08,start.yx)
            +weights.z*rake(vec2f(-p.y,p.x),tilt+.03,start);
  let value=dot(draw.base.rgb,vec3f(.25,.62,.13));
  let grain=frame.filbert.y*tracks.x*(1.-.58*weights.y)*mix(.78,1.,smoothstep(.17,.34,value));
  // A loaded brush leaves a broad, irregular front across its direction
  // of travel. Two oblique projections prevent parallel edges or seams
  // as a pool wraps the back and sides of a curved surface.
  let down=-p.y+tilt*p.x+(.16*hand.y+.055)*p.z;
  let wet=vec2f(.41*(p.x+.54*p.z),1.78*down)*scale+start;
  let deep=vec2f(.57*(p.z-.51*p.x),1.22*down)*scale+start.yx;
  let bed=textureSampleLevel(washMap,washSampler,deep,0.).rg-.5;
  let water=textureSampleLevel(washMap,washSampler,wet+bed*.092,0.).rg-.5;
  let level=.81*water.r+.52*bed.r+.13*water.g+.19*grain+.14*marks.g;
  let depth=smoothstep(-.24,.22,level)-.5;
  // Each surface dries to its own edge. A damp pass diffuses into
  // the neighboring fibers, a drier one leaves a sharper ridge.
  let dryness=hand.z+.5;
  let lip=1.-smoothstep(.0,mix(.14,.048,dryness),abs(level-.089));
  let settle=(lip-.19)*(.74+hand.z*.35+bed.g);
  let pool=frame.filbert.x*(.52*depth+.21*settle);
  return vec4f(pool+.49*grain,frame.filbert.x*(bed.r-water.r),grain,tracks.y);
}

// A broad first pass with a loaded brush. Use smaller pools to break
// the large wet fronts, then let a thin rim of pigment settle at the lip.
fn backwash(input:Vertex, offset:vec2f, marks:vec4f, base:vec3f) -> vec3f {
  // Reduce the stamp rate on uninterrupted runs of architecture.
  // Size is measured in bind space so distant slabs retain their washes.
  let extent=smoothstep(.72,3.8,input.span);
  let scale=1./(1.+extent*1.9);
  let pools=meshWash(input,offset.yx+.36,.48*scale)-.5;
  let warp=pools.rg*.071+marks.bg*.009;
  let broad=meshWash(input,offset+warp,.169*scale)-.5;
  let level=broad.r+.48*pools.r+.31*broad.b+.19*marks.g;
  let edge=abs(level+.044);
  let rim=1.-smoothstep(.001,.024,edge);
  let dry=smoothstep(-.034,.146,level);
  let tide=clamp(level*1.48+(dry-.42)*.40+.40*broad.g-.13*rim,-.84,.87);
  // A little light through the paper separates the cool and warm blooms,
  // even within very dark ink-blue panels.
  let dye=base*.21+mix(vec3f(.082,.067,.046),vec3f(.037,.061,.109),
                       saturate(.5+5.*(base.b-base.r)));
  return tide*dye+vec3f(.029,.009,-.022)*pools.g;
}

struct Deposit {
  @location(0) pigment: vec4f,
  @location(1) flow: vec4f,
}

// A stable front on each piece of the model. Large petals follow the cut
// of the object, while small pigment beads break up the edge. Sample the
// unposed 3D surface, independently of screen-space wash and exposure cel.
fn capillary(input:Vertex) -> vec2f {
  let scale=vec3f(length(draw.model[0].xyz),length(draw.model[1].xyz),length(draw.model[2].xyz));
  let p=input.rest*scale*(frame.optics.z/frame.flow.y);
  let seed=input.anchor.w;
  let q=p*vec3f(1.9,1.35,1.8)+seed*vec3f(5.1,9.3,2.7);
  let folds=sin(q.yzx*7.2+.58*sin(17.*q.xyz+q.zxy));
  let weights=abs(washDirection(input.axis));
  let xyz=weights*weights;
  let stain=textureSampleLevel(washMap,washSampler,q.yz,0.).rg*xyz.x
          + textureSampleLevel(washMap,washSampler,q.zx,0.).rg*xyz.y
          + textureSampleLevel(washMap,washSampler,q.xy,0.).rg*xyz.z-.5;
  let drift=dot(folds,vec3f(.18,.34,.21));
  return vec2f(drift+dot(stain,vec2f(.89,.26)),seed-.5);
}

// Pull the wet boundary toward the projected centre of this physical
// piece. Limit the reach on long walls and pieces crossing the near plane.
// Each patch has a distinct onset and rate as it travels through the frame.
fn edgeFlow(input:Vertex,field:vec2f) -> vec2f {
  let ndc=abs((2.*input.pos.xy/frame.screen.xy-1.)*frame.optics.x);
  let origin=abs(input.anchor.xy/max(.0001,input.anchor.z));
  let delta=clamp(max(origin.x,origin.y)-max(ndc.x,ndc.y),-.24,.24);
  let drag=.61*delta*smoothstep(0.,.8,input.anchor.z);
  let shift=drag+field.y*.32+field.x*.14;
  let speed=.5+.44*sin(input.anchor.w*19.27+2.2);
  return vec2f(.5+shift,speed);
}

@fragment
fn wash(input: Vertex) -> Deposit {

  let distanceToCut=cutDistance(input);
  // Reserve a narrow band in the depth guide around the cut. Otherwise
  // the discontinuity against whatever lies behind it would get a nib.
  let cutLip=distanceToCut<=2.25*fwidth(distanceToCut)+.00075;
  if(distanceToCut<0.){
    // A portrait on bare paper can keep the front surface's depth.
    // From below, this hides the inside of the bust and the far seams.
    // Zero nib pressure, coverage and surface alpha leave just the sheet.
    if(frame.clip.x==2.){
      return Deposit(vec4f(frame.paper.rgb,0.),vec4f(.5,.5,0.,0.));
    }
    discard;
  }
  let region = u32(draw.dark.w);
  let environment = region >= 4u;
  let light = select(frame.key, frame.fill, environment);
  let shade = select(frame.shade, frame.fillShade, environment);
  let glint = select(frame.glint, frame.fillGlint, environment);
  let V = select(washDirection(input.view), vec3f(0.0, 0.0, 1.0), frame.blank[1].w > 0.5);
  let N = washDirection(select(input.N, -input.N, dot(input.N, V) < 0.0));

  // Bind the last painted exposure of this draw. Two instances of one
  // material sample different portions, stable across camera motion.
  let strategy = u32(frame.mode.x);
  // Give each piece its own brush pickup even when it shares a material,
  // skeleton, draw call and exposure texture with another piece.
  let soft=frame.brush.x==1.;
  let pickup=select(0.,input.anchor.w*9.47,soft && strategy==2u);
  let seed = draw.info.x + fract(max(-draw.params.z,0.)*.61803399)*43.21 + pickup;
  let off = select(fract(vec2f(0.443, 0.782) * seed), vec2f(0.0), strategy == 0u);
  let pool = washLayer(input, off, strategy);
  var scumble = pool;
  if (strategy != 0u) {
    let slip = fract(vec2f(0.3911, 0.6853) * seed + vec2f(.37, .61));
    scumble = washLayer(input, slip, strategy);
  }
  var marks = mix(pool, scumble, vec4f(0.09, 0.24, 0.16, 0.39)) - vec4f(0.5);
  // The filbert has its own directional projection below. Keep a second
  // crosswise copy of its tracks out of the light and shadow ramps.
  if(soft){marks.b=.57*marks.r;}
  let tooth = marks.g * 0.31 + marks.b * 0.22 + marks.a * 0.12;
  let rough = frame.style.y;
  let tone = dot(N, light.xyz) + rough * (tooth + marks.r * 0.22);
  let angleKey = select(frame.style.w, 0.0, environment);
  let bands = washTerminator(N, washDirection(input.forward), V, region, tone, light.w, angleKey);
  let shadow = bands.x;
  let secondary = bands.y;
  let lum = dot(draw.base.xyz, vec3f(0.25, 0.62, 0.13));
  let low = mix(draw.dark.xyz, shade.xyz * (0.17 + 0.83 * lum), 0.21);
  var col = mix(draw.base.xyz, low, saturate((shadow * 0.86 + secondary * 0.14) * shade.w));
  col *= 1.0 - min(0.36, max(0.0, shade.w - 1.0) * 0.42) * shadow;

  // A sculpted underwash follows the mesh through skinning. It changes
  // pigment only, leaving depth and the pen's silhouette guide untouched.
  if(draw.glaze.w<0.){col=mix(col,draw.dark.xyz,saturate(input.undertone));}
  if (draw.accent.w + draw.reflected.w > 0.) {
    // An anatomical stain under a second, broken-edged reflected wash.
    // Reflect the neighbouring pigment in the shadow without painting an
    // extra surface over it or letting the rim reach the contour guide.
    let stain=saturate(input.layers.x * draw.accent.w * (1.+.22*tooth));

    let edge=input.layers.z+draw.params.w+rough*(marks.g*.45+marks.r*.22);
    let front=smoothstep(-.29,.23,edge);
    col=mix(col,draw.accent.rgb,stain*(.09+.91*front));
    let wet=front*(1.-smoothstep(.23,.62,edge));
    let returnLight=.77+.23*saturate(dot(N,light.xyz)*.5+.5);
    let amount=saturate(input.layers.y*draw.reflected.w*returnLight);
    // Multiply by the reflected hue so the underlying planes remain legible.
    let reflected=col*(vec3f(.18)+.76*draw.reflected.rgb);
    col=mix(col,reflected,front*amount)*(1.-.075*wet*amount);
  }
  // A second brush can deposit colour or lift pigment towards paper.
  // This signed mask is in the same skinning chart as both earlier coats.
  if(draw.glaze.w>0.){
    let stain=select(frame.paper.rgb,draw.glaze.rgb,input.undertone>0.);
    let amount=abs(input.undertone)*draw.glaze.w*(1.+.19*tooth);
    col=mix(col,stain,saturate(amount));
  }
  let H = washDirection(V + light.xyz);
  let shine = dot(H, N) + rough * tooth * 0.45;
  let band = smoothstep(0.954, 0.974, shine + clamp(glint.w - 1.0, -0.6, 1.0) * 0.061);
  let rim = bands.z * smoothstep(0.77, 0.94, 1.0 - max(dot(N, V), 0.0) + tooth * rough);
  let broken = smoothstep(-0.21, 0.12, marks.b + marks.g * 0.7 + marks.a * 0.8);
  var dab = saturate((band * (0.41 + 0.59 * broken) + rim * 0.69) * glint.w * draw.bright.w);
  col = mix(col, mix(draw.bright.xyz, glint.xyz, 0.26), dab);

  var contact=1.;
  if (region == 5u) { col = draw.base.xyz; }
  else if (frame.lighting.x>=2.) {
    let room=roomLight(input,N,V,marks,region);
    col=room.rgb;
    contact=room.a;
  }
  else if (frame.lighting.y>0.) { col=castWash(col,input.world,marks,N,region); }

  let firstCoat=col;
  let pigment = dot(marks, vec4f(0.28, 0.25, 0.19, 0.12));
  let skip = smoothstep(0.185, 0.42, marks.a + marks.g * 0.31);
  let absorption = pigment * (0.38 + 0.34 * lum) + skip * (0.062 + 0.047 * lum);
  let stamped=frame.brush.x>0.;
  let variation=select(1.,.32,stamped);
  col += frame.style.x * variation * (vec3f(absorption) + vec3f(-0.046, 0.016, 0.076) * marks.r
                        + vec3f(0.062, -0.013, -0.035) * marks.b);
  if(region!=5u && frame.brush.w>0.) {
    var poolDepth=-pigment*1.46;
    var strands=vec2f(0.);
    if(soft) {
      let deposit=filbert(input,off,strategy,marks);
      strands=deposit.zw;
      let chroma=max(max(draw.base.r,draw.base.g),draw.base.b)-min(min(draw.base.r,draw.base.g),draw.base.b);
      let separation=smoothstep(.12,.53,chroma);
      poolDepth=deposit.x*(.76+.74*separation)-.38*marks.g;
      // Cooler particles travel further with the water. Retain some of
      // this hue shift on the darkest ribbons and the neutral cloth.
      col+=vec3f(-.031,.013,.079)*deposit.y*frame.brush.w*frame.style.x;
    } else if(stamped) {
      let sweep=brushStroke(input,off,strategy);
      // A faint earlier pass survives underneath the pulled wash.
      let toothLoad=.37*marks.g+.34*marks.a+.16*marks.r;
      let distanceToBlack=1.-smoothstep(.085,.39,lum);
      poolDepth=(1.2*sweep+.32*marks.b-toothLoad)*(1.+distanceToBlack*.28);
    }
    let strength=select(select(1.,.43,region==0u || region==1u),1.39,region==3u);
    let body=1.-smoothstep(.76,1.,lum);
    let amount=clamp(poolDepth*strength*body*frame.brush.w*frame.style.x,-.84,.84);
    col=pigmentLoad(col,frame.paper.rgb,amount);
    if(stamped && region==3u){
      let grain=select(vec3f(.058,.088,.18)*marks.a,
        vec3f(.38,.432,.48)*marks.a-.092*strands.x+.23*strands.y+.093*marks.g,soft);
      col+=grain*frame.style.x*frame.optics.w;
    }
  }
  if(region==4u && frame.flow.w>0. && input.span>.11) {
    let load=smoothstep(.11,.62,input.span)*(1.-lum*.5);
    let black=1.-smoothstep(.15,.34,lum);
    let big=smoothstep(.48,1.55,input.span);
    let shadowWash=black*big;
    let quiet=.43;
    col=mix(col,firstCoat,quiet*shadowWash);
    let broad=backwash(input,off,marks,draw.base.rgb);
    col+=frame.style.x*frame.flow.w*load*(1.-quiet*shadowWash*.7)*broad;
  }
  // Fine grains of suspended pigment separate from the broad stain.
  // Only painted skin and cloth take this layer. The paper stays untouched.
  if (frame.optics.w>0. && (region==0u || region==2u)) {
    var salt:f32;
    if(strategy==2u) {
      salt=meshWash(input,off,1.39).a-.5;
    } else {
      let uv=input.pos.xy*(1.04/frame.screen.y)+off;
      salt=textureSampleLevel(pigmentMap,washSampler,uv,0.).a-.5;
    }
    let crystal=.222*salt+.147*marks.a+.16*(smoothstep(.177,.427,salt)-.052);
    col+=frame.optics.w*frame.style.x*crystal*select(1.,1.47,soft && region==2u);
  }
  col = washGrade(saturate(col), u32(frame.mode.y));

  // Authored and interactive reserves use the same pre-skinning coordinate
  // system. Geometry IDs make edits follow every pose of a shared mesh.
  var hole = 0.0;
  let follow=frame.flow.x;
  var field=vec2f(0.);
  var edge=vec2f(.5);
  if(follow>0. && (frame.flow.z>0.||frame.room.w>0.||frame.plane.w>0.||frame.blank[1].z>0.||draw.info.w==2.||draw.reserve.w>0.)){
    field=capillary(input);
    if(frame.flow.z>0.){edge=edgeFlow(input,field);}
  }
  let spread=follow*(field.x*.057+field.y*.14);
  if (draw.reserve.w > 0.0 && frame.mask.x>0.5) {
    let ratio = distance(input.rest, draw.reserve.xyz) / draw.reserve.w;
    hole = 1.0 - smoothstep(0.96, 1.0, ratio + tooth * 0.17 + spread*3.);
  }
  if(draw.reserve.w<0.) {
    // Lift only the colour on the figure. A little dry grain from the
    // unposed surface keeps the boundary attached through camera moves.
    let height=(input.world.y-draw.reserve.x-input.world.z*draw.reserve.y)/draw.reserve.z;
    if(height<14.){
      let p=input.rest*frame.mode.w;
      let fibres=textureSampleLevel(washMap,washSampler,p.xz*2.7+p.y*.31,0.).rg-.5;
      let lip=height+dot(fibres,vec2f(18.,8.))+sin(p.x*48.+p.z*7.)*2.3;
      hole=1.-smoothstep(-1.9,1.1,lip);
    }
  }
  if(draw.info.w==2. && frame.mask.x>0.5) {
    // A sloping garment edge defined on the unposed jacket, or a fixed
    // cutting plane in the scene. Preserve depth, IDs and ink on both sides.
    let world=frame.mask.w>.5;
    let loc=select(input.rest,input.world,world);
    let plane=select(frame.mask.y,frame.mask.z,world);
    let rag=sin(loc.x*.031+loc.z*.015)*6.+sin(loc.x*.095+loc.z*.04)*2.6;
    let border=loc.y-plane-loc.x*.086+rag+spread*81.+marks.g*19.+marks.b*14.+tooth*17.;
    let lip=smoothstep(0.,3.,border)*(1.-smoothstep(3.,10.,border));
    col*=1.-lip*.16;
    hole=max(hole,1.-smoothstep(-1.,3.,border));
  }
  let count = min(u32(frame.blank[1].z), 32u);
  for (var i = 0u; i < count; i++) {
    let id=frame.holeIds[i / 4u][i % 4u];
    if (id<0. || id == draw.info.z) {
      let mark = frame.holes[i];
      let ratio = distance(select(input.rest,input.world,id<0.), mark.xyz) / max(mark.w, 1e-8);
      hole = max(hole, 1.0 - smoothstep(0.86, 1.0, ratio + tooth * 0.31 + spread*3.6));
    }
  }
  if (frame.plane.w>0.) {
    let dist=dot(input.world.xy,frame.plane.xy)-frame.plane.z;
    let reveal=dist+spread+marks.r*.027+marks.g*.019+marks.a*.009;
    hole=max(hole,1.-smoothstep(-.005,.006,reveal));
  }
  if(frame.room.w>0.){
    // A world-space wash front crosses seams and passes over moving bodies.
    // Smaller capillary pockets depend on each receiving surface.
    let p=input.world;
    let limit=mix(-3.2,.66,frame.room.w);
    let pool=leftEdge(p,washMap,washSampler,.73);
    let dist=p.x-limit-.09*p.z+pool+spread*1.8+.14*sin(3.3*p.y+1.8*p.z);
    let bare=1.-smoothstep(-.025,.025,dist);
    hole=max(hole,bare);
  }
  let blank = frame.blank[region / 4u][region % 4u];
  let missing = max(max(blank, draw.info.y*frame.mask.x), max(frame.paper.w, hole));
  // Leave coverage on the receiving surface. Glazes and light sprites
  // contribute pigment but never replace its mask or its wetting phase.
  let coverage=(1.-missing)*frame.style.z;
  // A completely lifted deposit also needs blank RGB. Bilinear filtering
  // otherwise pulls hidden jacket blue into the edge of the paper.
  col=mix(frame.paper.rgb,col,smoothstep(0.,.04,coverage));
  // Local overlap pressure also applies on painted surfaces, e.g. the
  // return of a sliding lid into the face. For a reserved garment the
  // light pressure belongs to the unpainted area alone.
  let reserved=draw.info.y>0. || draw.reserve.w>0. || draw.info.w==2.;
  var seam=mix(.5,draw.base.w,select(1.,frame.mask.x*max(draw.info.y,hole),reserved));
  // Without a paper vignette, RG can carry the smooth posed normal
  // for the clay pass. Octahedral packing also covers perspective silhouettes.
  if(frame.flow.z==0.){
    let oct=N.xy/max(dot(abs(N),vec3f(1.)),1e-6);
    let folded=(1.-abs(oct.yx))*select(vec2f(-1.),vec2f(1.),oct>=vec2f(0.));
    edge=.5+.5*select(oct,folded,N.z<0.);
  }
  // .25 still marks a cut. When the paper vignette is off, the upper
  // half of alpha can carry analytic contact in addition to the normal.
  // .375 tags anatomical surfaces for the optional contact glaze.
  // Include rigid head-mounted skin as well as the skinned body.
  let figure=(draw.params.x>.5 || region==0u) && frame.flow.z==0. && frame.lighting.x<2.;
  let wetEdge=select(select(1.,.5+.5*contact,frame.flow.z==0.),.375,figure);
  return Deposit(vec4f(saturate(col),seam),vec4f(edge,coverage,select(wetEdge,.25,cutLip)));
}

@group(2) @binding(3) var lightDepth:texture_depth_2d;
@group(2) @binding(4) var lightFilter:sampler_comparison;

// Cast a short, broken wash on the receiving surface. Pen marks are added
// later, so turning off the paint also removes shadow pigment.
fn castWash(c:vec3f,world:vec3f,marks:vec4f,normal:vec3f,region:u32)->vec3f {
  let lightClip=frame.fromLight*vec4f(world,1.);
  let uv=.5+vec2f(.5,-.5)*lightClip.xy/lightClip.w;
  let edge=max(abs(uv.x-.5),abs(uv.y-.5));
  let z=.5+.5*lightClip.z/lightClip.w;
  let weight=(1.-smoothstep(.38,.5,edge))*frame.lighting.y;
  var color=c;
  if(weight<=0.||z<0.||z>1.||lightClip.w<=0.){return color;}
  let delta=frame.lighting.w/1536.;
  let pos=uv+marks.bg*delta*2.;
  let compareZ=z-frame.lighting.z;
  let a=textureSampleCompareLevel(lightDepth,lightFilter,pos+delta*vec2f(.66,.48),compareZ);
  let b=textureSampleCompareLevel(lightDepth,lightFilter,pos+delta*vec2f(-.68,.66),compareZ);
  let d=textureSampleCompareLevel(lightDepth,lightFilter,pos+delta*vec2f(-.32,-.81),compareZ);
  let depth=1.-smoothstep(.13,.88,(a+b+d)/3.+marks.g*.23);
  let falloff=vec3f(.21,.31,.28);
  return color*(1.-falloff*depth*weight);
}
