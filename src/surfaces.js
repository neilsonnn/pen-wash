import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Vector3 } from 'three'

// Only a stroke generator knows which rings are ink. The same material
// can also paint a pupil, a solid shape or a glyph in this very batch.
// A UV seam adds a copy of vertex zero to the end of each ring.
// For a contour accent only, supply surfaceNormals with one unit normal
// per ring in final bind space, taken from the skin beneath the nib. The
// shader then lifts this stroke as the surface turns toward the viewer.
// Leave it out on seams, creases, lashes and other permanent pen marks.
export function markStroke(g,material,sides,{seam=false,start=0,count=g.attributes.position.count,surfaceNormals}={}){
  const ink=material.userData.pigment
  if(ink?.[15]===1 && Math.max(ink[0],ink[1],ink[2])<.6){
    const step=sides+Number(seam)
    if(sides<3 || !count || count%step || start<0 || start+count>g.attributes.position.count){
      throw new RangeError('A pen stroke needs complete rings inside the geometry')
    }
    const rings=g.userData.strokeRings??=[]
    const ring={start,count,sides,step}
    if(surfaceNormals){
      if(surfaceNormals.length!==count/step || !surfaceNormals.every(({x,y,z})=>Math.abs(x*x+y*y+z*z-1)<.001)){
        throw new RangeError('A contour needs one unit surface normal per ring')
      }
      ring.surfaceNormals=surfaceNormals
    }
    rings.push(ring)
  }
  return g
}

// A continuous cut can be built from several rectangular patches. Link
// only coincident perimeter edges, never a corner or a nearby fold. The
// original ranges and vertex order stay intact for skinning and picking.
function joinedPanels(parts){
  const owner=new Map()
  const group=parts.map((_,i)=>i)
  let joined=false
  for(const [index,g] of parts.entries()){
    const w=g.userData.panelWidth
    if(!w)continue
    const p=g.attributes.position
    // Round off the sub-pixel error from different joint translations.
    const key=i=>Math.round(p.getX(i)*1024)+','+Math.round(p.getY(i)*1024)+','+Math.round(p.getZ(i)*1024)
    function side(start,end,step){
      let a=key(start)
      for(let i=start+step;i<=end;i+=step){
        const b=key(i)
        if(a===b)continue
        const edge=a<b?a+'|'+b:b+'|'+a
        const other=owner.get(edge)
        if(other===undefined)owner.set(edge,index)
        else if(group[other]!==group[index]){
          const from=group[index]
          for(let j=0;j<=index;j++)if(group[j]===from)group[j]=group[other]
          joined=true
        }
        a=b
      }
    }
    side(0,w-1,1)
    side(p.count-w,p.count-1,1)
    side(0,p.count-w,w)
    side(w-1,p.count-1,w)
  }
  if(!joined)return
  const sets=[]
  let start=0
  for(const [i,g] of parts.entries()){
    const end=start+g.attributes.position.count
    const ranges=sets[group[i]]??=[]
    ranges.push([start,end])
    start=end
  }
  return sets.filter(Boolean)
}

// Merge for drawing, but remember the individual cuts of cloth, bottles,
// etc. Sharing one paint and one draw call shouldn't join their wet fronts.
export function batchSurfaces(parts,{joinSeams=false}={}) {
  const result = mergeGeometries(parts)
  if(joinSeams&&parts.length>1)result.userData.washGroups=joinedPanels(parts)
  result.userData.surfaceCounts = parts.map(g => g.attributes.position.count)
  let start=0
  for(const {userData,attributes} of parts){
    if(userData.strokeRings){
      const ranges=result.userData.strokeRings??=[]
      for(const ring of userData.strokeRings)ranges.push({...ring,start:start+ring.start})
    }
    start+=attributes.position.count
  }
  return result
}

