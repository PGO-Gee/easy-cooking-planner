import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
const db=new PGlite()
const a=uuid(),b=uuid(),h=uuid(),h2=uuid(),c=uuid(),plan=uuid()
await db.exec(`
create schema auth;create schema wochentisch_sync;
create role anon;create role authenticated;
create table households(id uuid primary key);
insert into households values('${h}'),('${h2}');
create table weekly_plans(id uuid,household_id uuid,week_start date);
insert into weekly_plans values ('${plan}','${h}',current_date);
create table shopping_item_checks(weekly_plan_id uuid);
grant insert on shopping_item_checks to authenticated;
create function auth.uid() returns uuid language sql as $$select current_setting('mock.actor')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.is_household_member(h uuid) returns boolean language sql security definer as $$
 select case when auth.uid() in ('${a}','${b}') then h='${h}' else h='${h2}' end$$;
create publication supabase_realtime;`)
await db.exec(fs.readFileSync('supabase/migrations/20261220122724_shopping_trips.sql','utf8'))
const actor=id=>db.exec("set role authenticated;set mock.actor='"+id+"'")
const rows=async q=>(await db.query(q)).rows
const cmd=async(op,p,hh=h)=>(await db.query('select public.shopping_trip_v1($1,$2,$3) id',[hh,op,JSON.stringify(p)])).rows[0].id
const active=async()=> (await rows('select * from shopping_sessions where ended_at is null'))[0]
const market=async()=> (await rows('select * from shopping_stores'))[0]
const def={chain:'Lidl',sections:['A','B']}
await actor(a)
const store=await cmd('create',def)
await cmd('assign',{store,key:'ei',label:'Ei',section:'B',revision:0})
await assert.rejects(cmd('settings',{store,revision:0,branch:'Bad',learning:false}),/stale/)
await actor(c)
assert.equal(await market(),undefined)
assert.equal((await rows('select * from shopping_store_items')).length,0)
await assert.rejects(cmd('create',def),/denied/)
await cmd('create',def,h2)
await assert.rejects(cmd('assign',{store,revision:1,key:'ei',section:null},h2))
await actor(b)
assert.equal((await rows('select * from shopping_store_items'))[0].section,'B')
await cmd('assign',{store,key:'ei',section:null,revision:1})
assert.equal((await rows('select * from shopping_store_items')).length,0)
await cmd('route',{store,revision:2,sections:['B','A','C'],locked:['B']})
await cmd('settings',{store,revision:3,branch:'Eutingen',learning:true})
for(const scenario of ['join','check','solo']){
 await actor(a)
 const trip=await cmd('start',{store,date:new Date().toISOString().slice(0,10)})
 await assert.rejects(cmd('start',{store,date:'2026-01-01'}),/unique/)
 assert.equal((await active()).shared,false)
 await actor(b)
 if(scenario==='join')await cmd('join',{trip})
 if(scenario==='check')await db.exec("insert into shopping_item_checks values ('"+plan+"')")
 assert.equal((await active()).shared,scenario!=='solo')
 await actor(a)
 await cmd('finish',{trip,ranks:{A:1,B:2}})
 assert.equal((await market()).samples.length,scenario==='solo'?1:0)
}
await cmd('reset',{store,revision:5,sections:['A','B','C']})
assert.deepEqual((await market()).samples,[])
console.log('PASS migration, RLS, commands, sessions, check trigger, learning, reset')
await db.close()
