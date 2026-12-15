export const timelineFps = 24
export const defaultRedraw = 24
export const defaultInkRedraw = 2

// Snap once at the 24 fps boundary, including after a seek or loop.
export const frameAt = seconds => Math.floor(seconds * timelineFps + 1e-8)

// Count whole timeline frames per drawing. A zero hold freezes the current
// exposure while the animation, camera and physics continue to run.
export function washExposure(seconds, hold = defaultRedraw, previous = 0) {
  return hold ? Math.floor(frameAt(seconds) / hold) : previous
}

// A fresh sheet gets the same seed regardless of the motion cadence.
// Reserve enough seeds for twos and count local drawings within the
// sheet, so threes can rejoin at the next full repaint.
export function washTiming(seconds, hold = defaultRedraw, repaintMotion = true, previous, motionFrames = 2) {
  if (!hold && previous) return previous
  const cel = washExposure(seconds, hold)
  const base = cel * hold / 2
  const localFrame = frameAt(seconds) - cel * hold
  const motion = hold && repaintMotion ? base + Math.floor(localFrame / motionFrames) : base
  return { cel, base, motion }
}

export async function createWashCycle(device, code, bind) {
  const size = 1024
  const module = device.createShaderModule({ label: 'Watercolor exposure', code })
  const pipeline = await device.createComputePipelineAsync({
    label: 'Watercolor exposure', layout: 'auto', compute: { module, entryPoint: 'repaint' },
  })
  function allocate() {
    const texture = device.createTexture({
      label: 'Pigment exposure', size: [size, size], format: 'rgba8unorm',
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    })
    const view = texture.createView()
    const buffer = device.createBuffer({
      size: 8, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: view }],
    })
    return { buffer, group, texture, surface: bind(view) }
  }

  // Only keep visible deposits. Stopped meshes release their last moving
  // tile at the next full repaint, even if the camera never moves.
  const tiles = new Map()
  const seed = new Uint32Array(2)
  function prepare(encoder, needed, stamp=0) {
    seed[1] = stamp
    const free = []
    for (const [exposure, tile] of tiles) {
      if (!needed.has(exposure) || tile.stamp !== stamp) {
        tiles.delete(exposure)
        free.push(tile)
      }
    }
    let pass
    for (const exposure of needed) {
      if (tiles.has(exposure)) continue
      const tile = free.pop() ?? allocate()
      tile.stamp = stamp
      tiles.set(exposure, tile)
      seed[0] = exposure
      device.queue.writeBuffer(tile.buffer, 0, seed)
      if (!pass) {
        pass = encoder.beginComputePass({ label: 'Redraw watercolor' })
        pass.setPipeline(pipeline)
      }
      pass.setBindGroup(0, tile.group)
      pass.dispatchWorkgroups(size / 8, size / 8)
    }
    pass?.end()
    for (const tile of free) {
      tile.texture.destroy()
      tile.buffer.destroy()
    }
  }
  return { prepare, get: exposure => tiles.get(exposure).surface }
}
