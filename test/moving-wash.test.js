import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Bone, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh,
  PerspectiveCamera, Skeleton, SkinnedMesh, Uint16BufferAttribute,
} from 'three'
import { createMotionWash } from '../src/moving-wash.js'
import { washExposure, washTiming, createWashCycle } from '../src/wash-cycle.js'
import { batchSurfaces, writeSurfaceAnchors } from '../src/surfaces.js'

test('the whole scene repaints on 24s and only moving meshes repaint in between', () => {
  for (const hz of [24, 60, 144]) {
    const sample = createMotionWash()
    const prop = new Mesh(new BoxGeometry())
    const wall = prop.clone()
    for (let i = 0; i <= hz; i++) {
      const seconds = i / hz
      const { base, motion } = washTiming(seconds)
      prop.position.x = Math.min(seconds, 6 / 24)
      prop.updateMatrixWorld()
      const slow = Math.floor(seconds) * 12
      const fast = Math.floor(seconds * 12)
      assert.equal(base, slow)
      assert.equal(motion, fast)
      assert.equal(sample(wall, motion, 1, true, base), slow)
      assert.equal(sample(prop, motion, 1, true, base), Math.max(slow, Math.min(fast, 3)))
    }
    // A newly visible object starts on the current wash, even mid-hold.
    const { base, motion } = washTiming(1.25)
    assert.equal(sample(wall.clone(), motion, 1, true, base), 12)
    assert.equal(sample(prop, 1, 1, true, 0), 0)
  }
})

test('switching off motion accents, forcing twos and freezing both tracks', () => {
  assert.deepEqual(washTiming(20 / 24, 12, false), { cel: 1, base: 6, motion: 6 })
  assert.deepEqual(washTiming(20 / 24, 2, false), { cel: 10, base: 10, motion: 10 })
  const at20 = washTiming(20 / 24)
  assert.deepEqual(at20, { cel: 0, base: 0, motion: 10 })
  assert.deepEqual(washTiming(4, 0, true, at20), at20)
  assert.deepEqual(washTiming(4, 0), { cel: 0, base: 0, motion: 0 })
})

test('motion ignores camera moves and solver noise, then holds its last exposure', () => {
  const sample = createMotionWash()
  const jar = new Mesh(new BoxGeometry())
  const shelf = new Group()
  shelf.add(jar)
  const other = jar.clone()
  const camera = new PerspectiveCamera()
  const history = []
  for (let frame = 0; frame < 12; frame++) {
    camera.position.x += .1
    camera.updateMatrixWorld()
    shelf.rotation.y = Math.min(6, frame) * .01
    shelf.updateMatrixWorld()
    const cel = washExposure(frame / 24, 2)
    history.push(sample(jar, cel, .25, true))
    assert.equal(sample(other, cel, .25, true), 0)
  }
  assert.deepEqual(history, [0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3])
  jar.position.x += .000003
  shelf.updateMatrixWorld()
  assert.equal(sample(jar, 6, .25, true), 3)
  jar.position.x += .25
  shelf.updateMatrixWorld()
  assert.equal(sample(jar, 7, .25, false), 3)
  assert.equal(sample(jar, 8, .25, true), 3)
  jar.position.x -= .25
  shelf.updateMatrixWorld()
  assert.equal(sample(jar, 2, .25, true), 2)
})

test('a skinned deposit reacts to weighted bones and morphs, ignoring unrelated joints', () => {
  const sample = createMotionWash()
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([1,0,0], 3))
  g.setAttribute('skinIndex', new Uint16BufferAttribute([0,1,2,0], 4))
  g.setAttribute('skinWeight', new Float32BufferAttribute([.6,.4,0,0], 4))
  const mesh = new SkinnedMesh(g)
  const bones = [new Bone(), new Bone(), new Bone()]
  mesh.add(...bones)
  mesh.bind(new Skeleton(bones))
  const cel = (frame) => {
    mesh.updateMatrixWorld()
    return sample(mesh, frame, .001, true)
  }
  assert.equal(cel(0), 0)
  bones[2].position.y = 5
  assert.equal(cel(1), 0)
  bones[1].position.x = 3
  assert.equal(cel(2), 2)
  assert.equal(cel(3), 2)
  bones[0].rotation.z = .2
  assert.equal(cel(4), 4)
  mesh.morphTargetInfluences = [.38]
  assert.equal(cel(5), 5)
  assert.equal(cel(6), 5)
})

