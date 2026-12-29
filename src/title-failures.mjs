import {readdirSync,openSync,readSync,closeSync,fstatSync} from 'node:fs'
import {join} from 'node:path'
import {StringDecoder} from 'node:string_decoder'

const lifetime=120000,skew=1500
const created=id=>/^[\da-f]{8}-[\da-f]{4}-7/i.test(id)?parseInt(id.slice(0,13).replace('-',''),16):NaN
function dates(now){
 const days=new Set()
 for(const at of [now,now-lifetime]){
  const d=new Date(at)
  for(const stamp of [at,at-d.getTimezoneOffset()*60000])
   days.add(new Date(stamp).toISOString().slice(0,10))
 }
 return days
}

// Metrics retain a 600-character preview. Read the full first desktop message
// only for a matched failure, stopping before any later turns.
export function desktopQuestion(home,id){
 for(const day of dates(created(id))){
  const dir=join(home,'sessions',...day.split('-'))
  let fd
  try{
   const file=readdirSync(dir).find(name=>name.endsWith('-'+id+'.jsonl'))
   if(!file)continue
   fd=openSync(join(dir,file),'r')
   const buf=Buffer.alloc(65536),decoder=new StringDecoder('utf8')
   let tail='',first=true,n
   while((n=readSync(fd,buf))){
    const lines=(tail+decoder.write(buf.subarray(0,n))).split('\n')
    tail=lines.pop()
    for(const line of lines){
     const {type,payload:p}=JSON.parse(line)
     if(first){
      if(type!=='session_meta'||p.id!==id||p.originator!=='Codex Desktop')return null
      first=false
     }
     if(type==='event_msg'&&p?.type==='item_completed'&&p.item?.type==='UserMessage'){
      return p.item.content.map(c=>c.text||'').join(' ').split('# My request:').at(-1).trim()||null
     }
    }
   }
  }catch{/* A rollout may still be opening. */}
  finally{if(fd!==undefined)closeSync(fd)}
 }
 return null
}

// Desktop errors have no thread ID. Poll independently of the renderer and
// filesystem notifications. Only an actual log entry can initiate a lookup.
export function titlePoller(roots,pid,sessions,accept,log,start=Date.now()){
 const offsets=new Map(),events=new Map()
 function read(file,now){
  let fd
  try{
   fd=openSync(file,'r')
   const {size,ino}=fstatSync(fd),last=offsets.get(file)
   const from=last?.ino===ino&&last.pos<=size?last.pos:Math.max(0,size-1048576)
   if(size===from)return
   const buf=Buffer.alloc(Math.min(size-from,1048576))
   const n=readSync(fd,buf,0,buf.length,from)
   const end=buf.subarray(0,n).lastIndexOf(10)+1
   if(!end&&n<1048576)return
   offsets.set(file,{ino,pos:from+(end||n)})
   for(const line of buf.toString('utf8',0,end).split(/\r?\n/)){
    if(!/^\S+ warning \[ThreadMetadataGenerationService\] Failed to generate thread title(?: |$)/.test(line))continue
    const at=Date.parse(line.split(' ',1)[0])
    if(!(at>=start&&at<=now+skew&&now-at<=lifetime)||events.has(at))continue
    events.set(at,true)
    log('native-failed',at)
   }
  }catch(e){if(e.code!=='ENOENT')throw e}
  finally{if(fd!==undefined)closeSync(fd)}
 }
 return (now=Date.now())=>{
  const files=new Set()
  for(const day of dates(now))for(const root of roots){
   const dir=join(root,...day.split('-'))
   let names
   try{names=readdirSync(dir)}catch(e){if(e.code==='ENOENT')continue;throw e}
   for(const name of names){
    if(!name.startsWith('codex-desktop-')||!name.includes('-'+pid+'-t0-')||!name.endsWith('.log'))continue
    const file=join(dir,name)
    files.add(file)
    read(file,now)
   }
  }
  for(const file of offsets.keys())if(!files.has(file))offsets.delete(file)
  let all
  for(const [at,pending] of events){
   if(now-at>lifetime){
    if(pending)log('expired-unmatched',at)
    events.delete(at)
    continue
   }
   if(!pending||now-at<=skew)continue
   all??=[...sessions().values()].filter(s=>!s.parent&&!s.guardian)
   const matches=all.filter(s=>Math.abs(created(s.id)-at)<=skew)
   if(matches.length>1){events.set(at,false);log('skip-ambiguous',at)}
   else if(matches.length===1&&accept(matches[0]))events.set(at,false)
  }
 }
}
