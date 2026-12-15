// Pull one corner per invocation from the *original* Three.js index list.
// This gives shared vertices distinct barycentrics in adjacent triangles
// without adding attributes to any of the character or scenery meshes.
@group(2) @binding(5) var<storage,read> vertexData: array<u32>;
@group(2) @binding(6) var<storage,read> indexData: array<u32>;
override vertexStride: u32;

struct WireVertex {
  @builtin(position) pos: vec4f,
  @location(0) @interpolate(linear) bary: vec3f,
  @location(1) normal: vec3f,
  @location(2) view: vec3f,
}

fn readXYZ(p:u32) -> vec3f {
  return bitcast<vec3f>(vec3u(vertexData[p],vertexData[p+1],vertexData[p+2]));
}

@vertex fn triangleCorner(@builtin(vertex_index) corner:u32) -> WireVertex {
  var index=corner;
  if(draw.params.z< -1.5){
    index=indexData[corner];
  }else if(draw.params.z< -.5){
    index=(indexData[corner>>1u]>>((corner&1u)*16u))&65535u;
  }
  // Word offsets match uploadMesh. Fetch only what moves the surface.
  let p=index*vertexStride;
  var v:MeshVertex;
  v.position=readXYZ(p);
  v.normal=readXYZ(p+3);
  if(draw.params.x>.5){
    v.weights=vec4f(readXYZ(p+8),bitcast<f32>(vertexData[p+11]));
    let a=vertexData[p+12];
    let b=vertexData[p+13];
    v.joints=vec4u(a&65535u,a>>16u,b&65535u,b>>16u);
  }
  if(draw.params.y!=0.){v.axis=readXYZ(p+14);}
  let posed=deform(v);
  var out:WireVertex;
  out.pos=posed.pos;
  out.bary[corner%3u]=1.;
  out.normal=posed.N;
  out.view=posed.view;
  return out;
}

@fragment fn clay(v:WireVertex) -> @location(0) vec4f {
  // Distances to all three edges in pixels. Antialias the wire inside
  // the triangle so occlusion is exact even at a grazing angle.
  let dx=dpdx(v.bary);
  let dy=dpdy(v.bary);
  let slope=max(sqrt(dx*dx+dy*dy),vec3f(1e-7));
  let d=v.bary/slope;
  let dist=min(min(d.x,d.y),d.z);
  // Reduce contrast on tiny faces so the expression survives a zoom out.
  let inradius=1./(slope.x+slope.y+slope.z);
  let width=mix(.47,1.14,smoothstep(.29,1.35,inradius));
  let coverage=(1.-smoothstep(0.,width,dist))*(.16+.8*smoothstep(.1,1.44,inradius));
  let eye=select(normalize(v.view),vec3f(0.,0.,1.),frame.blank[1].w>.5);
  let face=cross(dpdx(v.view),dpdy(v.view));
  let axis=select(face,v.normal,dot(v.normal,v.normal)>1e-10);
  let normal=normalize(axis+vec3f(0.,0.,1e-9))*select(-1.,1.,dot(axis,eye)>=0.);
  let diffuse=.5+.5*dot(normal,normalize(vec3f(-.53,.64,.63)));
  let edge=1.-saturate(dot(normal,eye));
  let paper=mix(vec3f(.49,.55,.63),vec3f(.955,.948,.921),diffuse)-.108*edge;
  return vec4f(mix(paper,vec3f(.092,.151,.218),coverage),1.);
}
