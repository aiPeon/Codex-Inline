import {createFlight} from './orbit/flight.mjs'
import {starAtlas} from './orbit/atlas.mjs'
import {orbitTrails} from './orbit/trails.mjs'
import {createBody} from './orbit/body.mjs'
import {readFileSync} from 'node:fs'

// A separate mount lets the usage bar run with the stock picker.
export function orbitScript(){
 const read=file=>readFileSync(new URL('./orbit/'+file,import.meta.url))
 const art=Object.fromEntries(['solar','space','spiral','horizon'].map(k=>[k,'data:image/webp;base64,'+read(k+'.webp').toString('base64')]))
 for(const [k,path] of Object.entries({moon:'moon.jpg',day:'day.jpg',night:'night.png'}))
  art[k]='data:image/'+(k==='night'?'png':'jpeg')+';base64,'+read(path).toString('base64')
 art.clouds='data:image/webp;base64,'+read('terra/clouds.webp').toString('base64')
 art.loop='data:video/mp4;base64,'+read('terra/loop.mp4').toString('base64')
 art.drift=JSON.parse(read('terra/drift.json'))
 art.frames=['','r'].flatMap(prefix=>Array.from({length:48},(_,i)=>
  'data:image/webp;base64,'+read('terra/'+prefix+(24+i)+'.webp').toString('base64')))
 return '('+installOrbit+')('+JSON.stringify(art)+','+JSON.stringify(read('picker.css').toString())+','+createBody+','+createFlight+','+orbitTrails+','+starAtlas+','+JSON.stringify(read('body.frag').toString())+')'
}