// Reuse the position morph slot. Compute in final bind space *after*
// any transforms, so the baked offsets and taper survive a width edit.
export function writeStrokeAxes(g,data,offset,stride,guideOffset){
  const morph=g.morphAttributes.position
  if(morph?.length)return morph.length===1 && g.userData.penMorph===true
  const ranges=g.userData.strokeRings
  if(!ranges?.length)return false
  const p=g.attributes.position
  const center=new Vector3(),point=new Vector3()
  // Unmarked vertices in a mixed batch must stay fixed for every width.
  for(let i=0;i<p.count;i++)point.fromBufferAttribute(p,i).toArray(data,offset+i*stride)
  for(const {start,count,sides,step,surfaceNormals} of ranges){
    for(let i=start;i<start+count;i+=step){
      center.set(0,0,0)
      for(let k=0;k<sides;k++)center.add(point.fromBufferAttribute(p,i+k))
      center.divideScalar(sides)
      for(let k=0;k<step;k++)center.toArray(data,offset+(i+k)*stride)
      if(surfaceNormals&&guideOffset!==undefined){
        // Ink has no underpainting. Reuse its four pigment channels for
        // an explicit contour flag and the normal of the supporting skin.
        const {x,y,z}=surfaceNormals[(i-start)/step]
        for(let k=0,j=i*stride+guideOffset;k<step;k++,j+=stride){
          data[j]=-1
          data[j+1]=x
          data[j+2]=y
          data[j+3]=z
        }
      }
    }
  }
  return true
}

// An ink path has no wash. Reuse the piece anchor for the tangent and
// distance along the centreline. A negative span encodes a per-path seed,
// leaving solid shapes, pupils and unmarked vertices in a batch untouched.
export function writeStrokePaths(g,data,stride,axisOffset,pieceOffset,spanOffset){
  const a=new Vector3(),b=new Vector3(),d=new Vector3()
  for(const {start,count,step} of g.userData.strokeRings??[]){
    const end=start+count-step
    if(end<=start+step)continue
    const center=(v,i)=>v.fromArray(data,i*stride+axisOffset)
    center(a,start)
    const seed=a.x*12.9898+a.y*78.233+a.z*17.16+start*.117
    const hash=Math.sin(seed)*43758.5453
    const id=-1-(hash-Math.floor(hash))
    let length=0
    for(let i=start;i<=end;i+=step){
      center(b,i)
      length+=a.distanceTo(b)
      data[i*stride+pieceOffset+3]=length
      a.copy(b)
    }
    if(length===0)continue
    for(let i=start;i<=end;i+=step){
      center(a,Math.max(start,i-step))
      center(b,Math.min(end,i+step))
      d.subVectors(b,a).setLength(length)
      const t=data[i*stride+pieceOffset+3]/length
      // Give the whole ring (including its UV seam) one displacement.
      for(let k=i*stride;k<(i+step)*stride;k+=stride){
        d.toArray(data,k+pieceOffset)
        data[k+pieceOffset+3]=i===end?1:t
        data[k+spanOffset]=id
      }
    }
  }
}

// Each vertex needs its piece's anchor in bind space and one deterministic
// wetting delay. Generate these once during upload. Neither depends on the
// material, camera, vertex density, or order in which studies were opened.
export function writeSurfaceAnchors(g, data, offset, stride, spanOffset) {
  const p = g.attributes.position
  const lo = new Vector3(), hi = new Vector3(), point = new Vector3()
  function deposit(ranges){
    lo.setScalar(Infinity)
    hi.setScalar(-Infinity)
    for(const [start,end] of ranges)for(let i=start;i<end;i++){
      point.fromBufferAttribute(p,i)
      lo.min(point)
      hi.max(point)
    }
    // Use the largest face of this component's bounds. A long thin shelf
    // should take less of the broad wash than a wall of the same length.
    const x=hi.x-lo.x, y=hi.y-lo.y, z=hi.z-lo.z
    const span=Math.sqrt(Math.max(x*y,x*z,y*z))
    const c = lo.lerp(hi,.5)
    const hash = Math.sin(c.x*12.9898 + c.y*78.233 + c.z*17.16 + hi.length()*3.7)*43758.5453
    const phase = hash - Math.floor(hash)
    for(const [start,end] of ranges)for(let i=start,j=offset+start*stride;i<end;i++,j+=stride){
      c.toArray(data,j)
      data[j+3] = phase
      if (spanOffset !== undefined) data[j-offset+spanOffset] = span
    }
  }
  if(g.userData.washGroups){
    for(const group of g.userData.washGroups)deposit(group)
    return
  }
  const piece=[[0,0]]
  for(const n of g.userData.surfaceCounts||[p.count]){
    if(!n)continue
    piece[0][1]+=n
    deposit(piece)
    piece[0][0]+=n
  }
}
