import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {titles,aliases} from '../src/usage.mjs'
test('history follows native renames and isolates accounts',t=>{
 const home=mkdtempSync(join(tmpdir(),'inline-title-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const rows=[['a','首问原文'],['a','我的手动标题'],['b','其他账号']]
 writeFileSync(join(home,'session_index.jsonl'),rows.map(([id,thread_name])=>JSON.stringify({id,thread_name})).join('\n'))
 const names=titles(home,new Map([['a',1],['b',2]]),1)
 assert.equal(names.has('b'),false)
 const sessions=new Map([['a',{id:'a',question:'如何修复快捷键冲突'}]])
 assert.equal(aliases(sessions,names).get('a'),'我的手动标题')
})
test('only missing titles use a local fallback',()=>{
 const sessions=new Map(['a','b','c'].map(id=>[id,{id,question:'截图快捷键'}]))
 const names=aliases(sessions,new Map([['a','同名'],['b','同名']]))
 assert.deepEqual([...names.values()],['同名','同名','截图快捷键冲突'])
})

import {titleQueue,automatic,lunaEnabled} from '../src/luna.mjs'
test('skip manual titles, unknown accounts, child and guardian sessions',()=>{
 const s={id:'a',question:'请帮忙重构额度面板',account:'one'}
 assert.equal(automatic(s,'我的手动标题'),false)
 for(const extra of [{parent:'p'},{guardian:true},{account:null}])
  assert.equal(automatic({...s,...extra},s.question),false)
 assert.equal(automatic(s,s.question),true)
 const question='第一行\n'+'任务'.repeat(60)
 assert.equal(automatic({...s,question},question.replace('\n',' ').slice(0,59)+'…'),true)
})
test('queue returns immediately, deduplicates and preserves a rename during inference',async()=>{
 let release,started,calls=0,writes=0
 const running=new Promise(resolve=>started=resolve)
 const s={id:'a',account:'one',question:'我需要安装 Codex 监控插件'}
 let current=s.question
 const request=titleQueue(()=>writes++,{enabled:true,takeFailure:()=>true,readTitle:()=>current,run:()=>{calls++;started();return new Promise(resolve=>release=resolve)},
  save:async(id,old)=>old===current,log:()=>{}})
 const job=request(s,current)
 assert.equal(request(s,current),undefined)
 await running
 current='我手动改的名字'
 release('安装 Codex 监控插件')
 await job
 assert.equal(writes,0)
 assert.equal(calls,1)
})
test('failed generation never writes a title',async()=>{
 const request=titleQueue(assert.fail,{enabled:true,takeFailure:()=>true,readTitle:()=>question,run:async()=>null,save:assert.fail,log:()=>{}})
 const question='整理历史用量'
 await request({id:'a',account:'one',question},question)
})

import {topics,generate} from '../src/luna.mjs'
test('only fixed vocabulary leaves the extractor',async()=>{
 assert.deepEqual(topics('公司甲 554422 test@example.org Codex 侧栏命名'),['Codex','侧栏','命名'])
 assert.deepEqual(topics('虚构专名98765 secret@example.org'),[])
 assert.equal(await generate('虚构专名98765'),null)
})

test('match visible Markdown labels, including long URL and embedded thread links',()=>{
 const url='https://chatgpt.com/s/'+'x'.repeat(40)
 for(const [question,label] of [
  ['['+url+']('+url+')看会话消耗',url+'看会话消耗'],
  ['请检查[Luna 异步命名](codex://threads/abc)怎么没生效','请检查Luna 异步命名怎么没生效']
 ]){
  const s={question,account:'one'}
  assert.ok(automatic(s,label.length>59?label.slice(0,59)+'…':label))
  assert.ok(!automatic(s,'已有手动标题'))
 }
 assert.deepEqual(topics('['+url+']('+url+')会话的消耗优化'),['会话消耗','优化'])
 assert.deepEqual(topics('后台修改会话标题没生效'),['会话标题','排查失效原因','后台'])
})
test('never retry a failed call or log title text',async()=>{
 for(const failure of ['generate','rename','changed']){
  let runs=0,writes=0
  const events=[],question='私有项目会话标题'
  const request=titleQueue(assert.fail,{enabled:true,takeFailure:()=>true,readTitle:()=>question,run:async()=>{
   runs++
   if(failure==='generate')throw Error(question)
   return '私有项目命名'
  },save:async()=>{writes++;if(failure==='rename')throw Error(question);return false},
  log:(...args)=>events.push(args.join(' '))})
  await request({id:'a',account:'one',question},question)
  assert.equal(runs,1)
  assert.equal(writes,failure==='generate'?0:1)
  assert.equal(events.length,1)
  assert.doesNotMatch(events.join(' '),/私有/)
 }
})

test('fresh checkout is opt-in and an explicit environment setting takes priority',t=>{
 const dir=mkdtempSync(join(tmpdir(),'inline-opt-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const marker=join(dir,'.inline-luna')
 assert.equal(lunaEnabled(null,marker),false)
 assert.equal(lunaEnabled('1',marker),true)
 writeFileSync(marker,'')
 assert.equal(lunaEnabled(null,marker),true)
 assert.equal(lunaEnabled('0',marker),false)
 assert.equal(lunaEnabled('typo',marker),false)
})
test('disabled queue never schedules a model call or rename',()=>{
 const request=titleQueue(assert.fail,{enabled:false,readTitle:assert.fail,run:assert.fail,save:assert.fail})
 const question='修复会话标题'
 assert.equal(request({id:'a',account:'one',question},question),undefined)
})

import {failureGate,watchFailures} from '../src/title-failures.mjs'
const now=Date.now()
const uuid=ms=>ms.toString(16).padStart(12,'0').replace(/^(.{8})/,'$1-')+'-7000-8000-000000000001'
const line=new Date(now).toISOString()+' warning [ThreadMetadataGenerationService] Failed to generate thread title errorName=TypeError'
test('only fresh native errors qualify, once and with one nearby main thread',()=>{
 const gate=failureGate(now)
 const id=uuid(now+120),sessions=new Map([[id,{id}]])
 assert.equal(gate.record(line.replace('title','description'),now),false)
 assert.equal(failureGate(now+1).record(line,now+1),false)
 assert.equal(gate.record(line,now),true)
 assert.equal(gate.record(line,now),false)
 assert.equal(gate.take(uuid(now-10000),sessions,now),false)
 assert.equal(gate.take(id,sessions,now),true)
 assert.equal(gate.take(id,sessions,now),false)
 const other=uuid(now-300)
 sessions.set(other,{id:other})
 const ambiguous=failureGate(now)
 ambiguous.record(line,now)
 assert.equal(ambiguous.take(id,sessions,now),false)
 assert.equal(ambiguous.take(other,sessions,now),false)
})
test('no timeout fallback, then a logged failure permits one call after recheck',async()=>{
 const id=uuid(now-800),question='优化会话消耗',s={id,question,account:'one'}
 for(const current of [question,'手动改名',undefined]){
  const gate=failureGate(now)
  let runs=0,saved=0
  const request=titleQueue(()=>saved++,{enabled:true,readTitle:()=>current,
   takeFailure:()=>gate.take(id,new Map([[id,s]]),now),
   run:async()=>{runs++;return '会话消耗优化'},save:async()=>true,log:()=>{}})
  assert.equal(request(s,question),undefined)
  gate.record(line,now)
  await request(s,question)
  assert.equal(request(s,question),undefined)
  assert.equal(runs,current===question?1:0)
  assert.equal(saved,runs)
 }
})

test('desktop watcher ignores stale, foreign and partial lines', {timeout:5000}, async t=>{
 const root=mkdtempSync(join(tmpdir(),'inline-watch-'))
 const stop=new AbortController()
 t.after(()=>{stop.abort();rmSync(root,{recursive:true,force:true})})
 const file=join(root,'codex-desktop-example-123-t0-i1-000000-0.log')
 const error=' warning [ThreadMetadataGenerationService] Failed to generate thread title errorName=TypeError'
 writeFileSync(file,new Date(Date.now()-60000).toISOString()+error+'\n')
 let notify,count=0
 const ready=new Promise(resolve=>notify=resolve)
 const take=watchFailures([root],123,()=>{count++;notify()},stop.signal)
 const time=Date.now(),id=uuid(time)
 const entry=new Date(time).toISOString()+error
 writeFileSync(file.replace('-123-','-321-'),entry+'\n')
 appendFileSync(file,entry)
 await new Promise(resolve=>setTimeout(resolve,100))
 assert.equal(count,0)
 appendFileSync(file,'\n')
 await ready
 assert.equal(count,1)
 assert.equal(take(id,new Map([[id,{id}]])),true)
})
