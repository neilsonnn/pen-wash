import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {studies} from '../src/studies.js'

test('picker, scene catalog and reference images match the gallery',()=>{
  const ids=['cornell','blue-boss','boss']
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.deepEqual(studies.map(s=>s.id),ids)
  assert.deepEqual([...html.matchAll(/data-scene="([^"]+)"/g)].map(m=>m[1]),ids)
  const files=studies.filter(s=>s.ref).map(s=>new URL(s.ref).pathname.split('/').pop())
  assert.deepEqual(files,['blue-boss.jpg','mob-boss.jpg'])
  assert.deepEqual(readdirSync(new URL('../reference/',import.meta.url)).filter(f=>!f.startsWith('.')).sort(),files)
})
