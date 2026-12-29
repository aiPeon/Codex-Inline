// Serialized into the renderer. Reuse the running desktop's public app service.
// Only import its already-loaded entry module. Fail closed on other hosts/builds.
export async function desktopServer(){
 const entry=[...document.scripts].findLast(s=>s.type==='module'&&/^app:\/\/-\/assets\/\d+\.[\da-f]+\.js$/.test(s.src))
 if(!entry)throw Error('No desktop entry')
 const {__webpack_require__:runtime}=await import(entry.src)
 const service=Object.values(runtime.c).find(m=>Object.hasOwn(m.exports??{},'setAppServices'))
 const server=service?.exports.appServices?.appServer
 if(!server)throw Error('No desktop app service')
 return server
}

// Keep only the verified account and numeric Codex windows at the worker boundary.
export function quotaFeed(signal,server,publish){
 let account=null,quota=[],failed=false,pending,timer,backoff=15000
 const state=()=>({account,quota,failed})
 function cancel(){
  clearTimeout(timer)
  clearTimeout(pending?.timeout)
  pending=null
 }
 function schedule(retry){
  cancel()
  timer=setTimeout(()=>{if(!document.hidden)refresh()},retry?backoff:300000)
  backoff=retry?Math.min(backoff*2,300000):15000
 }
 function failure(){
  failed=true
  schedule(true)
  publish(state())
 }
 function accept(result){
  const id=result?.accountId
  if(typeof id!=='string'||!id){
   account=null;quota=[];failure();return
  }
  if(account!==id){account=id;quota=[];backoff=15000}
  const limits=result.rateLimitsByLimitId?.codex??result.rateLimits
  if(!limits||limits.limitId!=null&&limits.limitId!=='codex'){failure();return}
  const at=Date.now(),rows=new Map(quota.map(q=>[q.minutes,q]))
  let count=0
  for(const w of [limits.primary,limits.secondary]){
   const minutes=w?.windowDurationMins
   if(![300,10080].includes(minutes)||!Number.isFinite(w.usedPercent))continue
   const reset=Number.isFinite(w.resetsAt)?w.resetsAt*1000:null
   rows.set(minutes,{id:'codex',minutes,remaining:Math.max(0,Math.min(100,100-w.usedPercent)),reset,at})
   count++
  }
  if(!count){failure();return}
  quota=[...rows.values()]
  failed=false
  schedule(quota.some(q=>q.reset!=null&&q.reset<=at))
  publish(state())
 }
 async function refresh(){
  if(signal.aborted||pending)return
  clearTimeout(timer)
  const id=crypto.randomUUID(),method='account/rateLimits/read'
  pending={id,timeout:setTimeout(failure,10000)}
  try{
   const app=await server()
   if(pending?.id!==id)return
   const result=await app.request({hostId:'local',timeoutMs:9000,
    request:{id,method,params:{excludeResetCreditDetails:true}}})
   try{if(result)receive(result)}finally{result?.[Symbol.dispose]?.()}
  }catch{if(pending?.id===id)failure()}
 }
 function receive(m){
  if(m?.hostId!=='local')return
  if(m.type==='mcp-response'&&pending&&m.message?.id===pending.id){
   if(m.message.error)failure()
   else accept(m.message.result)
  }
  if(m.type!=='mcp-notification')return
  if(m.method==='account/updated'||m.method==='account/login/completed'){
   cancel()
   account=null;quota=[];failed=false;backoff=15000
   publish(state())
   refresh()
  }else if(m.method==='account/rateLimits/updated'){
   // Untagged notifications can arrive during a workspace switch.
   if(!account||!m.params?.accountId)refresh()
   else if(m.params.accountId===account)accept(m.params)
  }
 }
 window.addEventListener('message',e=>{
  if(e.source===window&&e.origin===location.origin)receive(e.data)
 },{signal})
 signal.addEventListener('abort',cancel,{once:true})
 return {refresh,state}
}

// The worker retains weekly observations across index refreshes. Repeated reads
// with the same value need no additional measurement interval.
export function recordWeek(points,quota){
 const q=quota.find(q=>q.minutes===10080&&q.id==='codex')
 if(!q||!Number.isFinite(q.reset)||q.reset<=q.at)return false
 const prev=points.at(-1),used=100-q.remaining
 if(prev&&(prev.at>=q.at||prev[10080].reset===q.reset&&prev[10080].used===used))return false
 points.push({at:q.at,10080:{reset:q.reset,used}})
 return true
}

export function mergeQuota(local,live){
 return [300,10080].flatMap(minutes=>{
  const row=[...live,...local].filter(q=>q.minutes===minutes&&q.id==='codex').sort((a,b)=>b.at-a.at)[0]
  return row?[{...row}]:[]
 })
}