test('broad wash strength follows each physical panel inside one batched pigment', () => {
  const shelf = new BoxGeometry(30, .06, .1)
  const wall = new BoxGeometry(30, 12, .1)
  const g = batchSurfaces([shelf, wall])
  const data = new Float32Array(g.attributes.position.count * 5)
  writeSurfaceAnchors(g, data, 0, 5, 4)
  for (let i = 0; i < data.length; i += 5) {
    const expected = i < shelf.attributes.position.count * 5 ? Math.sqrt(3) : Math.sqrt(360)
    assert(Math.abs(data[i+4] - expected) < 1e-5)
  }
})

test('GPU washes recycle expired tiles while retaining stopped exposures unchanged', async () => {
  globalThis.GPUTextureUsage = { STORAGE_BINDING: 1, TEXTURE_BINDING: 2 }
  globalThis.GPUBufferUsage = { UNIFORM: 1, COPY_DST: 2 }
  let created = 0, destroyed = 0
  const dispatched = []
  const device = {
    createShaderModule: () => ({}),
    createComputePipelineAsync: async () => ({ getBindGroupLayout() {} }),
    createTexture: () => {
      const id = ++created
      return { createView: () => id, destroy: () => destroyed++ }
    },
    createBuffer: () => ({ destroy() {} }),
    createBindGroup: ({ entries }) => entries[0].resource.buffer,
    queue: { writeBuffer(buffer, offset, seed) { buffer.seed = seed[0] } },
  }
  const encoder = {
    beginComputePass: () => ({
      setPipeline() {}, end() {},
      setBindGroup(slot, buffer) { this.buffer = buffer },
      dispatchWorkgroups() { dispatched.push(this.buffer.seed) },
    }),
  }
  try {
    const cycle = await createWashCycle(device, '', view => view)
    const frame = (...jobs) => cycle.prepare(encoder, new Set(jobs))
    frame(0, 1, 1)
    const set = cycle.get(0)
    const object = cycle.get(1)
    frame(0, 1)
    frame(0, 1, 2)
    frame(0, 1, 3)
    assert.equal(cycle.get(0), set)
    assert.equal(cycle.get(1), object)
    assert.equal(created, 3)
    assert.deepEqual(dispatched, [0, 1, 2, 3])
    frame(0)
    assert.equal(destroyed, 2)
    // Switching brushes while paused should replace the paint exactly
    // once without reallocating the resting object's texture.
    cycle.prepare(encoder, new Set([0]), 1)
    cycle.prepare(encoder, new Set([0]), 1)
    cycle.prepare(encoder, new Set([0]), 3)
    assert.deepEqual(dispatched, [0, 1, 2, 3, 0, 0])
    assert.equal(created, 3)
    frame()
    assert.equal(destroyed, 3)
  } finally {
    delete globalThis.GPUTextureUsage
    delete globalThis.GPUBufferUsage
  }
})

test('a brief motion within a drawing registers at the next exposure',()=>{
  const sample=createMotionWash()
  const prop=new Mesh(new BoxGeometry())
  assert.equal(sample(prop,0,1,true),0)
  prop.position.y+=.6
  prop.updateMatrixWorld()
  assert.equal(sample(prop,0,1,true),0)
  assert.equal(sample(prop,1,1,true),1)
  assert.equal(sample(prop,2,1,true),1)
})