function installOrbit(art,css,createBody,createFlight,orbitTrails,starAtlas,fragment){
 const atlas=starAtlas(art)
 window.__inlineOrbit?.dispose()
 const warmup=requestIdleCallback(()=>atlas.prepare().catch(()=>{}))
 const menuSelector='[role="menu"][data-state="open"][class*="ModelPickerDropdownContent"]'
 const order=['Luna','Terra','Sol','Astra']
 const unavailable=node=>!node||node.matches('[aria-disabled=true],[data-disabled],:disabled')
 const versions=new Intl.Collator('en',{numeric:true})
 function latest(group){
  return group.filter(o=>!unavailable(o.node)).sort((a,b)=>versions.compare(b.label,a.label))[0]
 }
 const style=document.createElement('style')
 style.textContent='[data-orbit-menu]{padding:0!important;background:#fff!important;width:320px!important;min-width:0!important;border-radius:17px!important} [data-orbit-menu]>:not([data-orbit-picker]){position:absolute!important;opacity:0!important;pointer-events:none!important;inset:0!important;overflow:hidden!important} [data-orbit-menu]>:not([data-orbit-picker]) *{pointer-events:none!important}'
 document.head.append(style)
 let active,skip
 function read(menu){
  const trigger=document.getElementById(menu.getAttribute('aria-labelledby'))
  if(!trigger?.closest('[data-composer-rows],[class*="ComposerLayoutFooter-"]')||trigger.getAttribute('aria-controls')!==menu.id)return
  const rows=[...menu.querySelectorAll('[role=menuitemradio]')].map(node=>{
   const hit=node.textContent.trim().match(/^GPT-[\d.]+\s+(Luna|Terra|Sol|Astra)\b/i)
   return hit&&{node,label:hit[0],family:order.find(k=>k.toLowerCase()===hit[1].toLowerCase()),selected:node.getAttribute('aria-checked')==='true'}
  }).filter(Boolean)
  const current=rows.find(o=>o.selected)
  const slider=menu.querySelector('[data-reasoning-slider][role=menuitem]')
  const infinity=menu.querySelector('[data-reasoning-slider][role=menuitemcheckbox]')
  const on=infinity?.getAttribute('aria-checked')==='true'
  const status=menu.querySelector('[role=status]')?.textContent||''
  const match=status.match(/第\s*(\d+)\s*项，共\s*(\d+)/)||status.match(/(\d+) of (\d+)/i)
  if(!current||!slider||!match||!trigger.innerText.includes(current.family))return
  const pos=Number(match[1]),total=Number(match[2])-Number(!!infinity)
  if(infinity&&Number(infinity.parentElement.dataset.singleTick)!==total)return
  if(total<1||on&&pos!==total+1)return
  if(pos<1||!on&&total<pos||total>8)return
  const ticks=[...slider.querySelectorAll('[data-locked]')]
  if(ticks.length&&ticks.length!==total)return
  if(ticks.some(t=>t.dataset.locked==='true'))return
  const groups=order.map(k=>rows.filter(o=>o.family===k)).filter(g=>g.length)
  const index=groups.findIndex(g=>g.includes(current))
  const fast=menu.querySelector('[role=menuitemcheckbox][aria-label="快速"],[role=menuitemcheckbox][aria-label="Fast"]')
  const reset=menu.querySelector('[aria-label="重置为默认"],[aria-label="Reset to default"]')
  const label=menu.querySelector('[class*="ViewToggleEffortLabel"]')?.textContent.trim()||trigger.innerText.trim().split(/\s+/)[2]
  const english=/ of /i.test(status)
  const defaults=english?['Light','Medium','High','Extra High','Max','Ultra']:['轻度','中','高','极高','Max','Ultra']
  const labels=new Map([...trigger.querySelectorAll('[data-reasoning-effort]')].map(el=>[el.dataset.reasoningEffort,el.textContent.trim()]))
  const keys=['low','medium','high','xhigh','max','ultra']
  // Native ticks may expose only their React key (model:effort), even for nonconsecutive subsets.
  const ids=ticks.map(tick=>{
   const fiber=Object.keys(tick).find(k=>k.startsWith('__reactFiber$'))
   return tick.dataset.reasoningEffort||tick[fiber]?.key?.split(':').pop()
  })
  const efforts=Array.from({length:total},(_,i)=>{
   if(!on&&i===pos-1&&label)return label
   const native=ticks[i]?.getAttribute('aria-label')||ticks[i]?.title
   if(native)return native
   const key=ids[i]||(total===keys.length?keys[i]:null)
   if(key&&labels.get(key))return labels.get(key)
   if(keys.includes(key))return defaults[keys.indexOf(key)]
   return english?'Level '+(i+1):'第 '+(i+1)+' 档'
  })
  return {trigger,groups,current,index,slider,pos,total,infinity,on,fast,reset,label,efforts}
 }
 function attach(menu,state){
  const host=document.createElement('div')
  host.dataset.orbitPicker=''
  const root=host.attachShadow({mode:'open'})
  root.innerHTML='<style>'+css+'</style><section><canvas id="stars" width="640" height="660"></canvas><header><button id="fast" title="快速模式">ϟ</button><strong></strong><button id="reset" title="重置为默认">↺</button></header><button id="title" title="打开原生选项与其他版本"></button><div id="sky"><canvas id="body" width="640" height="444"></canvas><canvas id="trails" width="640" height="444"></canvas></div><footer><div id="levels"></div><button id="infinite" aria-label="持续">∞</button></footer></section>'
  const get=s=>root.querySelector(s),sky=get('#sky'),levels=get('#levels')
  const canvas=get('#body'),body=createBody(canvas,art,fragment,orbitTrails(get('#trails'),atlas),fallback,createFlight)
  if(!body){skip=menu;return}
  const ctx=get('#stars').getContext('2d')
  for(let i=0;i<190;i++){
   ctx.fillStyle='rgba(78,115,170,'+(.08+Math.random()*.29)+')'
   ctx.beginPath();ctx.arc(Math.random()*640,Math.random()*660,Math.random()**4*1.5+.35,0,2*Math.PI);ctx.fill()
  }
  let drag=null,busy=false,last='',wheel=0,ack,pending
  const listeners=new AbortController()
  const disabled=unavailable
  function fallback(){skip=menu;detach()}
  get('#title').onclick=fallback
  const mode=document.createElement('button')
  mode.id='terra-mode'
  function showMode(){
   mode.hidden=state.current.family!=='Terra'
   mode.textContent=body.flight.enabled?'流浪地球':'极光'
   mode.title='持续动效 · 切换为'+(body.flight.enabled?'极光':'流浪地球')
  }
  mode.onclick=()=>{body.flight.toggle();showMode()}
  get('section').append(mode)
  const infinite=get('#infinite')
  infinite.onclick=()=>{if(!disabled(state.infinity))adjust(0)}
  function demo(){
   if(!disabled(state.infinity)||busy||drag)return
   preview(1,true)
   get('strong').textContent='持续预览 · 当前不可用'
  }
  infinite.onpointerenter=infinite.onfocus=demo
  infinite.onpointerleave=infinite.onblur=()=>{if(disabled(state.infinity)&&!busy&&!drag)restore()}
  get('#fast').onclick=()=>state.fast?.click()
  get('#reset').onclick=()=>state.reset?.click()
  function choose(i){
   const group=state.groups[i]
   if(!group||busy)return
   if(i===state.index){
    menu.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))
    return
   }
   const fresh=read(menu)
   const option=fresh&&latest(fresh.groups.find(g=>g[0].family===group[0].family)||[])
   if(!option||option.node.hasAttribute('aria-describedby')){fallback();return}
   body.hint(0)
   body.travel(i)
   option.node.click()
  }
  const fraction=(i,n)=>n===1?1:i/(n-1)
  function icon(k,v){
   const radius=4+v*5
   let shape
   if(k==='Luna'){
    const x=Math.abs(1-2*(.09+.91*v))*8
    shape='<circle cx="12" cy="12" r="8" fill-opacity=".14"/><path d="M12 4 A8 8 0 0 0 12 20 A'+x+' 8 0 0 '+(.09+.91*v>.5?0:1)+' 12 4Z"/>'
   }else if(k==='Astra'){
    shape=atlas.icon(v)
   }else{
    shape='<circle cx="12" cy="12" r="'+(radius*.73)+'"/>'
    if(k==='Sol')for(let i=0;i<8;i++)shape+='<path transform="rotate('+i*45+' 12 12)" stroke="currentColor" stroke-width="1.4" d="M12 '+(11-radius*.73)+'v-'+(1+v*2)+'"/>'
    else shape+='<ellipse cx="12" cy="12" rx="'+radius*1.22+'" ry="'+radius*.48+'" transform="rotate(-30 12 12)" fill="none" stroke="currentColor"/>'
   }
   return '<svg viewBox="0 0 24 24" fill="currentColor" opacity="'+(.53+.47*v)+'">'+shape+'</svg>'
  }
  function preview(value,on,instant=false){
   const {total,current}=state
   const n=Math.round(value*(total-1))+1
   const family=order.indexOf(current.family)
   body.set(state.groups.map(g=>order.indexOf(g[0].family)),state.index,value,on,instant)
   const section=get('section')
   section.dataset.on=on
   section.toggleAttribute("data-atlas",family===3)
   section.style.setProperty('--tint',(on?['94,155,255','57,206,197','45,141,255','142,90,250']:['142,160,194','90,153,220','255,163,75','191,144,246'])[family])
   section.style.setProperty('--ink',['62,85,125','9,116,125',on?'31,100,211':'184,88,14','111,69,187'][family])
   const title=get('strong'),text=on?'持续':state.efforts[n-1]
   if(title.textContent!==text)title.textContent=text
   infinite.setAttribute('aria-pressed',!!state.infinity&&state.on)
   ;[...levels.children].forEach((btn,i)=>{
    btn.setAttribute('aria-pressed',on?false:i===n-1)
    btn.style.setProperty('--lift',String(Math.max(0,1-Math.abs(i-value*(total-1)))))
   })
  }
  function paint(next){
   host.toggleAttribute('data-background',document.hidden)
   const previous=state
   state=next
   if(previous.pos!==next.pos||previous.current.label!==next.current.label)ack?.()
   const {current,index,groups,pos,total,label,fast,reset,infinity,on}=state
   const signature=[current.label,index,groups.map(g=>g[0].family),pos,total,on,!!infinity,label,...next.efforts,fast?.getAttribute('aria-checked'),disabled(reset)].join('|')
   if(signature===last)return
   last=signature
   showMode()
   get('#title').textContent=current.label+'  ›'
   get('#fast').disabled=disabled(fast)
   get('#fast').setAttribute('aria-pressed',fast?.getAttribute('aria-checked')==='true')
   get('#reset').disabled=disabled(reset)
   if(previous.total!==total||previous.current.label!==current.label){
    // A quick click can straddle the native model update.
    if(drag?.tune&&drag.distance<5){
     drag.value=on?1:fraction(pos-1,total)
     preview(drag.value,on)
    }else if(drag||scrub)abortGesture()
   }
   const value=fraction(Math.min(pos,total)-1,total)
   const layout=[current.family,total,!!infinity,...state.efforts].join()
   if(levels.dataset.layout!==layout){
    levels.dataset.layout=layout
    levels.replaceChildren(...Array.from({length:total},(_,i)=>{
     const btn=document.createElement('button')
     btn.title=state.efforts[i]+(current.family==='Astra'?' · '+atlas.name(fraction(i,total)):'')
     btn.innerHTML=icon(current.family,fraction(i,total))
     btn.onclick=e=>{if(!e.detail)adjust(i+1)}
     btn.setAttribute('aria-label',btn.title)
     return btn
    }))
   }
   infinite.setAttribute('aria-disabled',disabled(infinity))
   infinite.title=disabled(infinity)?'当前模型未提供持续档位，仅预览动效':'持续'
   infinite.setAttribute('aria-label',infinite.title)
   if(!drag&&!busy&&!scrub)preview(value,on)
  }
  function restore(){preview(fraction(Math.min(state.pos,state.total)-1,state.total),state.on)}
  // Each native arrow operation must be acknowledged before the next one.
  function step(action){
   return new Promise(resolve=>{
    const timer=setTimeout(()=>finish(false),1600)
    function finish(ok=true){clearTimeout(timer);ack=null;resolve(ok)}
    ack=finish
    action()
   })
  }
  // Zero means toggle the separate native Persistent checkbox.
  async function adjust(goal){
   if(goal<0||goal>state.total)return
   if(busy){pending=goal;return}
   busy=true
   const start=state.current.label,total=state.total
   const valid=()=>active?.host===host&&state.current.label===start&&state.total===total
   try{
    if(goal===0){
     if(!disabled(state.infinity))await step(()=>state.infinity.click())
     return
    }
    preview(fraction(goal-1,total),false)
    if(state.on){
     if(disabled(state.infinity)||!await step(()=>state.infinity.click()))return
    }
    for(let count=0;count<total&&valid();count++){
     const {slider,pos}=state
     if(state.on||pos===goal||disabled(slider))break
     const key=pos<goal?'ArrowRight':'ArrowLeft'
     if(!await step(()=>slider.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}))))break
     if(pending!==undefined&&pending!==0)break
    }
   }finally{
    busy=false
    const next=pending
    pending=undefined
    if(valid()&&next!==undefined)adjust(next)
    else if(active?.host===host)restore()
   }
  }
  function hit(e){
   const rect=canvas.getBoundingClientRect(),scale=rect.width/320
   const x=(e.clientX-rect.left-rect.width/2)/scale
   const y=(e.clientY-rect.top-rect.height/2)/scale
   const result={tune:true,scale,edge:0}
   const side=Math.sign(x),index=state.index+side
   const group=state.groups[index]
   if(Math.abs(x)<112||Math.abs(x)>160||!group||!latest(group))return result
   // Only the side planet and its immediate vicinity can start a model switch.
   const distance=Math.hypot(Math.abs(x)-155,y)
   const radius=body.radius(index)*.34
   if(distance>radius+13)return result
   result.tune=false
   result.neighbour=index
   result.edge=side*Math.min(1,(radius+14-distance)/16)
   return result
  }
  // Scrub across the icons directly, keeping the separate infinity button out of range.
  let scrub
  function scrubTo(x){
   const first=levels.firstElementChild.getBoundingClientRect()
   const last=levels.lastElementChild.getBoundingClientRect()
   scrub.value=state.total===1?1:Math.max(0,Math.min(1,(x-first.left-first.width/2)/(last.left-first.left)))
   preview(scrub.value,false,true)
  }
  levels.onpointerdown=e=>{
   if(e.button!==0||busy||drag||scrub)return
   if(e.isTrusted)levels.setPointerCapture(e.pointerId)
   scrub={id:e.pointerId,model:state.current.label,total:state.total}
   scrubTo(e.clientX)
  }
  levels.onpointermove=e=>{if(scrub?.id===e.pointerId)scrubTo(e.clientX)}
  levels.onpointerup=e=>{
   if(scrub?.id!==e.pointerId)return
   scrubTo(e.clientX)
   const {value,model,total}=scrub
   scrub=null
   if(state.current.label===model&&state.total===total)adjust(1+Math.round(value*(total-1)))
   else restore()
  }
  levels.onlostpointercapture=levels.onpointercancel=()=>{if(scrub){scrub=null;restore()}}
  sky.onpointerleave=()=>body.hint(0)
  sky.onpointerdown=e=>{
   if(e.button!==0||busy||drag||scrub)return
   const target=hit(e)
   if(e.isTrusted)sky.setPointerCapture(e.pointerId)
   const value=state.on?1:fraction(state.pos-1,state.total)
   drag={...target,id:e.pointerId,start:e.clientX,last:e.clientX,value,distance:0,moved:false}
   body.hint(0)
   sky.classList.add('drag')
  }
  sky.onpointermove=e=>{
   if(!drag){
    if(!busy&&!scrub){
     const target=hit(e)
     body.hint(target.edge)
    }
    return
   }
   if(drag.id!==e.pointerId)return
   const dx=e.clientX-drag.start
   drag.distance=Math.max(drag.distance,Math.abs(dx))
   if(!drag.moved&&Math.abs(dx)<(drag.tune?2:4))return
   drag.moved=true
   if(drag.tune){
    if(state.total===1)return
    const step=(e.clientX-drag.last)/drag.scale
    drag.last=e.clientX
    if(!step)return
    drag.value=body.dragValue(state.index,drag.value,step)
    preview(drag.value,false,true)
   }else{
    const next=state.index-Math.sign(dx)
    const group=state.groups[next]
    const allowed=next===drag.neighbour&&group&&latest(group)
    const offset=allowed?Math.max(-135,Math.min(135,dx/drag.scale)):0
    body.slide(offset)
    get('#stars').style.transform='translateX('+offset*.14+'px)'
   }
  }
  function cancel(release=true){
   drag=null
   sky.classList.remove('drag')
   if(release)body.slide(null)
   get('#stars').style.transform=''
  }
  function abortGesture(){
   if(!drag&&!scrub)return
   scrub=null
   cancel()
   restore()
  }
  window.addEventListener('blur',abortGesture,{signal:listeners.signal})
  window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&(drag||scrub)){
    e.preventDefault()
    e.stopImmediatePropagation()
    abortGesture()
   }
  },{capture:true,signal:listeners.signal})
  sky.onpointercancel=sky.onlostpointercapture=()=>{if(drag)abortGesture()}
  sky.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return
   sky.onpointermove(e)
   const {moved,tune,neighbour,value,start,scale,distance}=drag
   const delta=e.clientX-start
   const next=state.index-Math.sign(delta)
   const travel=!tune&&Math.abs(delta)>=26*scale&&state.groups[next]&&
    next===neighbour&&latest(state.groups[next])
   cancel(!travel)
   if(tune){
    if(distance<5)choose(state.index)
    else if(state.total===1)return
    else if(state.on&&value===1)restore()
    else adjust(1+Math.round(value*(state.total-1)))
   }else if(travel)choose(next)
   else if(!moved&&neighbour!==undefined)choose(neighbour)
  }
  sky.onwheel=e=>{
   e.preventDefault()
   if(drag||busy||scrub)return
   const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
   if(performance.now()>wheel&&Math.abs(delta)>3){
    wheel=performance.now()+380
    choose(state.index+Math.sign(delta))
   }
  }
  root.addEventListener('error',fallback,{capture:true})
  // Let the native menu finish tracking inside presses before the next outside click.
  root.addEventListener('pointerdown',e=>e.preventDefault())
  root.addEventListener('click',e=>e.stopPropagation())
  paint(state)
  menu.append(host);menu.dataset.orbitMenu=''
  active={menu,host,paint,body,listeners}
 }
 function detach(){
  if(active){clearTimeout(active.timer);active.listeners.abort();active.body?.dispose();delete active.menu.dataset.orbitMenu;active.host.remove();active=null}
 }
 function sync(){
  const menu=document.querySelector(menuSelector)
  if(menu!==skip)skip=null
  if(active&&(active.menu!==menu||!active.host.isConnected))detach()
  if(!menu||skip===menu)return
  try{
   const data=read(menu)
   if(!data){
    if(active&&!active.timer)active.timer=setTimeout(()=>{
     if(active?.menu===menu&&!read(menu)){skip=menu;detach()}
    },250)
    return
   }
   if(active?.timer){clearTimeout(active.timer);active.timer=null}
   if(active)active.paint(data)
   else attach(menu,data)
  }catch{skip=menu;detach()}
 }
 const observer=new MutationObserver(records=>{
  if(active&&!active.menu.isConnected||records.some(r=>
   active?.menu.contains(r.target)||r.target.matches?.(menuSelector)||
   r.target.closest?.(menuSelector)||[...r.addedNodes].some(n=>n.matches?.(menuSelector)||n.querySelector?.(menuSelector))
  ))sync()
 })
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-checked','aria-controls','data-state']})
 window.__inlineOrbit={dispose(){cancelIdleCallback(warmup);observer.disconnect();detach();style.remove();delete window.__inlineOrbit}}
 sync()
}
