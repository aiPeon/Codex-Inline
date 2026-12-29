import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {SessionIndex} from '../codex-dashboard/plugins/codex-dashboard/runtime/metrics.mjs'
import {aggregate,snapshot,day} from '../src/usage.mjs'
import {countdown} from '../src/inline-ui.mjs'

function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'inline-test-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 for(const folder of ['sessions','archived_sessions'])mkdirSync(join(dir,folder))
 let n=0
 const index=new SessionIndex(dir)
 function log(id,rows,{parent,account='me',archive=false}={}){
  const meta={type:'session_meta',payload:{id,creator_account_id:account,source:{subagent:{thread_spawn:{parent_thread_id:parent}}}}}
  writeFileSync(join(dir,archive?'archived_sessions':'sessions',++n+'.jsonl'),
   [meta,...rows].map(({time='25T12:00:00',...r})=>JSON.stringify({timestamp:new Date('2026-12-'+time).toISOString(),...r})).join('\n')+'\n')
 }
 return {log,index,load(){index.refresh();return index.sessions('me')}}
}
function usage(input_tokens,cached_input_tokens,output_tokens){
 return {input_tokens,cached_input_tokens,output_tokens,reasoning_output_tokens:output_tokens/2}
}
const sample=(time,response_id,model,...counts)=>({time,type:'token_usage_record',payload:{response_id,model,usage:usage(...counts)}})
const range={from:'2026-12-25',to:'2026-12-26'}
test('spec totals / account before archive merge / response dedup / filters',t=>{
 const {log,load,index}=setup(t)
 const a=sample('25T23:59:59','a','A',1200000,720000,300000)
 log('S',[a]);log('S',[a],{archive:true})
 log('child',[sample('26T00:00:00','c','A',1000000,900000,200000)],{parent:'S'})
 log('T',[sample('26T23:59:59','t','B',600000,300000,200000),a],{archive:true})
 log('T',[sample('26T12:00:00','other','C',1000,0,1)],{account:'other'})
 const sessions=load()
 assert.equal(index.accounts().get('T'),null)
 const get=filters=>aggregate(sessions,new Map(),'child',{...range,...filters})
 const {days,threads,models,total,current}=get()
 assert.equal(current,'S')
 assert.deepEqual([total.total,total.cached,total.input],[3500000,1920000,2800000])
 assert.equal((total.cached*100/total.input).toFixed(1),'68.6')
 assert.equal(days[0].total,2000000);assert.equal(days[0].cached/days[0].input,.75)
 assert.equal(threads[0].total,2700000);assert.equal(models[0].total,2700000)
 assert.equal(snapshot(sessions,'S').usage.total,1500000)
 const f={from:range.to,model:'A'}
 assert.equal(get(f).total.total,1200000)
 assert.equal(get(f).total.cached/get(f).total.input,.9)
 assert.equal(get({...f,thread:'T'}).threads.length,0)
})
test('legacy cutoff, same session across midnight, zero input, unknown model, cycles and 40+',t=>{
 const {log,load}=setup(t)
 const old=time=>({time,type:'event_msg',payload:{type:'token_count',info:{last_token_usage:usage(3,2,1),total_token_usage:usage(time.startsWith('25')?3:8,2,1)}}})
 const m=sample('26T00:00:00',null,null,0,0,2)
 log('main',[old('25T23:59:59'),m,m,old('26T00:01:00')],{parent:'missing'})
 for(let i=0;i<45;i++)log('t'+i,[m])
 log('x',[m],{parent:'y'});log('y',[m],{parent:'x'})
 const all=aggregate(load(),new Map(),'main',range)
 assert.equal(all.days.length,2);assert.equal(all.days[0].input,0)
 assert.equal(all.models[0].id,'未知模型')
 assert.equal(all.threads.length,47);assert.equal(all.total.total,100)
 assert.equal(day(new Date(2026,11,26,0,0)),'2026-12-26')
})
test('quota preserves zero, missing reset, pool isolation and countdown boundaries',t=>{
 const {log,load}=setup(t)
 const limit=(limit_id,window_minutes)=>({type:'event_msg',payload:{type:'token_count',rate_limits:{limit_id,primary:{used_percent:100,window_minutes}}}})
 log('s',[limit('codex',300),limit('other',10080)])
 const q=snapshot(load(),'s').quota
 assert.equal(q.length,1);assert.equal(q[0].remaining,0);assert.equal(q[0].reset,null)
 assert.deepEqual(snapshot(load(),'',Date.now(),'me').quota,q)
 assert.deepEqual(snapshot(load(),'',Date.now(),null).quota,[])
 assert.deepEqual([4680,125,8,.5,0].map(m=>countdown(m*60000)),['3d06h','2h05m','8m','<1m','—'])
})
import {brief} from '../src/labels.mjs'
test('guardian top-level parent, compression epoch, TTFT, speed, exact quota interval',t=>{
 const {load,index}=setup(t)
 function save(id,parent,rows){
  const events=[{type:'session_meta',payload:{id,creator_account_id:'me',parent_thread_id:parent,thread_source:parent?'guardian_review':'user'}},...rows]
  writeFileSync(join(index.root,'sessions',id+'.jsonl'),events.map(({time='25T10:00:00',...r})=>JSON.stringify({timestamp:new Date('2026-12-'+time).toISOString(),...r})).join('\n')+'\n')
 }
 save('s',null,[sample('25T11:00:00','a','A',500,80,30),{type:'compacted',time:'25T11:30:00',payload:{window_id:'w'}},
 sample('25T12:00:00','b','A',20,10,10),
 {type:'event_msg',time:'25T12:00:01',payload:{type:'token_count',info:{model_context_window:100,last_token_usage:usage(20,10,10)}}},
 {type:'event_msg',payload:{type:'item_completed',item:{type:'AgentMessage'},content_token_count:60,started_at_ms:1000,completed_at_ms:3000}},
 {type:'event_msg',payload:{type:'task_complete',time_to_first_token_ms:450}}])
 save('g','s',[sample('25T12:00:01','c','G',10,5,2)])
 const sessions=load(),startMs=+new Date('2026-12-25T12:00:00')
 const a=aggregate(sessions,new Map(),'s',{startMs,endMs:startMs+2000})
 assert.equal(a.threads.length,1)
 assert.equal(a.total.total,42)
 assert.equal(a.threads[0].parts.length,2)
 assert.match(a.threads[0].parts[1].name,/Guardian/)
 const {stats}=snapshot(sessions,'s')
 assert.deepEqual(stats.segments,[20,0,5,5])
 assert.deepEqual([stats.compress,stats.speed,stats.ttft],[1,30,450])
})
test('project-specific first question aliases',()=>{
 assert.equal(brief('帮我看看 VS Code 快捷键失效的问题'),'VS Code 快捷键失效排查')
 assert.equal(brief('Codex 状态栏插件逻辑修复'),'Codex 状态栏逻辑修复')
 assert.equal(brief('Codex-Inline 的原图标冷启动失败'),'Codex 原图标启动修复')
})
test('session total follows selection, excludes child usage and clears for an empty thread',t=>{
 const {log,load}=setup(t)
 log('a',[sample('25T13:00:00','a1','A',80,60,20),sample('25T14:00:00','a2','A',25,10,5)])
 log('b',[sample('25T12:00:00','b1','B',100,80,10)])
 log('child',[sample('25T15:00:00','c1','A',150,0,10)],{parent:'a'})
 const sessions=load()
 assert.deepEqual(['a','b','a',''].map(id=>{
  const {usage}=snapshot(sessions,id)
  return usage.at?usage.total:null
 }),[130,110,130,null])
})
