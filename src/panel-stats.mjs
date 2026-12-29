import {samples,quotaFor} from './metrics.mjs'

function periods(now){
 const date=new Date(now+8*3600000)
 const midnight=date.setUTCHours(0,0,0,0)-8*3600000
 const days=n=>midnight-n*86400000
 return {day:midnight,week:days((date.getUTCDay()+6)%7),month:days(date.getUTCDate()-1)}
}

function family(sessions,id){
 const ids=new Set([id])
 for(const parent of ids){
  for(const s of sessions.values())if(s.parent===parent)ids.add(s.id)
 }
 return ids
}

// Return only fields the browser renders. Never serialize session objects or paths.
export function panelStats(index,selected,now=Date.now()){
 const owners=index.accounts()
 const recent=[...index.sessions().values()].filter(s=>!s.parent&&!s.guardian&&
  (s.account===null||owners.get(s.id)===s.account)).sort((a,b)=>b.at-a.at)
 const root=recent.find(s=>s.id===selected)??recent[0]
 const threads=recent.slice(0,40).map(({id,model,at})=>({id,model,at}))
 if(!root)return {threads}
 const sessions=root.account?index.sessions(root.account):new Map([[root.id,root]])
 const ids=family(sessions,root.id)
 const history={day:0,week:0,month:0},starts=Object.entries(periods(now))
 const seen=new Set(),models=new Map()
 const usage={input:0,cached:0,output:0,total:0,local:0,delegated:0}
 let duration=0,timed=0,last
 for(const s of sessions.values()){
  const duplicates=new Set()
  for(const [key,record] of s.records){
   if(!key.startsWith('r:'))continue
   if(seen.has(key))duplicates.add(record)
   seen.add(key)
  }
  for(const sample of samples(s)){
   if(duplicates.has(sample))continue
   const {at,usage:u,model,seconds}=sample
   for(const [key,start] of starts)if(at>=start)history[key]+=u.total
   if(!ids.has(s.id))continue
   for(const key of ['input','cached','output','total'])usage[key]+=u[key]
   usage[s.id===root.id?'local':'delegated']+=u.total
   models.set(model,(models.get(model)||0)+u.total)
   if(s.id===root.id&&seconds>0){
    timed+=u.output
    duration+=seconds
    if(!last||last.at<=at)last=sample
   }
  }
 }
 const speed={average:duration?timed/duration:null,latest:last?last.usage.output/last.seconds:null,
  modelMs:duration?Math.round(duration*1000):null,tools:root.completed?.tools,ttft:root.completed?.ttft}
 return {threads,model:root.model??null,running:!!root.running,selected:root.id,context:root.context??null,
  usage,history,speed,models:[...models].sort((a,b)=>b[1]-a[1]),quota:quotaFor(sessions,root.account,now)}
}
