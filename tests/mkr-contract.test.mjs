import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cost,strategyOf,catalog} from '../server/strategy.mjs'
const plan={trapType:1,primarySlot:5,fallbackSlot:10}
const full={engine:1,turbo:1,tires:0,armor:0,bombs:1,nitros:2,shields:0,...plan}
test('MKR exact budget, mandatory trap and limits',()=>{
  assert.equal(cost(full),200)
  const base=strategyOf(plan)
  assert.equal(cost(base),25)
  for(const [k,[price,max]] of Object.entries(catalog)){
    assert.equal(cost({...base,[k]:max}),25+max*price)
    for(const n of [-1,0.5,max+1,'1']) assert.throws(()=>cost({...base,[k]:n}))
  }
  for(const change of [{tires:1},{trapType:0},{trapType:4},{primarySlot:2},{fallbackSlot:15},{primarySlot:10},{speed:2}]){
    assert.throws(()=>cost({...full,...change}))
  }
  assert.throws(()=>strategyOf({...plan,trapType:2,strategy:full}))
  assert.throws(()=>strategyOf({...plan,strategy:null}))
})
