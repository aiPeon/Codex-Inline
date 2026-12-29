import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir} from 'node:os'
import {SessionIndex} from './metrics.mjs'
import {panelStats} from './panel-stats.mjs'

const home=process.env.CODEX_HOME||join(homedir(),'.codex')
const state=join(process.env.CODEX_DASHBOARD_DATA||join(process.env.LOCALAPPDATA||homedir(),'CodexInline'),'panel.json')
const host='127.0.0.1'
function saved(){
 const {url}=JSON.parse(readFileSync(state,'utf8'))
 if(!/^http:\/\/127\.0\.0\.1:\d{1,5}\/[a-f0-9]{48}\/$/.test(url))throw Error('Invalid panel address')
 return url
}
async function serve(){
 const index=new SessionIndex(home)
 const base='/'+randomBytes(24).toString('hex')+'/'
 const files=new Map([
  ['',['text/html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Codex Dashboard</title><link rel="stylesheet" href="panel.css"></head><body><main></main><script type="module" src="panel.mjs"></script></body></html>']],
  ['panel.css',['text/css',readFileSync(new URL('./panel.css',import.meta.url))]],
  ['panel.mjs',['text/javascript',readFileSync(new URL('./panel.mjs',import.meta.url))]]
 ])
 let origin
 const server=createServer((req,res)=>{
  function send(status,body='',mime='text/plain'){
   res.writeHead(status,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"})
   res.end(body)
  }
  if(req.headers.host!==origin.host||!req.url.startsWith(base)||
   req.headers.origin&&req.headers.origin!==origin.origin)return send(403)
  const url=new URL(req.url,origin)
  const route=url.pathname.slice(base.length)
  if(req.method==='POST'&&route==='stop'&&req.headers['x-inline-command']==='stop'){
   send(200,'stopped')
   server.close()
   return
  }
  if(req.method!=='GET')return send(405)
  if(files.has(route)){
   const [type,body]=files.get(route)
   return send(200,body,type)
  }
  if(route==='status')return send(200,'inline')
  if(route!=='metrics')return send(404)
  try{
   index.refresh()
   send(200,JSON.stringify(panelStats(index,url.searchParams.get('thread'))),'application/json')
  }catch{send(500,'Unable to read local sessions')}
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,host,resolve))
 origin=new URL('http://'+host+':'+server.address().port+base)
 try{
  mkdirSync(dirname(state),{recursive:true})
  writeFileSync(state,JSON.stringify({url:origin.href}),{mode:0o600})
 }catch(error){server.close();throw error}
 server.on('close',()=>{
  try{if(saved()===origin.href)unlinkSync(state)}catch{}
 })
}

async function command(action){
 if(action==='serve')return serve()
 const url=saved(),stop=action==='stop'
 const result=await fetch(url+(stop?'stop':'status'),{redirect:'error',signal:AbortSignal.timeout(4000),
  method:stop?'POST':'GET',headers:stop?{'x-inline-command':'stop'}:{}})
 if(!result.ok||await result.text()!==(stop?'stopped':'inline'))throw Error('Panel unavailable')
 if(!stop)console.log(url)
}
command(process.argv[2]).catch(()=>{
 if(process.argv[2]!=='url')console.error('Inline panel unavailable. Check Node.js and local file permissions.')
 process.exitCode=1
})
