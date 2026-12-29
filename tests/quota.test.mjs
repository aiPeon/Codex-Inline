import {test} from 'node:test'
import assert from 'node:assert/strict'
import {quotaFeed,mergeQuota,recordWeek} from '../src/quota.mjs'
import {cycles} from '../src/cycles.mjs'

function fixture(t){
 const events=new EventTarget(),controller=new AbortController(),requests=[],states=[]
 const env={window:events,location:{origin:'app://-'},document:{hidden:false}}
 for(const [k,v] of Object.entries(env)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,k)
  Object.defineProperty(globalThis,k,{configurable:true,value:v})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,k,previous);else delete globalThis[k]})
 }
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000000})
 const client=quotaFeed(controller.signal,()=>({request:r=>{requests.push(r.request)}}),s=>states.push(s))
 t.after(()=>controller.abort())
 const send=data=>{
  const e=Object.assign(new Event('message'),{source:events,origin:'app://-',data:{hostId:'local',...data}})
  events.dispatchEvent(e)
 }
 const reply=(result,i=requests.length-1)=>send({type:'mcp-response',message:{id:requests[i].id,result}})
 const push=(params,hostId='local')=>send({hostId,type:'mcp-notification',method:'account/rateLimits/updated',params})
 return {client,requests,states,reply,push,send,controller}
}
const limits=(accountId='A',used=12)=>({accountId,rateLimits:{limitId:'codex',
 primary:{usedPercent:used,windowDurationMins:300,resetsAt:20000},
 secondary:{usedPercent:100,windowDurationMins:10080,resetsAt:605000}}})

test('coalesce reads, prefer Codex pool, ignore other hosts and stale replies after a push',async t=>{
 const {client,requests,reply,push}=fixture(t)
 await Promise.all([client.refresh(),client.refresh()])
 assert.equal(requests.length,1)
 assert.equal(requests[0].method,'account/rateLimits/read')
 assert.deepEqual(requests[0].params,{excludeResetCreditDetails:true})
 reply({accountId:'A',rateLimits:{limitId:'other'},rateLimitsByLimitId:{codex:limits().rateLimits}})
 assert.deepEqual(client.state().quota.map(q=>[q.remaining,q.reset]),[[88,20000000],[0,605000000]])
 await client.refresh()
 push(limits('A',20),'remote')
 push(limits('B',20))
 assert.equal(client.state().quota[0].remaining,88)
 push(limits('A',15))
 reply(limits())
 assert.equal(client.state().quota[0].remaining,85)
 t.mock.timers.tick(299999);await Promise.resolve()
 assert.equal(requests.length,2)
 t.mock.timers.tick(1);await Promise.resolve()
 assert.equal(requests.length,3)
})

test('account transition clears synchronously and rejects outstanding read and untagged pushes',async t=>{
 const {client,reply,requests,send,push,controller}=fixture(t)
 await client.refresh();reply(limits())
 await client.refresh()
 send({type:'mcp-notification',method:'account/updated'})
 assert.deepEqual(client.state(),{account:null,quota:[],failed:false})
 await Promise.resolve()
 reply(limits(),1)
 assert.equal(client.state().account,null)
 reply(limits('B',52))
 assert.equal(client.state().account,'B')
 push(limits('A',1))
 push({rateLimits:limits().rateLimits});await Promise.resolve()
 assert.equal(requests.length,4)
 assert.equal(client.state().quota[0].remaining,48)
 reply({accountId:'C',rateLimits:{limitId:'other'}})
 assert.deepEqual(client.state(),{account:'C',quota:[],failed:true})
 controller.abort();t.mock.timers.tick(600000);await Promise.resolve()
 assert.equal(requests.length,4)
})

test('timeout retains timestamp, backs off and skips background fallback until foreground',async t=>{
 const {client,reply,requests}=fixture(t)
 await client.refresh();reply(limits())
 const previous=client.state().quota
 await client.refresh()
 t.mock.timers.tick(10000)
 assert.deepEqual(client.state(),{account:'A',quota:previous,failed:true})
 t.mock.timers.tick(14999);await Promise.resolve()
 assert.equal(requests.length,2)
 t.mock.timers.tick(1);await Promise.resolve()
 assert.equal(requests.length,3)
 const partial=limits('A',6)
 delete partial.rateLimits.primary.resetsAt
 delete partial.rateLimits.secondary
 reply(partial)
 assert.equal(client.state().failed,false)
 assert.deepEqual(client.state().quota.map(q=>q.reset),[null,605000000])
 document.hidden=true
 t.mock.timers.tick(300000);await Promise.resolve()
 assert.equal(requests.length,3)
})

test('only freshest per-window values win and a live weekly reset splits before any new log',()=>{
 const local=[{id:'codex',minutes:300,at:50,remaining:1},{id:'other',minutes:10080,at:900}]
 const live=[{id:'codex',minutes:300,at:40,remaining:2},{id:'codex',minutes:10080,at:200000,reset:604900000,remaining:100}]
 assert.deepEqual(mergeQuota(local,live),[local[0],live[1]])
 const points=[{at:50,10080:{reset:604800000,used:44}}]
 assert.equal(recordWeek(points,live),true)
 assert.equal(recordWeek(points,live),false)
 assert.deepEqual(cycles(new Map(),200000,points).map(p=>p.start),[100000,0])
})
