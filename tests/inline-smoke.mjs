// Explicit local acceptance test. Only exercise the installed component in this turn.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {desktopPages,withTarget} from '../src/desktop.mjs'
const port=Number(process.argv[2])
const targets=await desktopPages({port})
assert.equal(targets.length,1)
const id=process.env.CODEX_THREAD_ID
assert.ok(id)
await withTarget(targets[0],async run=>{
 const test=fn=>run(`(()=>{
  const api=window.__codexInlineV2
  if(api?.status().current!==${JSON.stringify(id)})throw Error('conversation changed')
  const root=document.querySelector('[data-usage-inline]').shadowRoot
  const get=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
  const [context,quota]=all('.bar button'),tabs=all('nav button'),panel=get('section')
  const click=b=>b.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true,composed:true}))
  const state=()=>[api.status().page,api.status().pinned]
  return (${fn})()
 })()`)
 const info=()=>test(()=>{
  const p=panel.getBoundingClientRect(),bar=get('.bar'),r=bar.getBoundingClientRect()
  return {state:state(),mode:bar.dataset.mode,bar:[r.width,r.height],times:all('.pair .muted').map(n=>n.innerText),
   css:[panel.className,getComputedStyle(panel).width,getComputedStyle(panel).maxWidth,getComputedStyle(panel).fontSize,innerWidth,innerHeight,panel.getAnimations().map(a=>a.playState)],size:[p.width,p.height],inside:p.x>=0&&p.y>=0&&p.right<=innerWidth&&p.bottom<r.top,
   overflow:all('.page:not([hidden]),.scroll,.filters,.row,.quota').some(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+1),
   rows:all('.row').length,error:!!get('.overview .empty')}
 })
 assert.deepEqual(await test(()=>state()),[-1,false])
 try{
  const fit=await test(()=>{
   const clone=get('.bar').cloneNode(true)
   clone.style.cssText='position:fixed;visibility:hidden;top:0;left:0;pointer-events:none'
   root.append(clone)
   try{
    return [0,1,2,3,4,5,6].map(mode=>{
     clone.dataset.mode=mode
     if(mode)for(const n of clone.querySelectorAll('[data-short]'))n.textContent=n.dataset.short
     return [clone.offsetWidth,clone.offsetHeight,...['.cache','.muted','button+button','.session-total'].map(s=>!!clone.querySelector(s).offsetWidth)]
    })
   }finally{clone.remove()}
  })
  console.log('Measured toolbar modes',fit)
  assert.deepEqual(fit.map(v=>v.slice(2)),[[true,true,true,true],[true,true,true,true],[false,true,true,true],[false,false,true,true],[false,false,true,true],[false,false,true,false],[false,false,false,false]])
  assert.ok(fit.every(([w,h],i)=>h===26&&(!i||w<fit[i-1][0])))
  // Closing by click suppresses hover until the pointer leaves, including between runs.
  assert.deepEqual(await test(()=>{
   context.dispatchEvent(new PointerEvent('pointerleave'))
   context.dispatchEvent(new PointerEvent('pointerenter'))
   return state()
  }),[0,false])
  assert.deepEqual(await test(()=>{click(context);return state()}),[0,true])
  await wait(300);console.log(await info())
  assert.ok(await test(()=>{
   const total=get('.session-total'),value=total.lastChild.textContent
   return total.offsetWidth>0&&value!=='—'&&get('.page').textContent.includes('次  ·  '+value)
  }))
  assert.ok(await test(()=>{const n=get('.page');return n.scrollHeight<=n.clientHeight+1}))
  assert.deepEqual(await test(()=>{quota.dispatchEvent(new PointerEvent('pointerenter'));return state()}),[0,true])
  assert.deepEqual(await test(()=>{click(quota);return state()}),[1,true])
  await wait(200);console.log(await info())
  await test(()=>tabs[2].click())
  await wait(1000)
  assert.equal(await test(()=>all('.chart button').length),14)
  const history=await info()
  console.log(history)
  if(process.argv.includes('--preview')){
   const {writeFileSync}=await import('node:fs')
   const ws=new WebSocket(targets[0].webSocketDebuggerUrl)
   await new Promise(resolve=>ws.onopen=resolve)
   for(const [i,name] of [[2,'history'],[3,'day'],[4,'session'],[5,'cycles'],[7,'cycle-detail'],[1,'quota'],[0,'context'],[8,'toolbar']]){
    if(i===3)await test(()=>all('.chart button').at(-1).click())
    if(i===4)await test(()=>get('.drill button.row:not(.models)').click())
    if(i===5)await test(()=>tabs[3].click())
    if(i===7)await test(()=>get('.cycle-bars button').click())
    if(i<2)await test(i===1?()=>tabs[1].click():()=>tabs[0].click())
    await wait(600)
    const clip=i===8?await test(()=>{
     const {x,y,width,height}=get('.bar').getBoundingClientRect()
     return {x,y,width,height,scale:2}
    }):await test(()=>{
     const {x,y,width,height}=panel.getBoundingClientRect()
     return {x,y,width,height,scale:1}
    })
    const result=await new Promise(resolve=>{
     ws.onmessage=e=>resolve(JSON.parse(e.data))
     ws.send(JSON.stringify({id:i+1,method:'Page.captureScreenshot',params:{clip,format:'png'}}))
    })
    writeFileSync('logs/check-'+name+'.png',Buffer.from(result.result.data,'base64'))
   }
   ws.close()
   await test(()=>tabs[2].click())
   await wait(300)
  }
  await test(()=>tabs[3].click())
  // A cold log index can take longer than the panel animation.
  for(let i=0;i<100&&!await test(()=>!!get('.cycle-bars button'));i++)await wait(100)
  await wait(500)
  assert.deepEqual(await test(()=>[panel.offsetWidth,!!get('.estimates .row'),get('.cycle-overview').scrollWidth<=get('.cycle-overview').clientWidth+1]),[354,true,true])
  assert.equal(await test(()=>all('.cycles .seg button').length),0)
  await test(()=>get('.cycle-bars button').click())
  await wait(450)
  assert.ok(await test(()=>panel.offsetWidth===708&&!!get('.cycle-table')&&!!get('.cycle-total')))
  assert.ok(await test(()=>{
   const prior=all('.cycle-bars button')[1]
   if(prior){
    prior.click()
    if(get('.cycle-tag').textContent==='本期累计')return false
   }
   get('.cycle-close').click()
   if(prior){
    // The default range may include up to four periods. Set both bounds.
    const start=all('.cycle-range select')[0]
    start.selectedIndex=1;start.dispatchEvent(new Event('change'))
    const end=all('.cycle-range select')[1]
    end.selectedIndex=1;end.dispatchEvent(new Event('change'))
    if(all('.cycle-bars button').length!==1||get('.cycle-range select:last-child').value!=='0')return false
   }
   const select=get('.cycle-range select:last-child')
   select.value='1';select.dispatchEvent(new Event('change'))
   const ok=all('.cycle-bars button').length===1&&get('.cycle-detail').hidden
   const reset=get('.cycle-range select:last-child')
   reset.value='4';reset.dispatchEvent(new Event('change'))
   return ok
  }))
  await wait(400)
  assert.equal(await test(()=>panel.offsetWidth),354)
  await test(()=>tabs[2].click())
  await wait(400)
  assert.ok(history.inside&&!history.overflow&&history.rows>1&&!history.error)
  assert.equal(await test(()=>get('.overview .head button').textContent),'Tokens↓')
  assert.equal(await test(()=>{get('.overview .head button:last-child').click();return get('.overview .head button:last-child').textContent}),'命中率↑')
  await test(()=>all('.chart button').at(-1).click())
  await wait(350)
  assert.ok(await test(()=>!!get('.drill .models')&&!!get('.back')))
  await test(()=>get('.drill button.row:not(.models)').click())
  await wait(350)
  assert.ok(await test(()=>!!get('.drill .facts')&&all('.split').length===4))
  await test(()=>get('.back').click())
  await wait(300)
  assert.ok(await test(()=>!!get('.drill .models')&&!!get('.back')))
  await test(()=>get('.back').click())
  await wait(300)
  assert.ok(await test(()=>!get('.back')&&get('.overview .head button:last-child').textContent==='命中率↑'))
  await test(()=>tabs[0].click())
  await test(()=>tabs[2].click())
  await wait(400)
  assert.equal(await test(()=>get('.overview .head button').textContent),'Tokens↓')
  for(const [i,count] of [[1,12],[2,12],[0,14]]){
   if(i===1)await test(()=>all('.overview .heading button')[1].click())
   if(i===2)await test(()=>all('.overview .heading button')[2].click())
   if(i===0)await test(()=>all('.overview .heading button')[0].click())
   await wait(350)
   assert.equal(await test(()=>all('.chart button').length),count)
  }
  await test(()=>get('.foot button').click())
  await wait(300)
  assert.equal(await test(()=>all('.chart button').length),7)
  await test(()=>all('.foot button')[1].click())
  await wait(300)
  await test(()=>all('.foot button')[2].click())
  await test(()=>all('.picker button')[1].click())
  await wait(350)
  assert.equal(await test(()=>all('.chart button').length),10)
  await test(()=>all('.foot button').at(-1).click())
  await wait(350)
  await test(()=>tabs[1].click())
  await wait(450)
  assert.ok(await test(()=>!!get('.ranking button.row')))
  await test(()=>get('.ranking button.row').click())
  await wait(350)
  assert.ok(await test(()=>!!get('.drill .facts')))
  await test(()=>get('.back').click())
  await wait(350)
  assert.equal(await test(()=>state()[0]),1)
  assert.deepEqual(await test(()=>{click(quota);return state()}),[-1,false])
  assert.deepEqual(await test(()=>[1,2,3].map(()=>{click(quota);return state()})),[[1,true],[-1,false],[1,true]])
  assert.deepEqual(await test(()=>{for(const type of ['keydown','keyup'])quota.dispatchEvent(new KeyboardEvent(type,{key:'Escape',code:'Escape',composed:true,bubbles:true,cancelable:true}));return state()}),[-1,false])
  // A background Electron window can throttle renderer timers.
  for(let i=0;i<12&&await test(()=>panel.matches(':popover-open'));i++)await wait(100)
  assert.equal(await test(()=>panel.matches(':popover-open')),false)
  const [sequence,closed]=await test(()=>{
   click(context)
   const events=[]
   const observer=e=>events.push(e.type+(e.newState||''))
   for(const type of ['pointerdown','pointerup','click','beforetoggle'])root.addEventListener(type,observer,true)
   context.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))
   context.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))
   click(context)
   for(const type of ['pointerdown','pointerup','click','beforetoggle'])root.removeEventListener(type,observer,true)
   return [events,state()]
  })
  assert.deepEqual(closed,[-1,false])
  assert.deepEqual(sequence.slice(0,3),['pointerdown','pointerup','click'])
  assert.ok(sequence.length===3||sequence.length===4&&sequence[3]==='beforetoggleclosed')
  await wait(350)
  assert.deepEqual(await test(()=>state()),[-1,false])
  console.log('Component smoke passed')
 }finally{
  await test(()=>{if(state()[0]>=0)get('.bar [aria-expanded=true]')?.click()})
 }
})
