import {openSync,closeSync,readSync,fstatSync,readdirSync} from 'node:fs'
import {join} from 'node:path'

const collections=['records','legacy','windows','limits','speeds','compactions']
function emptySession(){
 return {at:0,account:null,parent:null,guardian:false,
  ...Object.fromEntries(collections.map(k=>[k,new Map()]))}
}
const count=n=>Number.isFinite(n)&&n>0?n:0
function tokens(raw){
 const input=count(raw.input_tokens),output=count(raw.output_tokens)
 return {input,output,cached:count(raw.cached_input_tokens),reasoning:count(raw.reasoning_output_tokens),
  total:Number.isFinite(raw.total_tokens)?count(raw.total_tokens):input+output}
}
function rateSample(s,limits,at){
 const id=limits.limit_id||'codex'
 const point={at},rows=[]
 for(const w of [limits.primary,limits.secondary]){
  const minutes=w?.window_minutes
  if(!Number.isFinite(minutes)||!Number.isFinite(w.used_percent))continue
  const reset=Number.isFinite(w.resets_at)?1000*w.resets_at:null
  const used=Math.min(100,Math.max(0,w.used_percent))
  rows.push({minutes,at,reset,id,name:limits.limit_name||id,remaining:100-used})
  if(id==='codex'&&reset>at&&(minutes===300||minutes===10080))point[minutes]={used,reset}
 }
 if(rows.length&&!(s.limits.get(id)?.at>at))s.limits.set(id,{at,rows})
 if(point[300]||point[10080])s.windows.set(at,point)
}

const tools=new Set(['CommandExecution','McpToolCall','FileChange','ImageView','Extension','CollabAgentToolCall'])
function toolTime(intervals){
 let end=0,duration=0
 for(const [from,to] of intervals.sort((a,b)=>a[0]-b[0])){
  duration+=Math.max(0,to-Math.max(end,from))
  end=Math.max(end,to)
 }
 return duration
}

function observe(s,line){
 let entry
 try{entry=JSON.parse(line)}catch{return}
 const p=entry?.payload,at=Date.parse(entry?.timestamp)
 if(!Number.isFinite(at)||!p||typeof p!=='object')return
 if(!['session_meta','turn_context','event_msg','token_usage_record','compacted'].includes(entry.type))return
 const kind=entry.type==='event_msg'?p.type:entry.type
 if(kind==='thread_settings_applied')return
 s.at=Math.max(s.at,at)
 switch(kind){
  case 'session_meta': {
   if(typeof p.id!=='string'||s.id)return
   const sub=p.source?.subagent
   s.id=p.id
   s.account=p.creator_account_id||null
   s.guardian=p.thread_source==='guardian_review'||sub?.other==='guardian'
   s.parent=p.parent_thread_id||sub?.thread_spawn?.parent_thread_id||null
   if(typeof p.cwd==='string')s.project=p.cwd.split(/[\\/]/).at(-1)
   break
  }
  case 'turn_context':
   if(typeof p.model==='string')s.model=p.model
   break
  case 'task_started':
   s.turn=p.turn_id
   s.running=true
   s.started=at
   s.intervals=[]
   break
  case 'turn_aborted':
  case 'task_complete':
   s.running=false
   s.completed={at,turn:p.turn_id,wall:p.duration_ms??null,ttft:p.time_to_first_token_ms??null,tools:toolTime(s.intervals||[])}
   break
  case 'compacted':
  case 'context_compacted':
   s.compactions.set(p.compaction_response_id||p.window_id||at,at)
   break
  case 'item_completed': {
   const item=p.item
   if(item?.type==='UserMessage'&&!s.parent&&!s.question&&Array.isArray(item.content)){
    const text=item.content.map(v=>v?.text||'').join(' ')
    s.question=text.split('# My request:').at(-1).trim().slice(0,600)
   }
   const ms=p.completed_at_ms-p.started_at_ms
   if(tools.has(item?.type)&&ms>0){
    s.intervals?.push([p.started_at_ms,p.completed_at_ms])
    s.started=Math.max(s.started||0,p.completed_at_ms)
   }
   if(item?.type==='AgentMessage'&&ms>0&&p.content_token_count>0){
    s.speeds.set(item.id||at,{at,ms,tokens:p.content_token_count})
   }
   break
  }
  case 'token_usage_record': {
   if(!p.usage)return
   const key=p.response_id?'r:'+p.response_id:'t:'+(p.turn_id||'')+':'+at
   const model=typeof p.model==='string'&&p.model||s.model
   const seconds=at>s.started?(at-s.started)/1000:null
   s.records.set(key,{at,turn:p.turn_id,model,usage:tokens(p.usage),seconds})
   s.started=at
   break
  }
  case 'token_count': {
   if(p.rate_limits)rateSample(s,p.rate_limits,at)
   const info=p.info,limit=info?.model_context_window
   if(!info?.last_token_usage)return
   const usage=tokens(info.last_token_usage)
   if(limit>0&&Number.isFinite(limit))s.context={at,limit,used:usage.total,percent:Math.min(100,usage.total/limit*100)}
   const total=tokens(info.total_token_usage||info.last_token_usage)
   const key=[total.input,total.cached,total.output,total.total].join(':')
   if(!s.legacy.has(key))s.legacy.set(key,{at,model:s.model,usage,seconds:null})
   break
  }
 }
}

