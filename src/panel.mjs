const words={
 'zh-CN':[
  'Codex 用量仪表盘','当前或最近会话','速度','缓存','上下文','用量','配额','语言','估算吞吐量','会话加权速度',
  '最近一次响应','模型耗时','最近一轮工具耗时','首 Token 延迟','模型耗时包含请求延迟。','缓存输入','输入','上下文窗口',
  '采样','总计','输出','当前会话','子代理','账户历史 · UTC+8','今天','本周','本月','按模型统计',
  '用量来自本地可见的会话日志。','5 小时','7 天','重置','等待新采样','等待会话','连接中断','运行中','分钟'
 ],
 'zh-TW':[
  'Codex 用量儀表板','目前或最近工作階段','速度','快取','上下文','用量','配額','語言','估算吞吐量','工作階段加權速度',
  '最近一次回應','模型耗時','最近一輪工具耗時','首 Token 延遲','模型耗時包含請求延遲。','快取輸入','輸入','上下文視窗',
  '取樣','總計','輸出','目前工作階段','子代理','帳戶歷史 · UTC+8','今天','本週','本月','依模型統計',
  '用量來自本機可見的工作階段記錄。','5 小時','7 天','重設','等待新取樣','等待工作階段','連線中斷','執行中','分鐘'
 ],
 en:[
  'Codex usage dashboard','Current or latest session','Speed','Cache','Context','Usage','Quota','Language','Estimated throughput','Weighted session',
  'Latest response','Model elapsed','Last turn tools','First token','Model time includes request latency.','Cached input','Input','Context window',
  'Sample','Total','Output','Current session','Subagents','Account history · UTC+8','Today','This week','This month','By model',
  'Usage includes locally available session logs.','5 hours','7 days','Reset','Waiting for a new sample','Waiting for a session','Disconnected','Running','min'
 ]
}
let locale='zh-CN',active=0,data={},offline=false,version=0
try{
 const saved=localStorage.getItem('codex-dashboard-language')
 if(Object.hasOwn(words,saved))locale=saved
}catch{}
function add(parent,tag,text){
 const child=document.createElement(tag)
 if(text!==undefined)child.textContent=text
 parent.append(child)
 return child
}
const main=document.querySelector('main'),bar=add(main,'aside'),card=add(main,'section')
const header=add(card,'header'),title=add(header,'strong'),status=add(header,'span')
const picker=add(card,'select'),tabs=add(card,'nav'),body=add(card,'article'),footer=add(card,'footer')
function button(parent,text,action){
 const el=add(parent,'button',text)
 el.onclick=action
 return el
}
const icons=['↗','◈','◉','▤','◷']
const controls=icons.map((icon,i)=>{
 function select(){active=i;render()}
 const top=button(bar,'',select)
 add(top,'span',icon)
 return {top,label:add(top,'b'),tab:button(tabs,'',select)}
})
const language=add(footer,'span')
for(const [key,name] of [['en','English'],['zh-CN','简体中文'],['zh-TW','繁體中文']]){
 button(footer,name,()=>{
  locale=key
  try{localStorage.setItem('codex-dashboard-language',locale)}catch{}
  render()
 })
}
function render(){
 const w=words[locale],{usage:u={},speed:s={},context:c,quota=[],history={},threads=[]}=data
 const fmt=n=>Number.isFinite(n)?n.toLocaleString(locale,{maximumFractionDigits:1}):'—'
 const pct=n=>Number.isFinite(n)?fmt(n)+'%':'—'
 const speed=n=>Number.isFinite(n)?fmt(n)+' tok/s':'—'
 const seconds=n=>Number.isFinite(n)?fmt(n/1000)+' s':'—'
 const date=n=>n?new Date(n).toLocaleString(locale,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'—'
 const cache=pct(u.cached/u.input*100)
 const values=[speed(s.average),cache,pct(c?.percent),fmt(u.total),quota.map(q=>q.expired?'—':pct(q.remaining)).join(' / ')||'—']
 document.documentElement.lang=locale
 title.textContent=w[0]
 status.textContent=offline?w[34]:[data.model,data.running&&w[35]].filter(Boolean).join(' · ')||(!data.selected?w[33]:'')
 language.textContent=w[7]
 picker.ariaLabel=w[1]
 if(document.activeElement!==picker){
  const selected=picker.value
  picker.replaceChildren(new Option(w[1],''))
  for(const {id,at,model} of threads)picker.add(new Option([model,date(at),id.slice(0,8)].filter(Boolean).join(' · '),id))
  if(threads.some(t=>t.id===selected))picker.value=selected
 }
 controls.forEach(({top,label,tab},i)=>{
  label.textContent=values[i]
  top.title=tab.textContent=w[2+i]
  tab.ariaPressed=String(active===i)
 })
 body.replaceChildren()
 function line(label,value){
  const el=add(body,'div')
  add(el,'span',label)
  add(el,'b',value)
 }
 function meter(label,value){
  line(label,pct(value))
  const el=add(body,'progress')
  el.max=100
  el.value=value||0
 }
 if(active===0){
  add(body,'strong',w[8])
  ;[speed(s.average),speed(s.latest),seconds(s.modelMs),seconds(s.tools),seconds(s.ttft)].forEach((v,i)=>line(w[i+9],v))
  add(body,'small',w[14])
 }else if(active===1){
  meter(w[3],u.cached/u.input*100)
  line(w[15],fmt(u.cached));line(w[16],fmt(u.input))
 }else if(active===2){
  meter(w[4],c?.percent)
  line(w[17],fmt(c?.used)+' / '+fmt(c?.limit))
  line(w[18],date(c?.at))
 }else if(active===3){
  line(w[19],fmt(u.total));line(w[16],fmt(u.input));line(w[20],fmt(u.output));line(w[21],fmt(u.local))
  if(u.delegated)line(w[22],fmt(u.delegated))
  add(body,'strong',w[23])
  ;[history.day,history.week,history.month].forEach((n,i)=>line(w[24+i],fmt(n)))
  add(body,'strong',w[27])
  for(const [name,n] of data.models||[])line(name||'—',fmt(n))
  add(body,'small',w[28])
 }
 if(active===2||active===4){
  add(body,'strong',w[6])
  if(!quota.length)add(body,'small',w[32])
  for(const q of quota){
   const window=q.minutes===300?w[29]:q.minutes===10080?w[30]:q.minutes+' '+w[36]
   const label=q.id==='codex'?window:q.name+' · '+window
   if(q.expired)line(label,w[32])
   else meter(label,q.remaining)
   add(body,'small',w[31]+' '+date(q.reset)+' · '+w[18]+' '+date(q.at))
  }
 }
}
let timer
async function refresh(){
 clearTimeout(timer)
 const request=++version
 try{
  const response=await fetch('metrics?thread='+encodeURIComponent(picker.value),{signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error()
  const result=await response.json()
  if(request!==version)return
  data=result
  offline=false
 }catch{if(request!==version)return;offline=true}
 render()
 timer=setTimeout(refresh,document.hidden?15000:2000)
}
picker.onchange=refresh
document.addEventListener('visibilitychange',refresh)
render()
refresh()
