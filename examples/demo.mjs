// Exercise the production index and aggregators without opening a desktop or user profile.
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {SessionIndex} from '../src/metrics.mjs'
import {aggregate,snapshot} from '../src/usage.mjs'

const home=mkdtempSync(join(tmpdir(),'inline-demo-'))
const now=new Date(2026,0,15,12).getTime()
function log(folder,id,account,parent,input,cached,output){
 const rows=[
  {type:'session_meta',payload:{id,creator_account_id:account,parent_thread_id:parent}},
  {type:'token_usage_record',payload:{response_id:'reply-'+id,model:'demo',usage:{
   input_tokens:input,cached_input_tokens:cached,output_tokens:output,reasoning_output_tokens:0}}}
 ]
 writeFileSync(join(home,folder,id+'.jsonl'),rows.map(row=>JSON.stringify({
  timestamp:new Date(now).toISOString(),...row
 })).join('\n')+'\n')
}
try{
 for(const folder of ['sessions','archived_sessions']){
  mkdirSync(join(home,folder))
  log(folder,'review','A',null,800,600,200)
 }
 log('sessions','tests','A','review',300,60,100)
 log('sessions','private','B',null,9000,0,500)
 const index=new SessionIndex(home)
 index.refresh()
 const sessions=index.sessions('A')
 const {usage}=snapshot(sessions,'review',now)
 const {total,threads}=aggregate(sessions,new Map(),'review',{},now)
 assert.deepEqual([usage.total,usage.cached,usage.input,total.total,threads.length,threads[0].parts.length],
  [1000,600,800,1400,1,2])
 console.log('Composer  |',usage.total,'tokens |',100*usage.cached/usage.input+'% cached input')
 console.log('History   |',total.total,'tokens |',threads[0].parts.map(p=>p.id+' '+p.total).join(' + '))
}finally{
 rmSync(home,{recursive:true,force:true})
}
