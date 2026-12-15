// Each draw keeps its own exposure, even when different poses share
// geometry and pigments. A blink must not disturb a jacket on the same rig.
const boneIndices = new WeakMap()
function weightedBones(geometry) {
  let indices = boneIndices.get(geometry)
  if (!indices) {
    const { skinIndex, skinWeight } = geometry.attributes
    const used = new Set()
    for (let i = 0; i < skinIndex.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > 0) used.add(skinIndex.getComponent(i, j))
      }
    }
    indices = [...used]
    boneIndices.set(geometry, indices)
  }
  return indices
}

// Compare transforms before projection. Suppress subpixel solver chatter,
// but keep the previous sample until genuine slow motion accumulates.
function moved(matrix, history, offset, scale) {
  const m = matrix.elements
  for (let i = 0; i < 16; i++) {
    const delta = Math.abs(m[i] - history[offset + i])
    if (delta * (i >= 12 ? scale : 1) > .000024) {
      history.set(m, offset)
      return true
    }
  }
  return false
}

export function createMotionWash() {
  const items = new WeakMap()
  function sample(object, exposure, scale, redraw, base = 0) {
    const morph = object.morphTargetInfluences?.[0] ?? 0
    let state = items.get(object)
    if (!state || state.geometry !== object.geometry) {
      const joints = object.isSkinnedMesh ? weightedBones(object.geometry) : []
      const pose = new Float64Array(16 * (1 + joints.length))
      state = { geometry: object.geometry, pose, joints, morph, base, exposure: base, cel: exposure }
      items.set(object, state)
    } else if (redraw && exposure === state.cel && base === state.base) {
      // Compare exposure boundaries. Motion between them must not consume
      // the next sample early, even if the object stops before that sample.
      return state.exposure
    }
    const { joints, pose } = state
    let active = moved(object.matrixWorld, pose, 0, scale)
    for (let i = 0; i < joints.length; i++) {
      const world = object.skeleton.bones[joints[i]].matrixWorld
      if (moved(world, pose, (i + 1) * 16, scale)) active = true
    }
    if (Math.abs(morph - state.morph) > .000024) {
      active = true
      state.morph = morph
    }
    // Between full repaints a stopped mesh holds its last deposit. Reset
    // on a backward seek so a paused mesh cannot show paint from the future.
    if (redraw) {
      if (base !== state.base || exposure < state.cel) state.exposure = base
      if (active && exposure !== state.cel) state.exposure = exposure
      state.base = base
    }
    state.cel = exposure
    return state.exposure
  }
  return sample
}
