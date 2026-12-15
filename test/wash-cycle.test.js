import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultInkRedraw, washExposure, washTiming } from '../src/wash-cycle.js'

test('the default holds each drawing for 24 frames at 24 fps across display refresh rates', () => {
  for (const hz of [24, 60, 120, 144]) {
    const samples = Array.from({ length: 2 * hz }, (_, i) => washExposure(i / hz))
    assert.deepEqual([...new Set(samples)], [0, 1])
    for (let i = 0; i < 2 * hz; i++) assert.equal(samples[i], Math.floor(i / hz))
  }
})

test('stepping backward recovers the wash and crossing a second never restarts it', () => {
  const frames = [0, 1, 11, 12, 22, 23, 24, 25, 26, 25, 24, 23, 1, 0]
  assert.deepEqual(frames.map(i => washExposure(i / 24)), [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0])
  let clock = 0
  for (let i = 0; i < 24 * 60; i++) {
    assert.equal(washExposure(clock), Math.floor(i / 24))
    assert.equal(washExposure(clock, 12), Math.floor(i / 12))
    assert.equal(washExposure(clock, 2), Math.floor(i / 2))
    clock += 1 / 24
  }
})

test('the pen gets twelve distinct drawings per wash with an independent hold', () => {
  const frames = Array.from({length: 24}, (_, i) => i / 24)
  const ink = frames.map(t => washExposure(t, defaultInkRedraw))
  assert.deepEqual(ink, frames.map((_, i) => Math.floor(i / 2)))
  for (const t of frames) assert.equal(washTiming(t).base, 0)
  assert.equal(washExposure(2, 0, ink[21]), 10)
  assert.equal(washTiming(2).base, 24)
  assert.equal(washExposure(0, defaultInkRedraw, ink[21]), 0)
})

test('switching redraw off holds the last wash until re-enabled', () => {
  const last = washExposure(1.25)
  assert.equal(washExposure(10, 0, last), last)
  assert.equal(washExposure(10, 12, last), 20)
  assert.equal(washExposure(10, 2, last), 120)
})
