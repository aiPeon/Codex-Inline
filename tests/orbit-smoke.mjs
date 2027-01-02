// Run manually with the current Inline port and model menu closed. No model changes.
import assert from 'node:assert/strict'
import {desktopPages,withTarget} from '../src/desktop.mjs'
const pages=await desktopPages({port:Number(process.argv[2])})
assert.equal(pages.length,1)
await withTarget(pages[0],async run=>{
 const result=await run(`(async()=>{
  const usage=window.__inlineFeatures?.usage??true
  const status=()=>window.__codexInlineV2?.status()
  if(!usage&&status())throw Error('unexpected usage strip')
  const expected=${JSON.stringify(process.env.CODEX_THREAD_ID)}
  if(usage&&(!expected||status()?.current!==expected))throw Error('conversation changed')
  const trigger=[...document.querySelectorAll('[data-composer-rows] button,[class*="ComposerLayoutFooter-"] button')]
   .find(n=>n.offsetWidth&&/^GPT-/i.test(n.innerText.trim()))
  if(trigger?.getAttribute('aria-expanded')!=='false')throw Error('expected closed model picker')
  const before=trigger.innerText,wait=()=>new Promise(r=>setTimeout(r,350))
  const menu=()=>document.getElementById(trigger.getAttribute('aria-controls'))
  try{
   trigger.click();await wait()
   const m=menu(),root=m.querySelector('[data-orbit-picker]').shadowRoot
   const bounds=root.querySelector('section').getBoundingClientRect()
   if(Math.abs(bounds.width-320)>1||bounds.height>340)throw Error('unexpected picker layout')
   const canvas=root.querySelector('#body')
   for(let attempt=0;attempt<6&&!canvas?.dataset.ready;attempt++)await wait()
   const loaded=canvas?.dataset.ready==='true'
   if(before.includes('Astra')){
    if(root.querySelector('#night')||root.querySelector('#levels polyline'))throw Error('legacy constellation layer')
    if(!root.querySelector('#levels button:last-child')?.title.endsWith('银河满盈'))throw Error('missing Ultra artwork')
    const pixels=root.querySelector('#trails').getContext('2d').getImageData(320,222,1,1)
    if(!pixels.data[3])throw Error('empty Astra disc')
   }
   const levels=root.querySelector('#levels')
   const initial=root.querySelector('strong').textContent
   for(const [i,btn] of [...levels.children].entries()){
    const rect=btn.getBoundingClientRect()
    levels.dispatchEvent(new PointerEvent(i?'pointermove':'pointerdown',{pointerId:7,clientX:rect.x+rect.width/2}))
    const text=root.querySelector('strong').textContent
    if(!text||/^[0-9]/.test(text)||text!==btn.title.split(' · ')[0])throw Error('effort preview mismatch')
   }
   levels.dispatchEvent(new PointerEvent('pointercancel',{pointerId:7}))
   if(root.querySelector('strong').textContent!==initial)throw Error('cancel did not restore native effort')
   const count=root.querySelectorAll('footer button[aria-pressed=true]').length
   if(!root.querySelector('#infinite')?.offsetWidth)throw Error('missing persistent control')
   root.querySelector('#title').click();await wait()
   return [loaded,count,m===menu(),!m.hasAttribute('data-orbit-menu'),before===trigger.innerText,usage?status().mounted:!status()]
  }finally{
   menu()?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))
   await wait()
  }
 })()`)
 assert.deepEqual(result,[true,1,true,true,true,true])
 console.log('Orbit menu, native fallback and strip preference OK')
})
