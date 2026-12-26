import {watch,openSync,readSync,closeSync,fstatSync} from 'node:fs'
import {join,basename} from 'node:path'

// Desktop currently logs the error without a thread id. Match only recent
// UUIDv7 creation times, never a session's last activity or a sidebar label.
export function failureGate(start=Date.now()){
 const failures=new Map()
 const created=id=>/^[\da-f]{8}-[\da-f]{4}-7/i.test(id)?parseInt(id.slice(0,13).replace('-',''),16):NaN
 function prune(now){
  for(const at of failures.keys())if(now-at>15000)failures.delete(at)
 }
 return {
  record(line,now=Date.now()){
   if(!/^\S+ warning \[ThreadMetadataGenerationService\] Failed to generate thread title(?: |$)/.test(line))return false
   const at=Date.parse(line.split(' ',1)[0])
   prune(now)
   if(!(at>=start&&at<=now&&now-at<=15000)||failures.has(at))return false
   failures.set(at,true)
   return true
  },
  take(id,sessions,now=Date.now()){
   prune(now)
   for(const [at,available] of failures){
    if(available&&Math.abs(created(id)-at)<=1500){
     failures.set(at,false)
     for(const s of sessions.values()){
      if(s.id!==id&&!s.parent&&!s.guardian&&Math.abs(created(s.id)-at)<=1500)return false
     }
     return true
    }
   }
   return false
  }
 }
}

export function watchFailures(roots,pid,refresh,signal){
 const gate=failureGate()
 const offsets=new Map()
 function changed(file){
  let fd
  try{
   fd=openSync(file,'r')
   const size=fstatSync(fd).size,last=offsets.get(file)??0
   const from=Math.max(last>size?0:last,size-262144)
   if(size===from)return
   const buf=Buffer.alloc(size-from)
   const n=readSync(fd,buf,0,buf.length,from)
   const end=buf.subarray(0,n).lastIndexOf(10)+1
   if(!end)return
   offsets.set(file,from+end)
   let found=false
   for(const line of buf.toString('utf8',0,end).split(/\r?\n/)){
    if(gate.record(line))found=true
   }
   if(found)refresh()
  }catch{/* Missing or rotated logs never trigger naming. */}
  finally{if(fd!==undefined)closeSync(fd)}
 }
 for(const root of new Set(roots)){
  try{
   watch(root,{recursive:true,signal},(_,name)=>{
    if(name&&basename(name).startsWith('codex-desktop-')&&name.includes('-'+pid+'-t0-')&&name.endsWith('.log'))
     changed(join(root,name))
   }).on('error',()=>console.error('Inline title log unavailable'))
  }catch{/* Desktop may use either log root. */}
 }
 return gate.take
}
