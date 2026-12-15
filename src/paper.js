// Bake two repeating sheets once. The screenspace pass always uses the same
// paper relief. Only the wash moves, so pigment skips the very same ridges.
import * as T from 'three'

export function randomStream(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function sheet(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas.getContext('2d', {willReadFrequently: true})
}

function texture(pixels, size) {
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Periodic cubic value noise at a handful of scales instead of evaluating
// a large turbulence function per fragment on every animation frame.
function field(n, rand) {
  const values = Float32Array.from({length:n*n}, () => rand() * 2 - 1)
  return (u,v) => {
    u *= n
    v *= n
    let i = Math.floor(u), j = Math.floor(v)
    u -= i
    v -= j
    u *= u * (3 - 2*u)
    v *= v * (3 - 2*v)
    const l = i & (n-1), r = (i+1) & (n-1)
    const a = (j & (n-1))*n, b = ((j+1) & (n-1))*n
    return (values[l+a]*(1-u) + values[r+a]*u)*(1-v)
         + (values[l+b]*(1-u) + values[r+b]*u)*v
  }
}

function bristles(ctx, rand, fibers) {
  const n = ctx.canvas.width
  ctx.fillStyle = '#808080'
  ctx.fillRect(0,0,n,n)
  // Copies wrap only where the stroke crosses a sheet edge.
  for(let i=0; i<(fibers ? 11200 : 860); i++) {
    const x=rand()*n, y=rand()*n, a=rand()*Math.PI
    const length=fibers? 2+rand()**3*19 : 21+rand()**2*142
    const w = fibers? .36+rand() : length*(.06+.28*rand())
    const slope=(rand()-.5)*.55, tone=rand()<.51?'#111':'#fff'
    const lines=[]
    for(let j=0;j<(fibers?1:24);j++){
      const v=(rand()-.5)*w
      lines.push([rand()*.18*length,v, length*(.61+rand()*.38), fibers?w:.35+rand()**4*w*.38, .04+rand()*(fibers?.39:.13)])
    }
    for (const dx of [0,...(x<length?[n]:x>n-length?[-n]:[])])
    for (const dy of [0,...(y<length?[n]:y>n-length?[-n]:[])]) {
      ctx.save()
      ctx.translate(x+dx,y+dy)
      ctx.rotate(a)
      ctx.strokeStyle=tone
      for(const [u,v,to,width,alpha] of lines){
        ctx.globalAlpha=alpha
        ctx.lineWidth=width
        ctx.beginPath()
        ctx.moveTo(u,v)
        ctx.quadraticCurveTo(length*.6, v+slope*length*.5, to, v*.58+slope*to*.6)
        ctx.stroke()
      }
      ctx.restore()
    }
  }
  return ctx.getImageData(0,0,n,n).data
}

export function makeSheets() {
  const rand = randomStream(60731)
  const size=1024, ctx=sheet(size)
  const strokes=bristles(ctx,rand,false), fiber=bristles(ctx,rand,true)
  const wash = new Uint8ClampedArray(size*size*4)
  const paper = new Uint8ClampedArray(wash.length)
  const [a,b,c,d,e,f,g,h] = [4,8,16,32,64,128,256,512].map(n=>field(n,rand))
  for(let y=0, j=0;y<size;y++) for(let x=0;x<size;x++,j+=4) {
    const u=x/size,v=y/size
    const large=a(u,v), cloud=c(u,v), fleck=g(u,v), grit=h(u,v)
    const wx=u+.026*b(u,v)+.009*d(u,v)+.003*f(u,v)+.001*grit
    const wy=v+.019*c(u,v)+.006*e(u,v)+.002*fleck
    const tide=b(wx,wy)*.52+c(wx,wy)*.27+d(wx,wy)*.14+e(wx,wy)*.07+grit*.026
    const bloom = Math.abs(tide + .18)
    const flakes = rand()+rand()-1
    // Cloud body, a narrow pool at the drying front, marks and granulation.
    wash[j]   = 128+large*42+tide*146 + (strokes[j]-128)*.36
    wash[j+1] = 128+e(wx,wy)*34+f(wx,wy)*24+fleck*25+grit*20+flakes*31
                      +Math.max(0,1-bloom*18)*78 - Math.max(0,1-bloom*4)*27
    wash[j+2] = strokes[j]
    wash[j+3] = 128+grit*59+fleck*30+flakes*75
    // Fixed rough cotton stock with a scattering of inclusions.
    paper[j]   = 128+fleck*34+grit*47+flakes*73+(fiber[j]-128)*1.7
    paper[j+1] = 128+f(u,v)*37+cloud*36+grit*16
    paper[j+2] = 128+rand()*89-44+large*27+(fiber[j]-128)*.8
    paper[j+3] = rand()<.00076 ? rand()*253 : 0
  }
  return { wash:texture(new Uint8Array(wash.buffer),size), paper:texture(new Uint8Array(paper.buffer),size) }
}
