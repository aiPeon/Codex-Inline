import {watchFailures} from './title-failures.mjs'
import {titleQueue,lunaEnabled} from './luna.mjs'
import {watch,existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {SessionIndex} from '../codex-dashboard/plugins/codex-dashboard/runtime/metrics.mjs'
import {dreamTargets} from '../codex-dashboard/plugins/codex-dashboard/runtime/dream.mjs'
import {aggregate,day,snapshot,titles,aliases} from './usage.mjs'
import {cycles,forecast} from './cycles.mjs'
import {cycleView} from './cycle-ui.mjs'
import {historyView} from './history-ui.mjs'
import {install,countdown} from './inline-ui.mjs'
const port=Number(process.argv[2]),pid=Number(process.argv[3])
const home=process.env.CODEX_HOME||join(homedir(),'.codex')
const index=new SessionIndex(home),pages=new Map()
const css=readFileSync(new URL('./inline.css',import.meta.url),'utf8')
const cache=new Map()
let accounts,dirty=true,delay,version=0
const changes=new Map()
const local=process.env.LOCALAPPDATA||join(homedir(),'AppData','Local')
const takeFailure=lunaEnabled()&&watchFailures([
 join(local,'Codex','Logs'),
 join(local,'Packages',process.env.INLINE_PACKAGE_FAMILY||'OpenAI.Codex_2p2nqsd0c76g0','LocalCache','Local','Codex','Logs')
],pid,refresh)
const requestTitle=titleQueue((id,old,name,account)=>{
 changes.set(id,{old,name,account})
 dirty=true
 refresh()
},{takeFailure:s=>takeFailure(s.id,scope(s.id).sessions),readTitle:s=>titles(home,accounts,s.account).get(s.id)})
function scope(id){
 if(dirty){
  index.refresh()
  accounts=index.accounts()
  version++
  cache.clear()
  dirty=false
 }
 const account=accounts.get(id)
 if(!account)return null
 if(!cache.has(account))cache.set(account,{account,sessions:index.sessions(account),results:new Map()})
 const state=cache.get(account)
 if(!state.names){
  state.native=titles(home,accounts,account)
  state.names=aliases(state.sessions,state.native)
  state.changes=[]
  for(const [key,item] of changes){
   if(item.account!==account)continue
   if(state.native.get(key)!==item.name){changes.delete(key);continue}
   if([...state.native.values()].includes(item.old))continue
   state.changes.push([key,item.old,item.name])
  }
 }
 return state
}
function history(id,filters){
 const state=scope(id)
 if(!state)return {error:'account'}
 if(filters?.cycles)return {cycles:state.cycles??=cycles(state.sessions)}
 const key=JSON.stringify([id,day(Date.now()),filters])
 if(!state.results.has(key)){
  if(state.results.size>=8)state.results.delete(state.results.keys().next().value)
  const {from,to,startMs,endMs,model,focus,thread}=filters
  const range={from,to,startMs,endMs}
  const overview=aggregate(state.sessions,state.names,id,range)
  const subRange=focus?{from:focus.from,to:focus.to}:range
  const group=focus||model?aggregate(state.sessions,state.names,id,{...subRange,model}):overview
  const detail=thread?aggregate(state.sessions,state.names,id,{...subRange,model,thread}):null
  state.results.set(key,{days:overview.days,total:overview.total,models:overview.models,first:overview.first,
   threads:group.threads.map(({parts,stats,...row})=>row),subtotal:group.total,submodels:group.models,
   detail:detail?.threads[0],detailModels:detail?.models,current:overview.current})
 }
 return state.results.get(key)
}
function refresh(){for(const p of pages.values())p.update()}
const titleIndex=join(home,'session_index.jsonl')
if(existsSync(titleIndex))watch(titleIndex,()=>{
 dirty=true
 if(!delay)delay=setTimeout(()=>{delay=null;refresh()},350)
}).on('error',()=>{dirty=true})
for(const dir of ['sessions','archived_sessions']){
 const root=join(home,dir)
 if(existsSync(root))watch(root,{recursive:true},(_,name)=>{
  if(name&&!name.endsWith('.jsonl'))return
  dirty=true
  if(!delay)delay=setTimeout(()=>{delay=null;refresh()},350)
 }).on('error',()=>{dirty=true})
}
function attach(target){
 const socket=new WebSocket(target.webSocketDebuggerUrl)
 let seq=0,active,lastId,started=false
 const send=(method,params)=>socket.readyState===1&&socket.send(JSON.stringify({method,params,id:++seq}))
 const evaluate=expression=>send('Runtime.evaluate',{expression,returnByValue:true})
 const deliver=(name,value)=>evaluate('window.__codexInlineV2?.'+name+'('+JSON.stringify(value)+')')
 function update(){
  if(active===undefined)return
  try{
   if(active)lastId=active
   const state=lastId&&scope(lastId)
   if(active&&state)requestTitle(state.sessions.get(active),state.native.get(active))
   deliver('update',{id:active,version,changes:state?.changes||[],...(active&&state?snapshot(state.sessions,active):{})})
  }catch{dirty=true;deliver('update',{id:active,error:true,version})}
 }
 function mount(){
  send('Runtime.addBinding',{name:'__requestCodexUsage'})
  send('Runtime.addBinding',{name:'__requestInlineHistory'})
  evaluate('('+install+')('+JSON.stringify(css)+','+historyView+','+countdown+','+day+','+cycleView+','+forecast+')')
 }
 pages.set(target.id,{update,socket})
 socket.onopen=()=>{send('Page.enable',{});mount();started=true}
 socket.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.method==='Page.loadEventFired'&&started)mount()
  if(m.method==='Runtime.bindingCalled'&&m.params.name==='__requestCodexUsage'){
   const id=m.params.payload
   if(id===''||/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)){active=id;update()}
  }
  if(m.method==='Runtime.bindingCalled'&&m.params.name==='__requestInlineHistory'){
   let request
   try{request=JSON.parse(m.params.payload)}catch{return}
   if(!request||request.id!==active||!Number.isSafeInteger(request.seq))return
   const {id,seq,filters}=request
   const method=filters?.cycles?'cycles':'history'
   try{deliver(method,{id,seq,...history(id,filters)})}
   catch{dirty=true;deliver(method,{id,seq,error:'read'})}
  }
  if(m.result?.exceptionDetails)console.error(m.result.exceptionDetails.exception?.description?.slice(0,180))
 }
 socket.onerror=()=>socket.close()
 socket.onclose=()=>pages.delete(target.id)
}
let failures=0
async function scan(){
 try{process.kill(pid,0)}catch{process.exit()}
 try{
  const list=await dreamTargets({port})
  for(const t of list)if(!pages.has(t.id))attach(t)
  failures=0
 }catch{if(++failures>15)process.exit(1)}
 setTimeout(scan,pages.size?5000:750)
}
setInterval(()=>{dirty=true;refresh()},30000)
scan()
