import assert from 'node:assert/strict'
import fs from 'node:fs'
import {classify,selectPair} from '../docs/coldcalls.js'
const json=file=>JSON.parse(fs.readFileSync(new URL('../docs/'+file,import.meta.url)))
const rubrics=json('probes.json'), rounds=json('activities.json')
assert.deepEqual(new Set(Object.keys(rubrics)),new Set(rounds.map(r=>r.id)))
const rid='blackrock-open',r=rounds.find(r=>r.id===rid), rows=[
  {name:'A',a:'Yes',b:'Yes',reason:'The energy savings would pay for the furnace.'},
  {name:'B',a:'Yes',b:'Yes',reason:'Cleaner air benefits the residents.'},
  {name:'C',a:'No',b:'No',reason:'Sustainable.'}
]
const first=classify(r,rubrics[rid],rows)
assert.deepEqual(first.counts,[1,1,0,0])
assert.deepEqual(selectPair(rid,first.candidates).map(c=>c.name),['A','B'])
assert.equal(first.candidates[2].topic,-1)
assert.equal(first.candidates[1].quote,rows[1].reason)
assert.deepEqual(selectPair(rid,first.candidates,[],new Set([0,1])).map(c=>c.name),['C'])
const large=Array.from({length:90},(_,i)=>({...rows[i%3],name:'Student '+i}))
const t=performance.now()
for(let i=0;i<100;i++){
 const sample=classify(r,rubrics[rid],large)
 assert.deepEqual(selectPair(rid,sample.candidates,[0,1]).map(c=>c.key),[0,1])
}
console.log('90 fictional responses: mean ranking time '+((performance.now()-t)/100).toFixed(2)+' ms across 100 runs.')
