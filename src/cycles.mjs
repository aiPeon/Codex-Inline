import {samples} from '../codex-dashboard/plugins/codex-dashboard/runtime/metrics.mjs'

const week=10080
// Only weekly periods are built. The short window corroborates early resets.
export function boundaries(snapshots,now){
 const periods=[]
 let previousShort
 for(const x of snapshots.filter(x=>x.at<=now).sort((a,b)=>a.at-b.at)){
  const p=periods.at(-1),w=x[week],short=x[300]
  const joint=short?.used===0&&w?.used===0&&previousShort>=5&&p?.last>=5
  if(short)previousShort=short.used
  if(!w)continue
  const scheduled=p&&x.at>=p.end
  if(!p||scheduled||joint){
   let start=Math.min(w.reset-week*60000,x.at)
   if(scheduled)start=Math.max(p.end,start)
   else if(p){
    const shortStart=short.reset-300*60000
    if(Math.abs(start-shortStart)>60000||start<=p.at||shortStart<=p.at||shortStart>x.at)start=x.at
    else start=Math.min(start,shortStart)
    p.end=start
    p.early=true
   }
   periods.push({start,end:w.reset,at:x.at,used:w.used,last:w.used,early:false,
    partial:w.used>0,initial:w.used>0?x.at:null,steps:[],models:new Map(),total:0})
  }else{
   if(w.used>p.used){
    p.steps.push({end:x.at,points:w.used-p.used})
    p.used=w.used
   }
   p.last=w.used
   p.at=x.at
   if(Math.abs(w.reset-p.end)<=60000)p.end=w.reset
  }
 }
 return periods
}

// Each increase closes a measurement interval. Never divide a mixed interval
// between models by raw token share. Automatic review is associated overhead.
function attribute(p,records,start,end){
 let cursor=start
 if(p.initial!=null)while(cursor<end&&records[cursor].at<=p.initial)cursor++
 let attributed=0
 for(const step of p.steps){
  let id=null,tokens=0,mixed=false
  while(cursor<end&&records[cursor].at<=step.end){
   const item=records[cursor++]
   if(item.model==='codex-auto-review')continue
   if(!item.model||item.model==='未知模型'||(id&&id!==item.model))mixed=true
   id=item.model
   tokens+=item.usage.total
  }
  if(!id||mixed||!tokens)continue
  const model=p.models.get(id)
  model.points+=step.points
  model.measured+=tokens
  attributed+=step.points
 }
 return Math.max(0,p.used-attributed)
}

export function cycles(sessions,now=Date.now()){
 const points=[],records=[],seen=new Set()
 for(const s of sessions.values()){
  for(const p of s.windows.values())points.push(p)
  const duplicate=new Set()
  for(const [key,item] of s.records){
   if(!key.startsWith('r:'))continue
   if(seen.has(key))duplicate.add(item)
   else seen.add(key)
  }
  for(const item of samples(s))if(!duplicate.has(item)&&item.at<=now)records.push(item)
 }
 records.sort((a,b)=>a.at-b.at)
 const periods=boundaries(points,now)
 let cursor=0
 const result=[]
 for(const p of periods){
  while(cursor<records.length&&records[cursor].at<p.start)cursor++
  const start=cursor
  while(cursor<records.length&&records[cursor].at<p.end){
   const item=records[cursor++],id=item.model||'未知模型'
   p.total+=item.usage.total
   const entry=p.models.get(id)||{id,total:0,input:0,cached:0,points:0,measured:0}
   entry.total+=item.usage.total
   entry.input+=item.usage.input||0
   entry.cached+=item.usage.cached||0
   p.models.set(id,entry)
  }
  const unknown=attribute(p,records,start,cursor)
  const {last,steps,initial,models,...summary}=p
  result.push({...summary,unknown,models:[...models.values()].sort((a,b)=>b.total-a.total)})
 }
 return result.reverse()
}

// Serialized into the renderer. Range selection affects both numerator and denominator.
export function forecast(periods){
 const rows=new Map()
 for(const p of periods){
  for(const m of p.models){
   if(m.id==='codex-auto-review'||m.id==='未知模型')continue
   const row=rows.get(m.id)||{id:m.id,tokens:0,points:0,measured:0,hits:0,n:0}
   row.tokens+=m.total
   row.points+=m.points
   row.measured+=m.measured
   if(m.input>0){row.hits+=m.cached/m.input;row.n++}
   rows.set(m.id,row)
  }
 }
 return [...rows.values()].sort((a,b)=>b.tokens-a.tokens).map(r=>({
  id:r.id,points:r.points,measured:r.measured,
  estimate:r.points>=3&&r.measured?Math.round(r.measured*100/r.points):null,
  rate:r.n?r.hits/r.n:null,n:r.n
 }))
}
