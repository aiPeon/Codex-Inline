import { readFileSync, readdirSync,statSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { desktopPages,withTarget } from './desktop.mjs'
const [action,arg,turn]=process.argv.slice(2)
const root=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions')
function last(file){
 const lines=readFileSync(file,'utf8').split('\n')
 for(let i=lines.length-1;i>=0;i--){
  if(!/task_started|task_complete|turn_aborted/.test(lines[i]))continue
  let r
  try{r=JSON.parse(lines[i])}catch{continue}
  if(r.type==='event_msg'&&['task_started','task_complete','turn_aborted'].includes(r.payload.type))return r.payload
 }
}
if(action==='check'){
 let verified=false
 for(const target of await desktopPages({port:Number(arg)})){
  const {settings,state,orbit}=await withTarget(target,r=>r(`({
   settings:window.__inlineFeatures,state:window.__codexInlineV2?.status(),orbit:!!window.__inlineOrbit
  })`))
  if(!settings&&!state)continue
  const ready=settings?settings.orbit===orbit&&(settings.usage?state?.mounted&&state.ready:!state):state.mounted&&state.ready
  console.log(JSON.stringify({build:state?.build,mounted:!!state?.mounted,ready:!!ready,orbit,metrics:state?.values,hasThread:!!state?.current}))
  verified ||= !!ready
 }
 process.exitCode=verified?0:1
}else if(action==='wait'||action==='probe'){
 if(!/^[0-9a-f-]{36}$/.test(arg)||!/^[0-9a-f-]{36}$/.test(turn))throw Error('Invalid task')
 const files=()=>readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.jsonl')).map(f=>join(root,f))
 const path=files().find(p=>p.endsWith(arg+'.jsonl'))
 if(!path)throw Error('Missing chat')
 let length=-1,state
 const end=Date.now()+240000
 do{
  const size=statSync(path).size
  if(size!==length){state=last(path);length=size}
  if(!state||state.turn_id!==turn||state.type==='turn_aborted'){console.log('cancelled');process.exit(2)}
  if(action==='probe'){console.log(state.type);process.exit(0)}
  if(state.type==='task_complete'){
   await new Promise(r=>setTimeout(r,3000))
   const final=last(path)
   if(final?.turn_id!==turn||final.type!=='task_complete')process.exit(2)
   const busy=files().some(f=>Date.now()-statSync(f).mtimeMs<86400000&&last(f)?.type==='task_started')
   if(!busy){console.log('idle');process.exit(0)}
  }
  await new Promise(r=>setTimeout(r,1200))
 }while(Date.now()<end)
 process.exit(3)
}else throw Error('Missing command')
