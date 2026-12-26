import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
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
 const request=titleQueue(()=>writes++,{enabled:true,graceMs:0,readTitle:()=>current,run:()=>{calls++;started();return new Promise(resolve=>release=resolve)},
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
 const request=titleQueue(assert.fail,{enabled:true,graceMs:0,readTitle:()=>question,run:async()=>null,save:assert.fail,log:()=>{}})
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
test('retry transient errors only once and reuse generated title without logging text',async()=>{
 for(const failure of ['generate','rename','changed']){
  let runs=0,writes=0
  const events=[],question='私有项目会话标题'
  const request=titleQueue(assert.fail,{enabled:true,graceMs:0,readTitle:()=>question,run:async()=>{
   runs++
   if(failure==='generate')throw Error(question)
   return '私有项目命名'
  },save:async()=>{writes++;if(failure==='rename')throw Error(question);return false},
  log:(...args)=>events.push(args.join(' ')),retryMs:0})
  await request({id:'a',account:'one',question},question)
  assert.equal(runs,failure==='generate'?2:1)
  assert.equal(writes,failure==='generate'?0:failure==='rename'?2:1)
  assert.equal(events.length,failure==='changed'?1:2)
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

test('native titles get 20 seconds before fallback and unreadable titles are skipped',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const question='优化会话消耗',names=new Map(),runs=[],saved=[],events=[]
 const request=titleQueue(id=>saved.push(id),{enabled:true,readTitle:s=>names.get(s.id),
  run:async q=>{runs.push(q);return '会话消耗优化'},save:async()=>true,
  log:(...args)=>events.push(args.at(-1))})
 const jobs=['native','fallback','missing'].map(id=>{
  names.set(id,question)
  return request({id,question,account:'one'},question)
 })
 t.mock.timers.tick(19999)
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(runs,[])
 names.set('native','原生标题')
 names.delete('missing')
 t.mock.timers.tick(1)
 await Promise.all(jobs)
 assert.deepEqual(runs,[question])
 assert.deepEqual(saved,['fallback'])
 assert.deepEqual(events,['skip-changed','renamed','skip-unreadable'])
})
test('a native rename during retry backoff prevents another model call',async()=>{
 const question='优化会话消耗'
 let current=question,calls=0
 const request=titleQueue(assert.fail,{enabled:true,graceMs:0,retryMs:0,readTitle:()=>current,
  run:async()=>{calls++;current='原生标题';throw Error('transient')},save:assert.fail,log:()=>{}})
 await request({id:'retry',question,account:'one'},question)
 assert.equal(calls,1)
})
