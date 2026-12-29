import {brief} from './labels.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {samples,quotaFor} from '../codex-dashboard/plugins/codex-dashboard/runtime/metrics.mjs'

export function day(at){
 const d=new Date(at)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function bucket(id){
 return {id,requests:0,total:0,input:0,cached:0,output:0,reasoning:0,at:0}
}
function add(sum,{at,usage}){
 for(const k of ['total','input','cached','output','reasoning'])sum[k]+=usage[k]
 sum.requests++
 sum.at=Math.max(sum.at,at)
}
function group(map,key,item){
 if(!map.has(key))map.set(key,bucket(key))
 const row=map.get(key)
 add(row,item)
 return row
}
const rank=map=>[...map.values()].sort((a,b)=>b.total-a.total||b.at-a.at)

export function titles(home,accounts,account,first,previous){
 const names=new Map()
 let file
 try{file=readFileSync(join(home,'session_index.jsonl'),'utf8')}
 catch(e){if(e.code==='ENOENT')return names;throw e}
 for(const line of file.split('\n')){
  try{
   const {id,thread_name}=JSON.parse(line)
   if(accounts.get(id)===account&&typeof thread_name==='string'){
    const name=thread_name.trim().slice(0,200)
    if(first&&!first.has(id))first.set(id,name)
    if(previous&&names.has(id)&&names.get(id)!==name)previous.set(id,names.get(id))
    names.set(id,name)
   }
  }catch{}
 }
 return names
}
export function aliases(sessions,names){
 const labels=new Map(),used=new Map()
 for(const s of sessions.values()){
  if(s.parent||s.guardian)continue
  const original=names.get(s.id)||''
  if(original){labels.set(s.id,original);continue}
  const name=brief(s.question,'',s.project)||day(s.at)+' · '+s.id.slice(-5)
  const n=(used.get(name)||0)+1
  used.set(name,n)
  labels.set(s.id,n===1?name:name+' · '+n)
 }
 return labels
}
function profile(s){
 if(!s)return {}
 const speeds=[...s.speeds.values()].sort((a,b)=>a.at-b.at)
 const sum=k=>speeds.reduce((n,x)=>n+x[k],0)
 const last=speeds.at(-1)
 return {compress:s.compactions.size,ttft:s.completed?.ttft,wall:s.completed?.wall,
  speed:last?last.tokens*1000/last.ms:null,avg:last?sum('tokens')*1000/sum('ms'):null}
}
export function snapshot(sessions,id,now=Date.now(),account=sessions.get(id)?.account){
 const s=sessions.get(id),usage=bucket(id)
 if(s)for(const item of samples(s))add(usage,item)
 const quota=quotaFor(sessions,account,now).filter(x=>x.id==='codex'&&[300,10080].includes(x.minutes))
 const turn=bucket(id),stats=profile(s)
 if(s){
  const since=Math.max(0,...s.compactions.values())
  let base=0,think=0,write=0
  for(const item of [...samples(s)].sort((a,b)=>a.at-b.at)){
   if(item.turn&&item.turn===(s.running?s.turn:s.completed?.turn))add(turn,item)
   if(item.at<since||item.at>(s.context?.at??Infinity))continue
   base ||= item.usage.input
   think+=item.usage.reasoning
   write+=Math.max(0,item.usage.output-item.usage.reasoning)
  }
  const used=s.context?.used||0,available=Math.max(0,used-base)
  const scale=Math.min(1,available/(think+write||1))
  const t=Math.round(think*scale),w=Math.min(available-t,Math.round(write*scale))
  if(base&&used)stats.segments=[Math.min(base,used),available-t-w,t,w]
 }
 return {context:s?.context,usage,quota,stats,turn,running:s?.running}
}
function rootOf(sessions,id){
 const seen=new Set()
 while(sessions.has(sessions.get(id)?.parent)){
  if(seen.has(id))return [...seen].slice([...seen].indexOf(id)).sort()[0]
  seen.add(id)
  id=sessions.get(id).parent
 }
 return id
}

export function aggregate(sessions,names,current,{from,to,thread,model,startMs,endMs}={},now=Date.now()){
 const total=bucket('all'),days=new Map(),models=new Map(),threads=new Map()
 const choices=new Map(),catalog=new Set(),seen=new Map(),duplicates=new Set()
 const start=Number.isFinite(startMs)?startMs:from?Date.parse(from+'T00:00:00'):-Infinity
 const end=new Date((to||day(now))+'T00:00:00')
 end.setDate(end.getDate()+1)
 if(!(start<end.getTime()))throw Error('range')
 const stop=Number.isFinite(endMs)?endMs:end.getTime()
 const title=id=>names.get(id)||day(sessions.get(id).at)+' · '+id.slice(0,8)
 let first=day(now)
 for(const s of sessions.values()){
  const root=rootOf(sessions,s.id)
  choices.set(root,title(root))
  for(const [key,item] of s.records)if(key.startsWith('r:')){
   if(seen.has(key))duplicates.add(item)
   else seen.set(key,item)
  }
 }
 for(const s of sessions.values()){
  const root=rootOf(sessions,s.id)
  for(const item of samples(s)){
   if(duplicates.has(item))continue
   const date=day(item.at),name=item.model||'未知模型'
   if(date<first)first=date
   catalog.add(name)
   if(item.at<start||item.at>=stop||thread&&thread!==root||model&&model!==name)continue
   add(total,item)
   group(models,name,item)
   const d=group(days,date,item),t=group(threads,root,item)
   group(d.models??=new Map(),name,item)
   group(t.parts??=new Map(),s.id,item)
  }
 }
 for(const d of days.values())d.models=rank(d.models)
 for(const t of threads.values()){
  t.name=title(t.id)
  t.stats=profile(sessions.get(t.id))
  t.parts=rank(t.parts).map(p=>({...p,name:p.id===t.id?'主会话自身':(sessions.get(p.id)?.guardian?'Guardian 审批':'子代理')+' · '+p.id.slice(-4),stats:profile(sessions.get(p.id))}))
 }
 return {total,first,days:[...days.values()].sort((a,b)=>b.id.localeCompare(a.id)),models:rank(models),
  threads:rank(threads),choices:[...choices],catalog:[...catalog].sort(),current:rootOf(sessions,current)}
}
