// Run with node tests/refresh-smoke.mjs. No live chat, network or user profile.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {install,countdown} from '../src/inline-ui.mjs'
import {historyView} from '../src/history-ui.mjs'
import {cycleView} from '../src/cycle-ui.mjs'
import {forecast} from '../src/cycles.mjs'
import {day} from '../src/usage.mjs'
import {quotaFeed} from '../src/quota.mjs'

async function exercise(mount){
 const check=(ok,label)=>{if(!ok)throw Error(label)}
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const pane=document.querySelector('main'),thread='11111111-1111-1111-1111-111111111111'
 let calls=0,reads=0,used=12,version=0,offline=false,expires=Date.now()+60000
 const message=data=>window.dispatchEvent(new MessageEvent('message',{source:window,origin:location.origin,data:{hostId:'local',...data}}))
 const server=()=>({request({request}){
  calls++
  if(offline)throw Error('offline')
  message({type:'mcp-response',message:{id:request.id,result:{accountId:'A',rateLimits:{limitId:'codex',
   primary:{windowDurationMins:300,usedPercent:used,resetsAt:expires/1000},
   secondary:{windowDurationMins:10080,usedPercent:30,resetsAt:(Date.now()+500000)/1000}}}}})
 }})
 let active
 const row={total:500,input:400,cached:200,requests:1,output:100,reasoning:20,at:Date.now()}
 window.__requestCodexUsage=s=>{
  const r=active=JSON.parse(s)
  if(r.refresh)reads++
  const sample=r.id===thread&&r.account?{context:{used:20,limit:100,percent:20},usage:row}:{}
  queueMicrotask(()=>api.update({...r,...sample,version:++version}))
 }
 window.__requestInlineHistory=s=>{
  const {id,seq,filters}=JSON.parse(s)
  const data={id,seq,total:row,subtotal:row,days:[],models:[],submodels:[],threads:[{...row,id:thread,name:'会话'}]}
  queueMicrotask(()=>filters.cycles?api.cycles({id,seq,cycles:[]}):api.history(data))
 }
 mount(server)
 const api=window.__codexInlineV2,root=document.querySelector('[data-usage-inline]').shadowRoot
 const get=s=>root.querySelector(s),tab=i=>root.querySelectorAll('nav button')[i].click()
 const values=()=>api.status().values.join(',')
 check(values()==='0%,—,0,—,—','blank sync '+values())
 await wait(150)
 check(values()==='0%,—,0,88%,70%'&&active.account==='A','blank quota '+values())
 get('.bar button').click();tab(2);await wait(10)
 check(get('.find')&&active.id==='','blank history')
 tab(3);await wait(10)
 check(get('.cycles .empty'),'blank cycles')
 pane.dataset.composerPlacement='thread'
 await wait(10)
 check(values()==='—,—,—,88%,70%','unresolved existing '+values())
 pane.dataset.conversationId=thread
 await wait(10)
 check(values()==='20%,50%,500,88%,70%','existing '+values())
 get('.bar button+button').click()
 const before=calls,local=reads
 used=22
 document.dispatchEvent(new Event('visibilitychange'))
 window.dispatchEvent(new Event('focus'))
 window.dispatchEvent(new Event('pageshow'))
 await wait(120)
 check(calls===before+1&&reads===local+1,'coalescing')
 check(api.status().page===1&&values().includes('78%')&&get('.quota').textContent.includes('78%'),'foreground')
 tab(2);await wait(10)
 const input=get('.find')
 input.focus();input.value='会话';input.dispatchEvent(new Event('input'));input.select()
 window.dispatchEvent(new Event('focus'));await wait(120)
 check(input===root.activeElement&&input.selectionEnd===2&&api.status().page===2,'search selection')
 tab(1)
 expires=Date.now()+300
 window.dispatchEvent(new Event('focus'));await wait(120)
 offline=true
 const expiring=calls
 await wait(350)
 check(calls===expiring+1&&values().endsWith('—,70%')&&get('.quota').textContent.includes('等待更新')&&api.status().failed,'expiry '+values())
 offline=false;expires=Date.now()+60000;used=0
 window.dispatchEvent(new Event('online'));await wait(120)
 check(!api.status().failed&&values().endsWith('100%,70%'),'recovery')
 const stale=active
 message({type:'mcp-notification',method:'account/updated'})
 api.update({...stale,usage:row})
 check(values()==='—,—,—,—,—','stale response '+values())
 api.dispose()
}

const tmp=mkdtempSync(join(tmpdir(),'inline-refresh-'))
try{
 const file=join(tmp,'test.html'),css=readFileSync(new URL('../src/inline.css',import.meta.url),'utf8')
 const args=[historyView,countdown,day,cycleView,forecast,quotaFeed].join(',')
 writeFileSync(file,`<meta charset="utf-8"><main data-composer-placement="home" data-composer-rows style="position:absolute;bottom:20px;width:900px;height:90px">
 <div data-codex-composer contenteditable="true">Draft</div><button style="position:absolute;right:40px">Auto</button></main>
 <pre></pre><script>
 const report=v=>document.querySelector('pre').textContent=v
 window.onerror=message=>report(message)
 ;(${exercise})(server=>(${install})(${JSON.stringify(css)},${args},server)).then(()=>report('PASS'),e=>report(e.message))
 </script>`)
 const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'
 const proc=spawnSync(chrome,['--headless','--no-first-run','--disable-background-networking','--disable-sync',
  '--disable-extensions','--disable-gpu','--no-default-browser-check','--user-data-dir='+join(tmp,'profile'),
  '--window-size=1280,850','--virtual-time-budget=2500','--dump-dom',pathToFileURL(file).href],
 {windowsHide:true,encoding:'utf8',timeout:20000})
 assert.equal(proc.status,0,proc.error?.message||proc.stderr.slice(0,300))
 assert.equal(proc.stdout.match(/<pre>(.*?)<\/pre>/)?.[1],'PASS')
 console.log('PASS blank / switch / foreground / search / expiry / recovery / stale response')
}finally{rmSync(tmp,{recursive:true,force:true,maxRetries:5})}
