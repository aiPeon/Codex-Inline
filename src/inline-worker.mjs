import {features,watchFeatures} from './features.mjs'
import {titlePoller,desktopQuestion} from './title-failures.mjs'
import {automatic,titleQueue,lunaEnabled} from './luna.mjs'
import {watch,existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {SessionIndex} from './metrics.mjs'
import {desktopPages} from './desktop.mjs'
import {aggregate,day,snapshot,titles,aliases} from './usage.mjs'
import {cycles,forecast,weeklyPeriods} from './cycles.mjs'
import {cycleView} from './cycle-ui.mjs'
import {historyView} from './history-ui.mjs'
import {install,countdown} from './inline-ui.mjs'
import {desktopServer,quotaFeed,mergeQuota,recordWeek} from './quota.mjs'
const port=Number(process.argv[2]),pid=Number(process.argv[3])
const home=process.env.CODEX_HOME||join(homedir(),'.codex')
const index=new SessionIndex(home),pages=new Map()
let settings=features(),orbit,usage
function usageScript(){
 const css=readFileSync(new URL('./inline.css',import.meta.url),'utf8')
 return '('+install+')('+JSON.stringify(css)+','+[historyView,countdown,day,cycleView,forecast,quotaFeed,desktopServer].join(',')+')'
}
async function orbitScript(){
 try{return (await import('./orbit.mjs')).orbitScript()}
 catch(error){console.warn('Orbit unavailable:',error.message)}
}
const cache=new Map(),weeks=new Map()
let accounts,dirty=true,delay,version=0
const changes=new Map(),enabled=lunaEnabled()
const local=process.env.LOCALAPPDATA||join(homedir(),'AppData','Local')
const requestTitle=titleQueue((id,old,name,account)=>{
 changes.set(id,{old,name,account})
 dirty=true
 refresh()
},{readTitle:s=>titles(home,accounts,s.account).get(s.id)})
if(enabled){
 const poll=titlePoller([
  join(local,'Codex','Logs'),
  join(local,'Packages',process.env.INLINE_PACKAGE_FAMILY||'OpenAI.Codex_2p2nqsd0c76g0','LocalCache','Local','Codex','Logs')
 ],pid,()=>{
  refreshIndex()
  return index.sessions()
 },s=>{
  if(!s.question||!s.account)return false
  const title=scope(s.id)?.native.get(s.id)
  if(!title)return false
  if(automatic(s,title)){
   const question=desktopQuestion(home,s.id)
   if(!question||!question.startsWith(s.question))return false
   requestTitle({...s,question},title)
  }
  else console.error(new Date().toISOString(),'Luna',s.id.slice(-8),'skip-existing')
  return true
 },(status,at)=>console.error(new Date().toISOString(),'Luna',status,new Date(at).toISOString()))
 let failed=false
 setInterval(()=>{
  try{poll();failed=false}
  catch{
   if(!failed)console.error(new Date().toISOString(),'Luna poll-failed')
   failed=true
  }
 },2000)
}
function refreshIndex(){
 dirty=true
 index.refresh()
 accounts=index.accounts()
 version++
 cache.clear()
 dirty=false
}
function scope(id,verified){
 if(dirty)refreshIndex()
 const account=verified===undefined?accounts.get(id):verified
 if(!account)return null
 if(!cache.has(account))cache.set(account,{account,sessions:index.sessions(account),results:new Map()})
 const state=cache.get(account)
 if(!state.names){
  const first=enabled?new Map():null,previous=enabled?new Map():null
  state.native=titles(home,accounts,account,first,previous)
  // A worker restart can leave the renderer showing the initial placeholder.
  for(const [key,old] of first||[]){
   const name=state.native.get(key)
   if(name&&old!==name&&automatic(state.sessions.get(key),old))changes.set(key,{old,name,account})
  }
  state.names=aliases(state.sessions,state.native)
  state.changes=[]
  const labels=new Set(state.native.values())
  for(const [key,item] of changes){
   if(item.account!==account)continue
   if(state.native.get(key)!==item.name){changes.delete(key);continue}
   // A cached row can show either the placeholder or the last distinct title.
   for(const old of new Set([item.old,previous?.get(key)])){
    if(old&&!labels.has(old))state.changes.push([key,old,item.name])
   }
  }
 }
 return state
}
function history(id,account,filters){
 const state=scope(id,account)
 if(!state)return {error:'account'}
 if(filters?.cycles)return {cycles:state.cycles??=cycles(state.sessions,Date.now(),weeks.get(account))}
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
function watchUsage(){
 const controller=new AbortController()
 const {signal}=controller
 function changed(_,name){
  if(name&&!name.endsWith('.jsonl'))return
  dirty=true
  if(!delay)delay=setTimeout(()=>{delay=null;refresh()},350)
 }
 const titleIndex=join(home,'session_index.jsonl')
 if(existsSync(titleIndex))watch(titleIndex,{signal},changed).on('error',()=>{dirty=true})
 for(const dir of ['sessions','archived_sessions']){
  const root=join(home,dir)
  if(existsSync(root))watch(root,{recursive:true,signal},changed).on('error',()=>{dirty=true})
 }
 const timer=setInterval(()=>{dirty=true;refresh()},30000)
 return ()=>{
  controller.abort()
  clearInterval(timer)
  clearTimeout(delay)
  delay=null
  dirty=true
 }
}
let stopWatching
function configure(next){
 const previous=settings
 settings=next
 if(next.usage&&!stopWatching)stopWatching=watchUsage()
 if(!next.usage&&stopWatching){stopWatching();stopWatching=null}
 if(!next.orbit)orbit=null
 for(const page of pages.values())page.mount(previous)
}
function attach(target){
 const socket=new WebSocket(target.webSocketDebuggerUrl)
 let seq=0,active,started=false
 const send=(method,params)=>socket.readyState===1&&socket.send(JSON.stringify({method,params,id:++seq}))
 const evaluate=expression=>send('Runtime.evaluate',{expression,returnByValue:true})
 const deliver=(name,value)=>evaluate('window.__codexInlineV2?.'+name+'('+JSON.stringify(value)+')')
 function update(){
  if(!active)return
  const {id,revision,account,quota,failed}=active
  try{
   const state=scope(id,account)
   const data=state?snapshot(state.sessions,id,Date.now(),account):{}
   const windows=mergeQuota(data.quota||[],quota)
   const week=windows.find(q=>q.minutes===10080)
   if(state&&week?.reset){
    const p=state.week??=weeklyPeriods(state.sessions,Date.now(),weeks.get(account)).at(-1)
    if(p?.end===week.reset)week.start=p.start
   }
   deliver('update',{id,revision,version,changes:state?.changes||[],...data,quota:windows,failed})
  }catch{dirty=true;deliver('update',{id,revision,error:true,version,quota,failed})}
 }
 function mount(previous){
  if(socket.readyState!==1)return
  evaluate('window.__inlineFeatures='+JSON.stringify(settings))
  if(previous?.usage!==settings.usage){
   active=null
   if(settings.usage){
    send('Runtime.addBinding',{name:'__requestCodexUsage'})
    send('Runtime.addBinding',{name:'__requestInlineHistory'})
    evaluate(usage??=usageScript())
   }else{
    evaluate('window.__codexInlineV2?.dispose()')
    for(const name of ['__requestCodexUsage','__requestInlineHistory'])send('Runtime.removeBinding',{name})
   }
  }
  if(previous?.orbit!==settings.orbit){
   if(!settings.orbit)evaluate('window.__inlineOrbit?.dispose()')
   else (orbit??=orbitScript()).then(script=>{
    if(script&&settings.orbit)evaluate(script)
   })
  }
 }
 pages.set(target.id,{update,socket,mount})
 socket.onopen=()=>{send('Page.enable',{});mount();started=true}
 socket.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.method==='Page.loadEventFired'&&started)mount()
  if(settings.usage&&m.method==='Runtime.bindingCalled'&&m.params.name==='__requestCodexUsage'){
   let request
   try{request=JSON.parse(m.params.payload)}catch{return}
   const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
   const {id,revision,account,quota,refresh}=request||{}
   if(id!==''&&!uuid.test(id)||!Number.isSafeInteger(revision)||account!==null&&!uuid.test(account)||
    !Array.isArray(quota)||quota.length>2||!account&&quota.length||
    quota.some(q=>q?.id!=='codex'||![300,10080].includes(q.minutes)||!Number.isFinite(q.at)||
     !Number.isFinite(q.remaining)||q.reset!==null&&!Number.isFinite(q.reset)))return
   active=request
   if(refresh)dirty=true
   if(account){
    if(!weeks.has(account))weeks.set(account,[])
    if(recordWeek(weeks.get(account),quota)){
     const state=cache.get(account)
     if(state)state.cycles=state.week=null
     version++
    }
   }
   update()
  }
  if(settings.usage&&m.method==='Runtime.bindingCalled'&&m.params.name==='__requestInlineHistory'){
   let request
   try{request=JSON.parse(m.params.payload)}catch{return}
   if(!request||request.id!==active?.id||!active||!Number.isSafeInteger(request.seq))return
   const {id,seq,filters}=request
   const method=filters?.cycles?'cycles':'history'
   try{deliver(method,{id,seq,...history(id,active.account,filters)})}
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
  const list=await desktopPages({port})
  for(const t of list)if(!pages.has(t.id))attach(t)
  failures=0
 }catch{if(++failures>15)process.exit(1)}
 setTimeout(scan,pages.size?5000:750)
}
configure(settings)
watchFeatures(configure)
scan()
