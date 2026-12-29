export function countdown(ms){
 if(!Number.isFinite(ms)||ms<=0)return '—'
 const m=Math.floor(ms/60000),h=Math.floor(m/60)
 const pad=n=>String(n).padStart(2,'0')
 if(h>=24)return Math.floor(h/24)+'d'+pad(h%24)+'h'
 if(h)return h+'h'+pad(m%60)+'m'
 return m?m+'m':'<1m'
}

// Serialized by the worker. Keep all browser dependencies explicit.
export function install(css,historyView,countdown,day,cycleView,forecast,quotaFeed,desktopServer){
 const key='__codexInlineV2'
 window[key]?.dispose()
 const host=document.createElement('span'),shadow=host.attachShadow({mode:'open'})
 host.dataset.usageInline=''
 const controller=new AbortController(),signal=controller.signal
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 function el(tag,parent,txt,cls){
  const n=document.createElement(tag)
  if(tag==='button')n.type='button'
  if(txt!=null)n.textContent=txt
  if(cls)n.className=cls
  parent.append(n)
  return n
 }
 function set(n,v){if(n.textContent!==v)n.textContent=v}
 function button(parent,label,click,cls){
  const b=el('button',parent,label,cls)
  b.onclick=click
  return b
 }
 el('style',shadow,css)
 const bar=el('div',shadow,null,'bar')
 const panel=el('section',shadow)
 panel.popover='manual'
 panel.setAttribute('role','dialog')
 panel.ariaLabel='用量详情'
 let current,footer,model,last={},ready=false,frame=0,revision=0
 let blank=false,account=null,foreground,due=0,expiry=''
 const recent=new Map()
 const feed=quotaFeed(signal,desktopServer,state=>{
  if(state.account!==account){
   account=state.account
   revision++;recent.clear();last={};changes=[];ready=false;expiry=''
   syncTitles();history.reset();cycles.reset()
   if(footer){paint();place()}
  }
  request(false)
 })
 function request(refresh){
  if(current===undefined)return
  window.__requestCodexUsage(JSON.stringify({id:current,revision,refresh,...feed.state()}))
 }
 let anchor=-1,page=-1,pinned=false,blocked=-1,leave,exit,tick,originFocus
 const triggers=[0,1].map(i=>{
  const b=button(bar,'',e=>{
   if(anchor===i&&pinned){blocked=i;close(true);return}
   originFocus=e.detail===0?b:document.activeElement
   show(i,i,true)
   if(!e.detail)tabs[i].focus({preventScroll:true})
  })
  b.ariaExpanded='false'
  b.onpointerenter=()=>{clearTimeout(leave);if(!pinned&&blocked!==i)show(i,i,false)}
  b.onpointerleave=()=>{blocked=-1;later()}
  return b
 })
 const paths=['','M2 5l6-3 6 3-6 3zM2 8l6 3 6-3M2 11l6 3 6-3',
  'M8 1.5a6.5 6.5 0 1 0 .01 0M8 4v4l2.8 1.6',
  'M3 3h10q1 0 1 1v9q0 1-1 1H3q-1 0-1-1V4q0-1 1-1M5 1.5v3M11 1.5v3M2 7h12M5 10h1M9 10h1']
 const fields=paths.map((path,i)=>{
  const pair=el('span',triggers[i>>1],null,i===1?'pair cache':'pair')
  if(i){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   svg.setAttribute('viewBox','0 0 16 16')
   const p=document.createElementNS(svg.namespaceURI,'path')
   p.setAttribute('d',path);svg.append(p);pair.append(svg)
  }else el('i',pair)
  return {value:el('span',pair,'—'),time:i>1?el('span',pair,'—','muted'):null}
 })
 const totalPair=el('span',triggers[0],null,'pair session-total')
 el('span',totalPair,'Σ','muted-symbol')
 const totalValue=el('span',totalPair,'—')
 const nav=el('nav',panel)
 const tabs=['上下文','额度','历史','周期'].map((t,i)=>button(nav,t,()=>show(anchor,i,true)))
 const pages=tabs.map(()=>el('div',panel,null,'page'))
 const fmt=n=>n==null?'—':n>=1e9?+(n/1e9).toFixed(2)+'B':n>=1e6?+(n/1e6).toFixed(2)+'M':n>=1000?+(n/1000).toFixed(1)+'K':String(n)
 const line=(parent,label)=>{
  const row=el('div',parent,null,'line')
  el('span',row,label,'muted')
  return el('span',row)
 }
 const track=parent=>el('div',el('div',parent,null,'track'))
 const context=pages[0],quota=pages[1]
 const used=line(context,'当前上下文已用'),meter=track(context)
 used.className='hero'
 const limit=el('div',context,null,'muted')
 el('hr',context)
 const segments=el('div',context,null,'segments')
 const segmentItems=['首轮','读取','思考','写入'].map((label,i)=>{
  const cell=el('div',segments)
  const color=['#e4a12a','#448def','#00ae88','#ed773a'][i]
  cell.style.borderColor=color
  el('span',cell,label,'muted')
  const part=el('span',meter.parentElement)
  part.style.background=color
  return {part,num:el('strong',cell),pct:el('span',cell,null,'muted')}
 })
 segments.title='估算当前窗口构成，百分比以窗口上限为分母。读取为扣除首轮和生成后的余额。'
 const hit=line(context,'缓存命中率')
 const perf=el('div',context,null,'facts')
 const facts=['首字时间','回复速度','平均速度','上轮耗时','压缩次数','本轮请求'].map(label=>{
  const cell=el('div',perf)
  el('div',cell,label,'muted');return el('strong',cell)
 })
 perf.title='首字与耗时为最近结束的轮次。速度按有计时的回复文本计算，平均速度按时长加权。'
 const turnUsage=line(context,'本轮思考 / 其他输出'),output=line(context,'累计请求 / Tokens')
 const sampled=el('small',context)
 const grid=el('div',quota,null,'quota')
 for(const h of ['窗口','剩余','倒计时','本地重置时间'])el('span',grid,h,'muted')
 const slots=['5 小时','每周'].map(label=>{
  el('strong',grid,label)
  const cell=el('div',grid)
  return {value:el('strong',cell),bar:track(cell),time:el('span',grid),reset:el('span',grid)}
 })
 const stamp=el('small',quota)
 const rank=el('div',quota,null,'ranking')
 pages[2].classList.add('history')
 pages[3].classList.add('cycles')
 const cycles=cycleView(pages[3],{el,button,fmt,date,forecast,current:()=>current,active:()=>page===3,
  expand:value=>{if(page===3)panel.classList.toggle('wide',value)}})
 const history=historyView(pages[2],{el,button,day,active:()=>page===3?-1:page,current:()=>current,quota:rank,fmt,open:j=>show(anchor,j,true,true)})
 function position(){
  if(page<0)return
  const r=bar.getBoundingClientRect()
  const top=footer.getBoundingClientRect().top
  const edge=top>130?Math.min(r.top,top):r.top
  panel.style.bottom=Math.max(8,innerHeight-edge+8)+'px'
  panel.style.maxHeight=Math.max(0,edge-16)+'px'
  const width=innerWidth>=732?708:354
  panel.style.setProperty('--wide',width+'px')
  const left=Math.max(8,Math.min(r.right-354,innerWidth-width-8))
  panel.style.left=left+'px'
 }
 function show(i,j,pin,drill=false){
  clearTimeout(leave);clearTimeout(exit)
  if(pin)originFocus??=document.activeElement
  anchor=i;page=j;pinned=pin
  triggers.forEach((b,k)=>b.ariaExpanded=String(i===k))
  tabs.forEach((b,k)=>{b.ariaPressed=String(k===j);pages[k].hidden=k!==j})
  panel.classList.toggle('wide',j===2)
  position()
  if(!panel.matches(':popover-open'))panel.showPopover()
  panel.inert=false
  panel.classList.add('open')
  if(j===3)cycles.home()
  else if(j===2&&!drill)history.home()
  else if(j>0)history.refresh()
 }
 function close(restore=false,instant=false){
  clearTimeout(leave);clearTimeout(exit)
  if(restore&&shadow.activeElement)originFocus?.focus?.({preventScroll:true})
  anchor=page=-1;pinned=false;originFocus=null
  triggers.forEach(b=>b.ariaExpanded='false')
  panel.classList.remove('open')
  panel.inert=true
  const hide=()=>{if(page<0&&panel.matches(':popover-open'))panel.hidePopover()}
  if(instant||motion.matches)hide()
  else{
   exit=setTimeout(hide,130)
   const fade=panel.getAnimations().find(a=>a.transitionProperty==='opacity')
   if(fade)fade.finished.then(hide,()=>{})
   else hide()
  }
 }
 function later(){
  clearTimeout(leave)
  if(!pinned)leave=setTimeout(()=>close(),210)
 }
 panel.onpointerenter=()=>clearTimeout(leave)
 panel.onpointerleave=later
 panel.onpointerdown=()=>{pinned=true;originFocus??=document.activeElement}
 shadow.addEventListener('mousedown',e=>{if(!e.target.closest('input,select'))e.preventDefault();e.stopPropagation()})
 shadow.addEventListener('click',e=>e.stopPropagation())
 addEventListener('pointerdown',e=>{if(page>=0&&!e.composedPath().includes(host))close()},{capture:true,signal})
 for(const event of ['keydown','keyup'])addEventListener(event,e=>{
  if(page>=0&&e.key==='Escape'){
   e.preventDefault();e.stopPropagation();blocked=anchor;close(true)
   if(!triggers[blocked]?.matches(':hover'))blocked=-1
  }
 },{capture:true,signal})
 shadow.addEventListener('keydown',e=>e.stopPropagation())
 shadow.addEventListener('focusin',e=>{
  if(page>=0&&panel.contains(e.target))pinned=true
 })
 const pct=n=>Number.isFinite(n)?Number(n.toFixed(1))+'%':'—'
 const num=n=>n==null?'—':n.toLocaleString('zh-CN')
 function date(t){
  if(!t)return '—'
  const d=new Date(t)
  return day(t).slice(d.getFullYear()===new Date().getFullYear()?5:0).replaceAll('-','/')+' '+d.toTimeString().slice(0,5)
 }
 function paint(){
  const {context:c,usage:u,quota:q=[]}=last,now=Date.now()
  const windows=[300,10080].map(m=>q.find(x=>x.minutes===m))
  const values=[c?.percent??(blank?0:null),u?.input?100*u.cached/u.input:null]
  let next=60000-now%60000
  function fill(n,v,color){
   n.style.width=Math.min(100,v||0)+'%'
   n.style.background=color
  }
  set(used,pct(values[0]))
  fill(meter,values[0],values[0]>=85?'#d89335':'#528ae7')
  set(limit,c?num(c.used)+' / '+num(c.limit)+' tokens':blank?'0 tokens':'等待当前对话的用量记录')
  const {stats={},turn={}}=last
  const dur=n=>n==null?'—':(n/1000).toFixed(2)+'s'
  const speed=n=>n?n.toFixed(1)+' t/s':'—'
  meter.hidden=!!stats.segments
  segmentItems.forEach(({num:n,pct:p,part},i)=>{
   const v=stats.segments?.[i],percent=c&&v!=null?v*100/c.limit:null
   set(n,fmt(v));set(p,pct(percent));part.style.width=(percent||0)+'%'
  })
  facts.forEach((field,i)=>set(field,[dur(stats.ttft),speed(stats.speed),speed(stats.avg),dur(stats.wall),stats.compress??'—',turn.requests||'—'][i].toString()))
  set(turnUsage,turn.requests?fmt(turn.reasoning)+' / '+fmt(turn.output-turn.reasoning):'—')
  set(hit,pct(values[1])+(u?.input?'   ·   '+fmt(u.cached)+' / '+fmt(u.input):''))
  const sessionTotal=u?.at?u.total:blank?0:null
  set(totalValue,fmt(sessionTotal))
  totalPair.title='本会话累计 '+num(sessionTotal)+' tokens'
  set(output,u?.at?u.requests+' 次  ·  '+fmt(sessionTotal):blank?'0 次  ·  0':'—')
  output.title=totalPair.title
  history.windows(windows)
  set(sampled,last.error?'读取失败':blank?'新会话':'构成为估算值 · 占窗口上限比例 · '+date(Math.max(u?.at||0,c?.at||0)))
  windows.forEach((x,i)=>{
   const s=slots[i],ms=x?.reset==null?null:x.reset-now,expired=ms!==null&&ms<=0
   const v=expired?null:x?.remaining
   values.push(v)
   if(ms>0)next=Math.min(next,ms,ms%60000+1)
   set(s.value,pct(v));fill(s.bar,v,v<15?'#dc933e':'#23ab90')
   set(s.time,countdown(ms));set(fields[i+2].time,countdown(ms))
   set(s.reset,expired?'等待更新':x?date(x.reset):'暂无记录')
  })
  set(stamp,(last.failed?'额度查询失败 · ':last.error?'日志读取失败 · ':'')+'最近采样  '+date(Math.max(0,...q.map(x=>x.at))))
  fields[0].value.parentNode.style.setProperty('--used',Math.min(100,values[0]||0)+'%')
  fields.forEach(({value},i)=>{value.dataset.full=pct(values[i]);value.dataset.short=pct(values[i]==null?null:Math.round(values[i]))})
  triggers[0].ariaLabel='上下文已用 '+pct(values[0])+'，本会话缓存命中率 '+pct(values[1])+'，'+totalPair.title
  triggers[1].ariaLabel=slots.map((s,i)=>(i?'每周':'5 小时')+'剩余 '+s.value.textContent+'，重置倒计时 '+s.time.textContent).join('，')
  clearTimeout(tick)
  due=now+next
  if(current!==undefined)tick=setTimeout(wake,next)
  const expired=windows.filter(x=>x?.reset!=null&&x.reset<=now).map(x=>x.reset).join()
  if(expired!==expiry){
   expiry=expired
   if(expired&&!document.hidden)resume()
  }
 }
 function wake(){
  if(!footer)return
  if(Date.now()-due>2000)resume()
  paint();place();history.midnight();cycles.wake()
 }
 function resume(){
  if(document.hidden||foreground)return
  foreground=setTimeout(()=>{
   if(!document.hidden){
    const before=revision
    sync()
    if(footer&&before===revision){wake();request(true);feed.refresh()}
   }
   foreground=null
  },60)
 }
 for(const event of ['focus','pageshow','online'])addEventListener(event,resume,{signal})
 for(const event of ['visibilitychange','resume'])document.addEventListener(event,resume,{signal})
 function uuid(s){return s?.match(/^(?:local:)?([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i)?.[1]||''}
 function visible(n){return n.getClientRects().length&&n.getBoundingClientRect().width>0}
 function resolve(f){
  const pane=f.closest('[data-thread-find-composer]')||f.closest('[data-codex-composer-reference-drop-target]')||f
  const own=uuid(pane.querySelector('[data-above-composer-conversation-id]')?.dataset.aboveComposerConversationId)||uuid(f.closest('[data-conversation-id]')?.dataset.conversationId)
  const rows=[...document.querySelectorAll('[data-app-action-sidebar-thread-active=true],[data-app-action-sidebar-thread-row][aria-current=page]')]
  const ids=new Set(rows.map(e=>uuid(e.dataset.appActionSidebarThreadId)).filter(Boolean))
  return own||(ids.size===1?[...ids][0]:'')
 }
 const resize=new ResizeObserver(()=>{bar.fitKey=null;schedule()})
 function place(){
  if(!footer?.isConnected||!model?.isConnected)return
  const warning=model.matches('aside[role=alert]')
  const f=footer.getBoundingClientRect(),r=model.getBoundingClientRect()
  const left=Math.max(f.left+6,...[...footer.querySelectorAll('button')].filter(visible).map(n=>n.getBoundingClientRect()).filter(x=>x.right<=r.left+1&&Math.abs(x.bottom-r.bottom)<12).map(x=>x.right))
  host.style.display='flex'
  host.style.position=warning?'relative':'absolute'
  host.style.margin=warning?'0 0 4px':'0'
  const gap=warning?Math.min(f.width,host.clientWidth)-4:r.left-left-12
  const key=[gap,warning,totalValue.textContent,...fields.map(({value,time})=>value.dataset.full+time?.textContent)].join('|')
  if(bar.fitKey!==key){
   bar.fitKey=key
   for(let mode=0;mode<=6;mode++){
    bar.dataset.mode=mode
    if(mode<=1)fields.forEach(({value})=>set(value,mode?value.dataset.short:value.dataset.full))
    if(bar.getBoundingClientRect().width<=gap)break
   }
  }
  if(bar.offsetWidth>gap||r.width<10){
   host.style.display='none'
   if(page>=0)close(false,true)
   return
  }
  const origin=host.offsetParent?.getBoundingClientRect()
  host.style.left=warning||!origin?'':r.left-origin.left-bar.offsetWidth-6+'px'
  host.style.top=warning||!origin?'':r.top-origin.top+(r.height-host.offsetHeight)/2+'px'
  position()
 }
 let changes=[]
 const style=el('style',document.head,'[data-inline-pending]{font-size:0!important}[data-inline-pending]::after{content:attr(data-inline-pending);font-size:var(--inline-size)}')
 function clearPending(n){
  delete n.dataset.inlinePending
  n.style.removeProperty('--inline-size')
 }
 function syncTitles(){
  if(!changes.length&&!document.querySelector('[data-inline-pending]'))return
  const rows=[...document.querySelectorAll('[data-app-action-sidebar-thread-row]')]
  const matches=new Set()
  for(const row of rows){
   const n=row.querySelector('[dir] > span:only-child')||row.querySelector('[dir] > span')
   if(!n||n.children.length)continue
   const id=uuid(row.dataset.appActionSidebarThreadId)
   const hit=changes.filter(([key,old])=>old===n.textContent.trim()&&(!id||id===key))
   if(hit.length!==1)continue
   matches.add(n)
   if(!n.dataset.inlinePending)n.style.setProperty('--inline-size',getComputedStyle(n).fontSize)
   if(n.dataset.inlinePending!==hit[0][2])n.dataset.inlinePending=hit[0][2]
  }
  document.querySelectorAll('[data-inline-pending]').forEach(n=>{if(!matches.has(n))clearPending(n)})
 }
 function sync(){
  frame=0
  syncTitles()
  const editor=[...document.querySelectorAll('[data-codex-composer][contenteditable=true]')].find(visible)
  const warning=!editor&&[...document.querySelectorAll('aside[role=alert]')].find(n=>visible(n)&&/另一个应用|another app/i.test(n.textContent))
  const f=warning?warning.parentElement:editor?.closest('[data-composer-rows],[class*="ComposerLayoutFooter-"]')
  const m=warning||f&&[...f.querySelectorAll('button')].find(n=>visible(n)&&(/^(gpt|o[134]|codex|auto|自动)/i.test(n.innerText.trim())||n.closest('[class*="composer-control"]')&&n.innerText.trim()))
  if(!m){close(false,true);clearTimeout(tick);host.remove();footer=model=null;ready=false;resize.disconnect()
   if(current!==undefined){current=undefined;blank=false;revision++;last={}}
   return}
  let changed=footer!==f||model!==m||host.parentNode!==f
  if(changed){
   footer=f;model=m;resize.disconnect();resize.observe(f);resize.observe(m)
   if(warning)f.insertBefore(host,warning)
   else{
    if(getComputedStyle(f).position==='static')f.style.position='relative'
    f.append(host)
   }
  }
  const home=!warning&&f.closest('[data-composer-placement]')?.dataset.composerPlacement==='home'
  const id=home?'':warning?uuid([...document.querySelectorAll('[data-app-action-sidebar-thread-active=true]')].find(n=>n.dataset.appActionSidebarThreadId)?.dataset.appActionSidebarThreadId)||resolve(f):resolve(f)
  if(current!==id||blank!==home){
   blank=home;current=id;revision++;ready=false
   close(false,true);blocked=-1;history.reset();cycles.reset()
   last={...recent.get(id),quota:last.quota||feed.state().quota,failed:feed.state().failed}
   paint();request(true);feed.refresh()
  }else if(changed){
   paint();request(false)
  }
  place()
 }
 function schedule(){if(!frame){frame=1;queueMicrotask(()=>{if(frame)sync()})}}
 const obs=new MutationObserver(records=>{
  if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n!==host&&(n.contains(footer)||n.contains(model)||n.matches('[data-app-action-sidebar-thread-row],[data-codex-composer],button')||n.querySelector('[data-codex-composer],[data-app-action-sidebar-thread-active=true],button')))))schedule()
 })
 obs.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-app-action-sidebar-thread-active','data-app-action-sidebar-thread-id','data-above-composer-conversation-id','data-conversation-id','data-composer-placement','aria-current','data-composer-rows']})
 addEventListener('resize',schedule)
 const api=window[key]={
  history:history.receive,cycles:cycles.receive,
  update(data){
   if(current!==data.id||revision!==data.revision)return
   const changed=last.version!==data.version||last.error!==data.error||last.quota?.some(q=>!data.quota?.some(x=>q.minutes===x.minutes&&q.reset===x.reset))||last.quota?.length!==data.quota?.length
   if(data.changes){changes=data.changes;syncTitles()}
   if(data.error||!data.usage?.at&&!data.context){
    const cached=recent.get(current)
    if(cached)data={...data,...cached}
   }else if(current){
    const {context,usage,stats,turn}=data
    if(recent.size>=24)recent.delete(recent.keys().next().value)
    recent.set(current,{context,usage,stats,turn})
   }
   last=data;ready=!!account&&!data.error
   if(footer){paint();place()}
   if(changed){if(page===3)cycles.refresh();else if(page>=1)history.refresh()}
  },
  status(){return {build:13,page,pinned,current,ready,revision,blank,failed:last.failed,mounted:!!host.offsetWidth,values:[...bar.querySelectorAll("[data-full],.session-total span:last-child")].map(n=>n.textContent),x:host.getBoundingClientRect().x,y:host.getBoundingClientRect().y,model:model?.getBoundingClientRect().x}},
  dispose(){document.querySelectorAll('[data-inline-pending]').forEach(clearPending);style.remove();controller.abort();close(false,true);clearTimeout(tick);clearTimeout(foreground);obs.disconnect();resize.disconnect();frame=0;removeEventListener('resize',schedule);host.remove();delete window[key]}
 }
 sync();return api.status()
}
