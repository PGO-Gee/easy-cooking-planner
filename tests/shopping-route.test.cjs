const test=require('node:test')
const assert=require('node:assert/strict')
const route=require('../shopping-route.js')

test('each market starts with a separate complete route, including the fallback',()=>{
  const base=route.template('Lidl')
  for(const name of route.chains){
    const sections=route.template(name)
    assert.equal(new Set(sections).size,sections.length)
    assert.deepEqual(new Set(sections),new Set(base))
  }
  base.pop()
  assert.equal(route.template('Lidl').at(-1),'Sonstiges')
  assert.equal(route.section('Tomaten','Gemüse'),'Obst & Gemüse')
  assert.equal(route.section('Penne','Vorrat'),'Nudeln & Reis')
})

test('batches are unordered and repeated visits do not teach a detour',()=>{
  const events=['A','B','C','A'].map((section,i)=>({section,time:[1,3000,35000,62000][i]}))
  assert.equal(route.ranks(events.slice(0,2)),null)
  assert.deepEqual(route.ranks(events),{B:1,C:2})
  assert.deepEqual(route.ranks(events.slice(0,3)),{A:1,B:1,C:2})
})

test('five comparable solo trips, at least 80% agreement, no manual locks',()=>{
  const samples=Array(4).fill({A:2,B:1})
  const store={sections:['A','B','C'],locked:[],samples}
  samples.push({A:1,B:1},{B:2,C:1})
  assert.deepEqual(route.order(store),store.sections)
  samples.push({A:1,B:2})
  assert.deepEqual(route.order(store),['B','A','C'])
  assert.deepEqual(route.order({...store,locked:['A']}),store.sections)
  samples.push({A:1,B:2})
  assert.deepEqual(route.order(store),store.sections)
})
