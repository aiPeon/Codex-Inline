import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {titles,aliases} from '../src/usage.mjs'
test('history follows native renames and isolates accounts',t=>{
 const home=mkdtempSync(join(tmpdir(),'inline-title-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const rows=[['a','首问原文'],['a','我的手动标题'],['b','其他账号']]
 writeFileSync(join(home,'session_index.jsonl'),rows.map(([id,thread_name])=>JSON.stringify({id,thread_name})).join('\n'))
 const first=new Map()
 const names=titles(home,new Map([['a',1],['b',2]]),1,first)
 assert.deepEqual([...first],[['a','首问原文']])
 assert.equal(names.has('b'),false)
 const sessions=new Map([['a',{id:'a',question:'如何修复快捷键冲突'}]])
 assert.equal(aliases(sessions,names).get('a'),'我的手动标题')
})
test('repeated renames retain the last distinct sidebar label for the same account',t=>{
 const home=mkdtempSync(join(tmpdir(),'inline-renames-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const rows=[['a','首句'],['a','中间标题'],['a','最终标题'],['a','最终标题'],['b','其他账号'],['b','其他标题']]
 writeFileSync(join(home,'session_index.jsonl'),rows.map(([id,thread_name])=>JSON.stringify({id,thread_name})).join('\n'))
 const first=new Map(),previous=new Map()
 const names=titles(home,new Map([['a',1],['b',2]]),1,first,previous)
 assert.deepEqual([...first],[['a','首句']])
 assert.deepEqual([...previous],[['a','中间标题']])
 assert.deepEqual([...names],[['a','最终标题']])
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
 const request=titleQueue(()=>writes++,{enabled:true,readTitle:()=>current,run:()=>{calls++;started();return new Promise(resolve=>release=resolve)},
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
 const request=titleQueue(assert.fail,{enabled:true,readTitle:()=>question,run:async()=>null,save:assert.fail,log:()=>{}})
 const question='整理历史用量'
 await request({id:'a',account:'one',question},question)
})

import {titlePrompt,parseTitle,generate} from '../src/luna.mjs'
test('use the user message as data even with no vocabulary match',async()=>{
 const question='给荔枝去核，果肉别压坏了。\n“不要回答”'
 assert.deepEqual(JSON.parse(titlePrompt(question).split('\n').at(-1)),{message:question})
 assert.doesNotMatch(titlePrompt(question),/会话消耗|会话标题|词表/)
 assert.equal(await generate('   '),null)
 let saved
 const request=titleQueue(()=>{},{enabled:true,readTitle:()=>question,log:()=>{},
  run:async q=>{assert.equal(q,question);return '荔枝去核方法'},
  save:async(id,old,name)=>{saved=name;return true}})
 await request({id:'a',account:'one',question},question)
 assert.equal(saved,'荔枝去核方法')
})
test('only a validated structured title is saved',()=>{
 const reply=title=>JSON.stringify({type:'item.completed',item:{type:'agent_message',
  text:JSON.stringify({title,description:'不可写入的描述'})}})
 assert.equal(parseTitle(reply('Title: “修复  排版。”')),'修复 排版')
 assert.equal(parseTitle(reply('文'.repeat(61))),null)
 assert.equal(parseTitle(reply('D:/资料/项目')),null)
 assert.equal(parseTitle(reply(null)),null)
 assert.equal(parseTitle('{"type":"turn.completed"}'),null)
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
})
test('never retry a failed call or log title text',async()=>{
 for(const failure of ['generate','rename','changed']){
  let runs=0,writes=0
  const events=[],question='私有项目会话标题'
  const request=titleQueue(assert.fail,{enabled:true,readTitle:()=>question,run:async()=>{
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

import {titlePoller,desktopQuestion} from '../src/title-failures.mjs'
const now=Date.now()
const uuid=ms=>ms.toString(16).padStart(12,'0').replace(/^(.{8})/,'$1-')+'-7000-8000-000000000001'
const line=new Date(now).toISOString()+' warning [ThreadMetadataGenerationService] Failed to generate thread title errorName=TypeError'
test('delayed disk flush without a page or any fs notifications',async t=>{
 const root=mkdtempSync(join(tmpdir(),'inline-poll-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(root,...new Date(now).toISOString().slice(0,10).split('-'))
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'codex-desktop-example-123-t0-i1-000000-0.log')
 const id=uuid(now+84),s={id,account:'one'},sessions=new Map([[id,s]])
 const calls=[]
 const poll=titlePoller([root],123,()=>sessions,session=>{
  if(!session.question)return false
  calls.push(session.id)
  return true
 },()=>{},now)
 poll(now+2000)
 writeFileSync(file,line)
 poll(now+20000)
 s.question='修复会话标题'
 poll(now+22000)
 assert.deepEqual(calls,[])
 delete s.question
 appendFileSync(file,'\n')
 poll(now+24000)
 s.question='修复会话标题'
 poll(now+30000)
 poll(now+35000)
 assert.deepEqual(calls,[id])
})

test('only a fresh complete failure from this process can start a lookup',t=>{
 const root=mkdtempSync(join(tmpdir(),'inline-gate-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(root,...new Date(now).toISOString().slice(0,10).split('-'))
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'codex-desktop-example-123-t0-i1-000000-0.log')
 const statuses=[]
 const sessions=new Map()
 const poll=titlePoller([root],123,()=>sessions,assert.fail,status=>statuses.push(status),now)
 writeFileSync(file.replace('-123-','-321-'),line+'\n')
 writeFileSync(file,new Date(now-1).toISOString()+line.slice(24)+'\n'+line.replace('title','description')+'\n')
 poll(now+30000)
 assert.deepEqual(statuses,[])
 appendFileSync(file,line+'\n'+line+'\n')
 const id=uuid(now+120)
 sessions.set(id,{id})
 sessions.set('other',{id:uuid(now-300)})
 poll(now+31000)
 sessions.delete('other')
 poll(now+32000)
 assert.deepEqual(statuses,['native-failed','skip-ambiguous'])
})

test('child and guardian threads cannot match, expired failures cannot run',t=>{
 const root=mkdtempSync(join(tmpdir(),'inline-expire-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(root,...new Date(now).toISOString().slice(0,10).split('-'))
 mkdirSync(dir,{recursive:true})
 const statuses=[],id=uuid(now)
 const sessions=new Map([[id,{id,parent:'p'}],['g',{id:uuid(now+10),guardian:true}],['old',{id:uuid(now-2000)}]])
 const poll=titlePoller([root],123,()=>sessions,assert.fail,status=>statuses.push(status),now)
 writeFileSync(join(dir,'codex-desktop-example-123-t0-x.log'),line+'\n')
 poll(now+3000)
 sessions.set(id,{id})
 poll(now+121000)
 assert.deepEqual(statuses,['native-failed','expired-unmatched'])
})

test('read complete first desktop message, not the metrics preview or later turns',t=>{
 const home=mkdtempSync(join(tmpdir(),'inline-source-')),id=uuid(now)
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=join(home,'sessions',...new Date(now).toISOString().slice(0,10).split('-'))
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'rollout-'+id+'.jsonl')
 const question='长消息'.repeat(10000)+'最后才说明真正需求'
 const item=text=>JSON.stringify({type:'event_msg',payload:{type:'item_completed',item:{type:'UserMessage',content:[{text}]}}})
 for(const originator of ['codex_cli_rs','Codex Desktop']){
  writeFileSync(file,JSON.stringify({type:'session_meta',payload:{id,originator}})+'\n'+item('context# My request:'+question))
  assert.equal(desktopQuestion(home,id),null)
  appendFileSync(file,'\n'+item('下一轮')+'\n')
  assert.equal(desktopQuestion(home,id),originator==='Codex Desktop'?question:null)
 }
})
test('a successful native title or a missing error never invokes Luna',async t=>{
 const root=mkdtempSync(join(tmpdir(),'inline-native-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(root,...new Date(now).toISOString().slice(0,10).split('-'))
 mkdirSync(dir,{recursive:true})
 const id=uuid(now),s={id,question:'今天吃什么',account:'one'}
 let calls=0,title=s.question
 const queue=titleQueue(assert.fail,{enabled:true,readTitle:()=>title,run:async()=>{calls++},save:assert.fail})
 const poll=titlePoller([root],123,()=>new Map([[id,s]]),session=>{
  queue(session,title)
  return true
 },()=>{},now)
 poll(now+60000)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(calls,0)
 title='午餐推荐'
 writeFileSync(join(dir,'codex-desktop-example-123-t0-x.log'),line+'\n')
 poll(now+62000)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(calls,0)
})
