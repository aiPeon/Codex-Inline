// Only attach to the verified desktop listener supplied by Start-Inline.
export async function desktopPages({port}){
 if(!Number.isInteger(port)||port<1||port>65535)throw RangeError('Invalid desktop port')
 const host='127.0.0.1:'+port
 const response=await fetch('http://'+host+'/json/list',{redirect:'error',signal:AbortSignal.timeout(2000)})
 if(!response.ok)throw Error('Desktop discovery failed')
 const pages=await response.json()
 return pages.filter(page=>{
  if(page?.type!=='page'||typeof page.id!=='string'||!/^[\w.-]+$/.test(page.id))return false
  if(page.webSocketDebuggerUrl!=='ws://'+host+'/devtools/page/'+page.id)return false
  if(!URL.canParse(page.url))return false
  const url=new URL(page.url)
  return url.protocol==='app:'&&url.host==='-'&&!url.username&&!url.password&&url.pathname==='/index.html'
   &&!url.searchParams.get('initialRoute')?.startsWith('/avatar-overlay')
 })
}

// A single connection can serve multiple evaluations in an acceptance check.
export async function withTarget(page,action){
 const socket=new WebSocket(page.webSocketDebuggerUrl)
 const calls=new Map()
 let id=0
 function rejectAll(){
  for(const request of calls.values())request.reject(Error('Desktop disconnected'))
  calls.clear()
 }
 socket.onclose=socket.onerror=rejectAll
 socket.onmessage=event=>{
  const message=JSON.parse(event.data)
  const call=calls.get(message.id)
  if(!call)return
  calls.delete(message.id)
  const error=message.error?.message||message.result?.exceptionDetails?.exception?.description
  if(error||message.result?.exceptionDetails)call.reject(Error(error||'Desktop evaluation failed'))
  else call.resolve(message.result?.result?.value)
 }
 async function evaluate(expression){
  if(socket.readyState!==WebSocket.OPEN)throw Error('Desktop disconnected')
  const key=++id
  let timer
  try{
   return await new Promise((resolve,reject)=>{
    calls.set(key,{resolve,reject})
    timer=setTimeout(()=>reject(Error('Desktop evaluation timed out')),10000)
    socket.send(JSON.stringify({id:key,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}))
   })
  }finally{clearTimeout(timer);calls.delete(key)}
 }
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Desktop connection timed out')),3000)
   socket.onopen=()=>{clearTimeout(timer);resolve()}
   socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Desktop unavailable'))},{once:true})
  })
  return await action(evaluate)
 }finally{socket.close()}
}
