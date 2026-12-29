import {test} from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {SessionIndex,samples} from '../src/metrics.mjs'
import {panelStats} from '../src/panel-stats.mjs'
import {desktopPages} from '../src/desktop.mjs'

const midnight=Date.parse('2026-11-02T00:00:00+08:00')
const row=(offset,type,payload)=>JSON.stringify({timestamp:new Date(midnight+offset),type,payload})+'\n'
const meta=(id,parent_thread_id)=>row(-2000,'session_meta',{id,parent_thread_id,creator_account_id:'account'})
const event=(ms,type,fields={})=>row(ms,'event_msg',{type,...fields})
const response=(at,id)=>row(at,'token_usage_record',{response_id:id,model:'example',usage:{input_tokens:90,output_tokens:10}})
function fixture(t){
 const home=mkdtempSync(join(tmpdir(),'inline-index-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=join(home,'sessions','nested')
 mkdirSync(dir,{recursive:true})
 return {index:new SessionIndex(home),file:join(dir,'one.jsonl'),child:join(dir,'two.jsonl')}
}

test('incremental reads preserve split UTF-8, skip invalid lines and forget truncated or removed sessions',t=>{
 const {index,file}=fixture(t)
 const question=Buffer.from(event(0,'item_completed',{item:{type:'UserMessage',content:[{text:'测试'}]}}))
 const cut=question.indexOf('测')+1
 writeFileSync(file,meta('one')+'bad json\n')
 appendFileSync(file,question.subarray(0,cut))
 index.refresh()
 assert.equal(index.sessions().get('one').question,undefined)
 appendFileSync(file,question.subarray(cut))
 appendFileSync(file,response(1,'x'))
 index.refresh()
 assert.equal(index.sessions().get('one').question,'测试')
 assert.equal([...samples(index.sessions().get('one'))].length,1)
 writeFileSync(file,meta('replacement'))
 index.refresh()
 assert.deepEqual([...index.sessions().keys()],['replacement'])
 rmSync(file)
 index.refresh()
 assert.equal(index.sessions().size,0)
})

test('browser totals cross Monday in UTC+8, merge overlapping tool intervals and omit private text',t=>{
 const {index,file,child}=fixture(t)
 const tool=(a,b)=>event(b,'item_completed',{item:{type:'CommandExecution'},started_at_ms:midnight+a,completed_at_ms:midnight+b})
 writeFileSync(file,meta('one')+event(-1500,'task_started',{turn_id:'T'})+
  event(-1400,'item_completed',{item:{type:'UserMessage',content:[{text:'private input'}]}})+
  response(-500,'x')+tool(-400,100)+tool(-50,200)+response(1200,'y')+
  event(1300,'turn_aborted',{turn_id:'T',duration_ms:2800}))
 writeFileSync(child,meta('two','one')+response(1300,'z'))
 index.refresh()
 const data=panelStats(index,'one',midnight+2000)
 assert.deepEqual(data.history,{day:200,week:200,month:300})
 assert.deepEqual([data.usage.local,data.usage.delegated,data.speed.tools,data.speed.modelMs],[200,100,600,2000])
 assert.equal(data.running,false)
 assert.equal(index.sessions().get('one').completed.wall,2800)
 assert.doesNotMatch(JSON.stringify(data),/private input/)
})

test('legacy samples deduplicate cumulative counters and expired windows keep the reset time',t=>{
 const {index,file}=fixture(t)
 const usage={input_tokens:90,output_tokens:10}
 const counter=event(-100,'token_count',{info:{last_token_usage:usage,total_token_usage:usage,model_context_window:500},
  rate_limits:{primary:{used_percent:30,window_minutes:300,resets_at:midnight/1000}}})
 writeFileSync(file,meta('one')+counter+counter)
 index.refresh()
 const stats=panelStats(index,'one',midnight+100)
 assert.equal(stats.usage.total,100)
 assert.equal(stats.context.percent,20)
 assert.equal(stats.quota[0].expired,true)
 assert.equal(stats.quota[0].reset,midnight)
})

test('desktop discovery rejects unrelated pages, overlays and a socket on a different port',async t=>{
 const page={id:'main',type:'page',url:'app://-/index.html',webSocketDebuggerUrl:'ws://127.0.0.1:9000/devtools/page/main'}
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:9000/json/list')
  assert.equal(options.redirect,'error')
  return Response.json([page,{...page,url:'app://-/index.html?initialRoute=%2Favatar-overlay'},
   {...page,url:'https://example.org/'},{...page,type:'worker'},
   {...page,webSocketDebuggerUrl:page.webSocketDebuggerUrl.replace('9000','9001')}])
 })
 assert.deepEqual(await desktopPages({port:9000}),[page])
 await assert.rejects(desktopPages({port:0}),RangeError)
})
