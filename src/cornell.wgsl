// Project the live rigid solids into the square luminaire. For a box, clip
// the segment to all three slabs in object space. The sphere uses its chord.
// This works for airborne objects and arbitrarily rotated stacks too.
fn lightBlocked(p:vec3f,d:vec3f,h:vec4f)->f32 {
  if(h.w>0.) {
    let nearest=p+clamp(-dot(d,p)/max(.00001,dot(d,d)),0.,1.)*d;
    return 1.-smoothstep(h.w-.024,h.w+.024,length(nearest));
  }
  let v=1./select(d,vec3f(.00001),abs(d)<vec3f(.00001));
  let a=(-h.xyz-p)*v;
  let b=(h.xyz-p)*v;
  let near=min(a,b);
  let far=max(a,b);
  let start=max(.001,max(near.x,max(near.y,near.z)));
  let end=min(1.,min(far.x,min(far.y,far.z)));
  return smoothstep(-.004,.012,end-start);
}

fn roomLight(input:Vertex, N:vec3f, V:vec3f, marks:vec4f, region:u32) -> vec4f {
  let p=input.world;
  let n=(vec4f(N,0.)*frame.view).xyz;
  let eye=(vec4f(V,0.)*frame.view).xyz;
  let dark=frame.lighting.x>2.5;
  let wall=region==4u;
  let shade=select(frame.shade,frame.fillShade,wall);
  let glint=select(frame.glint,frame.fillGlint,wall);
  let key=select(frame.key,frame.fill,wall);
  let light=vec3f(0.,3.954,.08);
  let ray=light-p;
  let l=washDirection(ray);
  let h=washDirection(l+eye);
  let halfWidth=frame.room.x*select(.64,.29,dark);
  var clear=1.;
  var contact=1.;
  // The light samples follow a fixed pattern per occluder. Only the
  // broken paint at the shadow boundary follows the current exposure.
  for(var i=0;i<3;i++){
    let ext=frame.bounds[i];
    let m=frame.inverseBody[i];
    let point=(m*vec4f(p,1.)).xyz;
    let outside=abs(point)-ext.xyz;
    let dist=select(length(max(outside,vec3f(0.))),length(point)-ext.w,ext.w>0.);
    if(dist<.009){continue;}
    let toBody=(vec4f(-point,0.)*m).xyz;
    let weight=smoothstep(-.12,.59,dot(n,washDirection(toBody)));
    contact*=1.-weight*(.32*exp(-dist*9.)+.125*exp(-dist*2.6));
    let toLight=(m*vec4f(ray,0.)).xyz;
    let basisX=m[0].xyz*halfWidth;
    let basisZ=m[2].xyz*halfWidth;
    let shift=(marks.gb+marks.ar*.52)*frame.style.y*.43;
    var blocked=0.;
    for(var j=0;j<12;j++){
      let texel=fract(vec2f(.75488,.56984)*f32(j)+.5)*2.-1.+shift;
      blocked+=lightBlocked(point,toLight+basisX*texel.x+basisZ*texel.y,ext);
    }
    let value=blocked/12.;
    clear*=1.-mix(value,smoothstep(.33,.65,value+marks.r*.095),.52);
  }
  let visibility=1.-saturate((1.-clear)*frame.lighting.y);
  let red=exp(-max(.0,p.x+2.)*.81)*(.63-.37*n.x);
  let green=exp(-max(.0,2.-p.x)*.81)*(.63+.37*n.x);
  let bounce=vec3f(.41,.061,.018)*red+vec3f(.018,.26,.16)*green;
  let base=draw.base.rgb;
  let tooth=(marks.g*.15+marks.r*.12+marks.b*.084)*frame.style.y;
  let facing=dot(n,l);
  let lambert=max(facing,0.);
  let bands=washTerminator(N,washDirection(input.forward),V,region,facing+tooth,key.w,frame.style.w);
  let beam=select(1.,smoothstep(.12,.93,l.y+tooth*.4),dark);
  let lightLoad=frame.room.y*visibility*beam;
  let diffuse=(.56*lambert+.32*(1.-bands.x)+.12*(1.-bands.y))*(1.26-.16*length(ray));
  let lit=lightLoad*diffuse;
  let spill=frame.room.z*select(1.,.44,dark);
  let falloff=select(.49,.082,dark);
  let tint=shade.xyz*select(.21,.115,dark);
  let fill=vec3f(falloff)+tint+bounce*spill;
  let cool=mix(vec3f(.94),fill,saturate(shade.w)) * (1.-.51*max(0.,shade.w-1.));
  var lighting=cool+vec3f(1.,.96,.82)*lit*select(.50,.99,dark);
  // The front cut of the illustration board catches bounced light.
  let cut=wall&&n.z>.98&&p.z>1.96;
  if(cut){lighting=select(vec3f(1.,.97,.89),vec3f(.28,.31,.37),dark);}
  let corner=min(2.-abs(p.x),min(p.y,p.z+2.));
  let occlusion=mix(1.,contact,clamp(frame.lighting.y,0.,1.));
  let join=select(.0,.12*exp(-6.*max(.0,corner)),!wall);
  var color=base*lighting*occlusion*(1.-join);
  // Broken gouache glints and a second, much broader wet reflection.
  let gleam=dot(h,n)+tooth*.072;
  let rim=pow(1.-saturate(dot(n,eye)),3.)*bands.z;
  let spec=smoothstep(.968,.993,gleam)*.56+smoothstep(.985,.997,gleam)*.78;
  let power=glint.w*draw.bright.w;
  let shine=(spec+.26*rim+.21*smoothstep(.81,.967,gleam))*power*lightLoad;
  if(region==2u){
    color+=bounce*spill*vec3f(.41,.44,.38);
    color+=vec3f(.06,.105,.21)*rim;
  }
  // Keep a contact term independent of the pigments and lamp. A sphere
  // hides its contact point from a front-facing depth buffer.
  let footing=select(.0,.29*exp(-7.*max(.0,corner)),!wall);
  let ambient=contact*(1.-footing);
  return vec4f(mix(color,mix(draw.bright.xyz,glint.xyz,.53),saturate(shine)),ambient);
}