export function* samples(session){
 let cutoff=Infinity
 for(const record of session.records.values()){
  cutoff=Math.min(cutoff,record.at)
  yield record
 }
 for(const old of session.legacy.values())if(old.at<cutoff)yield old
}

export function quotaFor(sessions,account,now=Date.now()){
 const latest=new Map()
 for(const session of sessions.values()){
  if(session.account!==account)continue
  for(const [pool,sample] of session.limits){
   if(!latest.has(pool)||latest.get(pool).at<sample.at)latest.set(pool,sample)
  }
 }
 return Array.from(latest.values()).flatMap(({rows})=>rows.map(row=>({
  ...row,expired:row.reset!==null&&row.reset<=now
 })))
}

// Keep the byte position of the last newline. A split UTF-8 character or a
// partially written event is read again with the next append.
function readLog(path,previous,buffer){
 const fd=openSync(path,'r')
 try{
  const {ino,size,mtimeMs}=fstatSync(fd)
  const same=previous?.ino===ino
  if(same&&size===previous.size&&mtimeMs===previous.mtimeMs)return previous
  const append=same&&size>previous.size
  const session=append?previous.session:emptySession()
  let offset=append?previous.offset:0
  let cursor=offset,parts=[]
  while(cursor<size){
   const n=readSync(fd,buffer,0,Math.min(buffer.length,size-cursor),cursor)
   if(!n)break
   const chunk=buffer.subarray(0,n)
   let start=0
   for(let end=chunk.indexOf(10);end!==-1;end=chunk.indexOf(10,start)){
    const bytes=chunk.subarray(start,end)
    observe(session,(parts.length?Buffer.concat([...parts,bytes]):bytes).toString('utf8'))
    parts=[]
    start=end+1
    offset=cursor+start
   }
   if(start<n)parts.push(Buffer.from(chunk.subarray(start)))
   cursor+=n
  }
  return {ino,size,mtimeMs,offset,session}
 }finally{closeSync(fd)}
}

function merge(a,b){
 const [older,newer]=a.at>b.at?[b,a]:[a,b]
 const combined={...older,...newer}
 for(const key of collections){
  const map=new Map(older[key])
  for(const [id,value] of newer[key]){
   if(!map.has(id)||!(map.get(id).at>value.at))map.set(id,value)
  }
  combined[key]=map
 }
 return combined
}

export class SessionIndex{
 #files=new Map()
 #buffer=Buffer.allocUnsafe(256*1024)
 constructor(home){this.root=home}
 refresh(){
  const found=new Map()
  for(const folder of ['sessions','archived_sessions']){
   const base=join(this.root,folder)
   let entries
   try{entries=readdirSync(base,{recursive:true,withFileTypes:true})}
   catch(e){if(e.code==='ENOENT')continue;throw e}
   for(const entry of entries){
    if(!entry.isFile()||!entry.name.endsWith('.jsonl'))continue
    const path=join(entry.parentPath,entry.name)
    try{found.set(path,readLog(path,this.#files.get(path),this.#buffer))}
    catch(e){if(!['ENOENT','EBUSY','EACCES'].includes(e.code))throw e}
   }
  }
  this.#files=found
 }
 accounts(){
  const owners=new Map()
  for(const {session:{id,account}} of this.#files.values()){
   if(id)owners.set(id,owners.has(id)&&owners.get(id)!==account?null:account)
  }
  return owners
 }
 sessions(account){
  const result=new Map()
  for(const {session} of this.#files.values()){
   const {id}=session
   if(!id||account!==undefined&&session.account!==account)continue
   const prior=result.get(id)
   if(prior&&prior.account!==session.account){
    if(prior.at<session.at)result.set(id,session)
   }else result.set(id,prior?merge(prior,session):session)
  }
  return result
 }
}
