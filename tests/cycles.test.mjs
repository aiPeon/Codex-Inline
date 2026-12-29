import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cycles,boundaries,forecast} from '../src/cycles.mjs'

const hour=3600000,week=168*hour,short=5*hour
function point(at,a,b,start=0){
 return {at,300:{used:a,reset:start+short},10080:{used:b,reset:start+week}}
}
test('Dec 27 weekly reset starts before first sample, independent of the 5h quota',()=>{
 const at=t=>Date.parse('2026-12-27T'+t+'+08:00')
 const start=at('11:10:18'),old=start-85980000
 const r=boundaries([point(at('00:26:50'),95,44,old),point(at('11:33:13'),2,0,start),
  ...[1,0,1].map((b,i)=>point(at('11:38:24')+i*11000,4,b,start))],at('11:40:00'))
 assert.equal(r.length,2)
 assert.equal(r[0].early,true)
 assert.equal(r[0].end,start)
 assert.equal(r[1].start,start)
 assert.equal(r[1].used,1)
})
test('weekly time must advance over 60s and place the boundary between valid samples',()=>{
 const first=point(hour,0,1)
 for(const start of [hour-1,hour,3*hour,60000]){
  assert.equal(boundaries([first,point(hour*2,0,0,start)],3*hour).length,1)
 }
 const r=boundaries([first,{at:hour*2,10080:{used:0,reset:null}},
  {at:hour*3,10080:{used:4,reset:week+hour*1.5}}],hour*3)
 assert.deepEqual(r.map(p=>[p.start,p.used]),[[0,1],[hour*1.5,4]])
})
test('scheduled resets independent, only report sampled periods and preserve peaks',()=>{
 const r=boundaries([point(1,79,20),point(2,78,19),{...point(short+10,0,20),300:{used:0,reset:short*2}},
 point(week+1,0,0,week)],week+10)
 assert.deepEqual(r.map(p=>p.used),[20,0])
 assert.equal(r[0].early,false)
})
test('50% early reset, current partial accumulation, per-model totals and exact boundary dedup',()=>{
 const records=new Map([['r:a',{at:99,model:'A',usage:{total:80}}],['r:b',{at:100,model:'B',usage:{total:30}}],['r:c',{at:105,model:'A',usage:{total:20}}]])
 const s={windows:new Map([point(1,20,50,-hour),point(100,0,0,100),point(108,7,6,100)].map(p=>[p.at,p])),records,legacy:new Map()}
 const r=cycles(new Map([['main',s],['copy',s]]),110)
 assert.deepEqual(r.map(p=>[p.used,p.total]),[[6,50],[50,80]])
 assert.deepEqual(r[0].models.map(m=>[m.id,m.total]),[['B',30],['A',20]])
 assert.deepEqual(cycles(new Map(),110),[])
})

function measured(events,quotas){
 const records=new Map(events.map(([at,model,total,input=0,cached=0],i)=>['r:'+i,{at,model,usage:{total,input,cached}}]))
 const windows=new Map(quotas.map(([at,used])=>[at,point(at,30,used)]))
 return cycles(new Map([['main',{records,windows,legacy:new Map()}]]),1000)
}
test('different weekly capacities for Astra and Sol, with mixed interval unassigned',()=>{
 const periods=measured([[1,'Astra',30e6],[2,'codex-auto-review',500000],[4,'Sol',4e6],
  [6,'Astra',1e6],[7,'Sol',2e6],[9,'Sol',3e6]],[[0,0],[3,50],[5,60],[8,65]])
 const p=periods[0],list=forecast(periods)
 assert.equal(p.unknown,5)
 assert.equal(p.total,40500000)
 assert.deepEqual(list.map(m=>[m.id,m.estimate,m.points]),[['Astra',60e6,50],['Sol',40e6,10]])
 assert.equal(p.models.find(m=>m.id==='Sol').total,9e6)
 assert.equal(p.models.find(m=>m.id==='codex-auto-review').points,0)
})
test('hit rate averages by week, range changes estimates, minimum 3 points',()=>{
 const a=measured([[1,'A',100,90,80],[2,'A',20,10,0]],[[0,0],[4,10]])
 const b=measured([[1,'A',80,10,4]],[[0,0],[4,2]])
 assert.equal(forecast(a)[0].estimate,1200)
 assert.equal(forecast(b)[0].estimate,null)
 const m=forecast([...a,...b])[0]
 assert.equal(m.estimate,1667)
 assert.equal(m.rate.toFixed(1),'0.6')
})
test('exclude previous unobserved spend, missing usage and unclosed tail',()=>{
 const periods=measured([[1,'A',500],[4,'A',200],[9,'A',700]],[[2,21],[3,24],[6,28]])
 assert.equal(periods[0].unknown,24)
 assert.equal(forecast(periods)[0].estimate,5000)
})
