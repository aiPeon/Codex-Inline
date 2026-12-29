// Serialized into the renderer. Dates are local calendar dates, including across DST.
export function historyView(page,{el,button,day,active,current,quota,open,fmt}){
 const left=el('div',page,null,'column overview'),right=el('div',page,null,'column drill')
 const tip=el('div',page,null,'tooltip')
 tip.hidden=true
 let seq=0,unit='day',span=14,anchor,focus,model,thread,data,today,windowIndex=0,windows=[],source,search=''
 let custom=null,editing=false
 let stack=[],sorts={},key='',lastKey='',scroll=0
 const local=s=>new Date(s+'T12:00:00')
 const shift=(s,n)=>{const d=local(s);d.setDate(d.getDate()+n);return day(d)}
 const ratio=r=>r.input?r.cached/r.input:null
 const percent=x=>x==null?'—':(100*x).toFixed(1)+'%'
 const rate=r=>percent(ratio(r))
 const share=(r,sum)=>!sum.total?'—':r.total>0&&r.total/sum.total<.01?'<1%':Math.round(100*r.total/sum.total)+'%'
 const exact=n=>n.toLocaleString('zh-CN')
 const title=r=>[exact(r.total)+' tokens · '+r.requests+' 次请求','未缓存输入 '+exact(r.input-r.cached),'缓存输入 '+exact(r.cached),'思考 '+exact(r.reasoning),'其他输出 '+exact(r.output-r.reasoning)].join('\n')
 const palette=['#05ae89','#458cef','#e67832','#d69c16','#9667d8','#cd5e8e','#508c9a','#939950']
 const colors=new Map()
 function color(id){
  if(!colors.has(id))colors.set(id,palette[colors.size%palette.length])
  return colors.get(id)
 }
 const selected=(b,v)=>{b.ariaPressed=String(v);return b}
 function periods(){
  if(custom){
   const n=Math.round((local(custom.to)-local(custom.from))/86400000)+1
   const size=Math.max(1,Math.ceil(n/14))
   return Array.from({length:Math.ceil(n/size)},(_,i)=>({
    from:shift(custom.from,i*size),to:shift(custom.from,Math.min(n-1,(i+1)*size-1))
   }))
  }
  const end=anchor||today, date=local(end), count=unit==='day'?span:12
  const startWeek=shift(end,-((date.getDay()+6)%7))
  return Array.from({length:count},(_,i)=>{
   const offset=i-count+1
   let from,to
   if(unit==='month'){
    const m=date.getMonth()+offset,y=date.getFullYear()
    from=day(new Date(y,m,1));to=day(new Date(y,m+1,0))
   }else if(unit==='week'){
    from=shift(startWeek,offset*7);to=shift(from,6)
   }else from=to=shift(end,offset)
   return {from,to:to>today?today:to}
  })
 }
 const rangeText=({from,to})=>from===to?from:from+' – '+(to.startsWith(from.slice(0,4))?to.slice(5):to)
 function range(){
  const bars=periods()
  return {from:bars[0].from,to:bars.at(-1).to}
 }
 function win(){
  const q=windows[windowIndex]
  if(!q?.reset||q.reset<=Date.now())return null
  return {startMs:q.start??q.reset-q.minutes*60000,endMs:q.reset}
 }
 function refresh(){
  today=day(Date.now())
  if(active()<1)return
  if(active()===1){source=null;editing=false}
  const base=active()===1?win():source?.range||range()
  if(!base){seq++;quota.replaceChildren();quotaHead();el('div',quota,'等待有效的额度窗口','empty');return}
  const filters=active()===1?base:{...base,focus,model,thread}
  key=JSON.stringify([active(),filters])
  if(!data&&active()===2)left.textContent='正在读取用量…'
  window.__requestInlineHistory(JSON.stringify({id:current(),seq:++seq,filters}))
 }
 function receive(result){
  if(editing&&active()===2)return
  if(result.id!==current()||result.seq!==seq||active()<1)return
  if(result.error){
   const root=active()===1?quota:left
   right.replaceChildren();root.replaceChildren()
   el('div',root,result.error==='account'?'无法确认当前账号':'读取失败','empty')
   button(root,'重试',refresh);return
  }
  const same=key===lastKey
  data=result;lastKey=key
  if(active()===1)renderQuota()
  else render(same)
 }
 function reset(){
  custom=null;editing=false;seq++;stack=[];sorts={};search='';model=focus=thread=source=anchor=data=null
  tip.hidden=true;left.replaceChildren();right.replaceChildren();quota.replaceChildren()
  unit='day';span=14;lastKey='';windowIndex=scroll=0
 }
 function change(fn){
  model=focus=thread=source=null;stack=[];search='';scroll=0
  editing=false;custom=null;fn();refresh()
 }
 function enter(patch){
  editing=false
  stack.push({focus,model,thread,search,scroll:right.scrollTop,sorts:{...sorts}})
  if('focus' in patch){focus=patch.focus;model=null}
  if('model' in patch)model=patch.model
  thread=patch.thread||null;search='';scroll=0;tip.hidden=true
  refresh()
 }
 function back(){
  const prev=stack.pop()
  if(prev){
   ;({focus,model,thread,search,scroll,sorts}=prev)
   refresh()
  }else if(source){source=null;thread=null;open(1)}
 }
 function heading(root,label){
  const h=el('div',root,null,'line heading')
  el('strong',h,label)
  return h
 }
 function dot(parent,id){
  el('span',parent,null,'dot').style.background=color(id)
 }
 function rows(root,list,total,type,scope,action){
  const models=type==='模型',grid='row'+(models?' models':'')
  const head=el('div',root,null,grid+' head')
  el('span',head,type)
  if(models)el('span',head,'占比')
  const [field,dir]=sorts[scope]||['total',-1]
  for(const [k,label] of [['total','Tokens'],['rate','命中率']]){
   const b=button(head,label+(field===k?(dir===1?'↑':'↓'):''),()=>{
    sorts[scope]=[k,k===field?-dir:k==='total'?-1:1];render(true)
   })
   b.ariaLabel=label+'排序'
  }
  const value=r=>field==='total'?r.total:ratio(r)
  for(const r of [...list].sort((a,b)=>{
   const x=value(a),y=value(b)
   return x==null||y==null?Number(x==null)-Number(y==null):dir*(x-y)||b.total-a.total
  })){
   const row=action?button(root,'',()=>action(r),grid):el('div',root,null,grid)
   const name=el('span',row,null,'name')
   if(models)dot(name,r.id)
   const text=el('span',name,r.name||r.id,'truncate')
   text.title=models?r.id:r.name
   if(models)el('span',row,share(r,total),'muted')
   el('span',row,fmt(r.total)).title=title(r)
   el('span',row,rate(r)).title=exact(r.cached)+' / '+exact(r.input)
   if(r.id===data.current)row.classList.add('current')
   if(models&&model===r.id)row.classList.add('chosen')
  }
  if(!list.length)el('div',root,'暂无用量记录','empty')
 }
 function overview(){
  const h=heading(left,'按模型统计')
  const seg=el('div',h,null,'seg')
  for(const [id,label] of [['day','日'],['week','周'],['month','月']])
   selected(button(seg,label,()=>change(()=>{unit=id;anchor=null})),id===unit)
  const nav=el('div',left,null,'line period'),r=range()
  const customRange=custom
  const move=delta=>change(()=>{
   if(customRange){
    const size=Math.round((local(r.to)-local(r.from))/86400000)+1
    const end=shift(r.to,delta*size)
    custom={from:shift(r.from,delta*size),to:end>today?today:end}
    return
   }
   let d=local(r.to)
   if(unit==='month')d=new Date(d.getFullYear(),d.getMonth()+1+delta*12,0)
   else d.setDate(d.getDate()+delta*(unit==='week'?84:span))
   anchor=day(d)>=today?null:day(d)
  })
  button(nav,'‹',()=>move(-1)).disabled=r.from<=data.first
  const date=el('input',nav,null,'datepick')
  date.type='date';date.max=today;date.value=r.to;date.ariaLabel='选择区间结束日期'
  date.onchange=()=>{if(date.value&&date.value<=today)change(()=>{anchor=date.value})}
  button(nav,rangeText(r),()=>date.showPicker(),'dateLabel')
  button(nav,'›',()=>move(1)).disabled=r.to>=today
  el('span',nav,fmt(data.total.total)+' · '+data.total.requests+' 次请求','sum').title=title(data.total)
  const chart=el('div',left,null,'chart')
  data.models.forEach(m=>color(m.id))
  const bars=periods().map(p=>{
   const items=new Map()
   let tokens=0,requests=0
   for(const d of data.days)if(d.id>=p.from&&d.id<=p.to){
    tokens+=d.total;requests+=d.requests
    for(const m of d.models)items.set(m.id,(items.get(m.id)||0)+m.total)
   }
   return {p,tokens,requests,items}
  })
  const max=Math.max(1,...bars.map(b=>b.tokens))
  bars.forEach(({p,tokens,requests,items},i)=>{
   const bar=selected(button(chart,'',()=>{
    if(focus||model||thread){const base=stack[0];stack=base?[base]:[];focus=p;thread=model=source=null;search='';scroll=0;refresh()}
    else enter({focus:p})
   }),p.from===focus?.from)
   bar.dataset.date=custom&&p.from!==p.to?(i%2?p.from.slice(5).replace('-','/'):''):unit==='month'?p.from.slice(5,7):unit==='week'?(i%2?p.from.slice(5).replace('-','/'):''):p.from.slice(-2)
   bar.ariaLabel=rangeText(p)+' · '+exact(tokens)+' tokens'
   for(const [id,n] of [...items].sort(([a],[b])=>a.localeCompare(b))){
    const part=el('span',bar)
    part.style.height=100*n/max+'%';part.style.background=color(id)
   }
   bar.onpointerenter=bar.onfocus=()=>{
    tip.replaceChildren()
    el('strong',tip,rangeText(p))
    el('div',tip,exact(tokens)+' tokens · '+requests+' 次请求','muted')
    for(const [id,n] of items){
     const l=el('div',tip,null,'line')
     dot(l,id);el('span',l,id,'truncate');el('span',l,fmt(n))
    }
    tip.hidden=false
    tip.style.left=Math.max(6,Math.min(page.clientWidth-tip.offsetWidth-6,chart.offsetLeft+bar.offsetLeft-tip.offsetWidth/2))+'px'
    tip.style.top=Math.max(4,Math.min(page.clientHeight-tip.offsetHeight-5,chart.offsetTop+24))+'px'
   }
   bar.onpointerleave=bar.onblur=()=>tip.hidden=true
  })
  rows(left,data.models,data.total,'模型','overview',m=>enter({model:model===m.id?null:m.id}))
  const foot=el('div',left,null,'line foot')
  if(unit==='day'){
   const length=el('div',foot,null,'seg')
   for(const n of [7,14])selected(button(length,n+' 天',()=>change(()=>{span=n})),!custom&&n===span)
  }
  const more=button(foot,custom?'自选区间':'更多日期',()=>{
   editing=!editing
   if(!editing){picker.remove();refresh();return}
   const box=el('div',left,null,'picker')
   picker=box
   const quick=el('div',box,null,'line')
   for(const [label,start] of [['今天',today],['近 30 天',shift(today,-29)],['全部',data.first]])
    button(quick,label,()=>change(()=>{unit='day';custom={from:start,to:today}}))
   const form=el('div',box,null,'line')
   const inputs=[r.from,r.to].map((value,i)=>{
    const n=el('input',form)
    n.type='date';n.max=today;n.value=value;n.ariaLabel=i?'结束日期':'起始日期'
    return n
   })
   button(form,'应用',()=>{
    const [from,to]=inputs.map(n=>n.value)
    if(!from||!to||from>to||to>today){note.textContent='请选择有效日期';return}
    change(()=>{unit='day';custom={from,to}})
   })
   const note=el('small',box,'超过 14 天时相邻日期合并为一柱')
   box.scrollIntoView({block:'nearest'})
  })
  let picker
  if(custom)more.title='当前柱子按所选日期范围分组'
  button(foot,'回到今天',()=>change(()=>{anchor=null}))
 }
 function detail(root){
  const r=data.detail
  if(!r){el('div',root,'此范围内没有记录','empty');return}
  const stats=r.stats
  const line=el('div',root,null,'line')
  el('strong',line,r.name,'truncate').title=r.name
  el('span',line,fmt(r.total)+' tokens')
  const metrics=el('div',root,null,'facts')
  const speed=n=>n?n.toFixed(1)+' t/s':'—'
  for(const [k,v] of [['缓存命中',rate(r)],['主会话压缩',stats.compress+' 次'],['首字',stats.ttft==null?'—':(stats.ttft/1000).toFixed(2)+'s'],['回复速度',speed(stats.speed)],['平均速度',speed(stats.avg)],['请求数',r.requests]]){
   const cell=el('div',metrics)
   el('div',cell,k,'muted');el('strong',cell,v)
  }
  el('small',root,'用量按所选区间汇总 · 性能与压缩取主会话全程')
  const parts=[['未缓存输入',r.input-r.cached],['缓存输入',r.cached],['思考',r.reasoning],['其他输出',r.output-r.reasoning]]
  for(const [i,[name,n]] of parts.entries()){
   const l=el('div',root,null,'split')
   el('span',l,name);const t=el('div',l,null,'track'),v=el('div',t)
   v.style.background=palette[i];v.style.width=100*n/(r.total||1)+'%'
   el('span',l,fmt(n)).title=exact(n)
   el('span',l,percent(r.total?n/r.total:0),'muted')
  }
  rows(root,data.detailModels,r,'模型','detail')
  const children=r.parts.filter(p=>p.id!==r.id)
  if(children.length){
   const list=el('details',root)
   el('summary',list,'主会话与子代理 · '+children.length+' 个子会话')
   for(const p of r.parts){
    const l=el('div',list,null,'line')
    el('span',l,p.name);el('span',l,fmt(p.total)+' · '+rate(p)+' · 压缩 '+p.stats.compress+' 次')
    el('div',list,'新输入 '+fmt(p.input-p.cached)+' / 缓存 '+fmt(p.cached)+' / 思考 '+fmt(p.reasoning)+' / 输出 '+fmt(p.output-p.reasoning),'muted')
   }
  }
 }
 function searchRows(root){
  root.replaceChildren()
  const matches=data.threads.filter(t=>t.name.toLowerCase().includes(search.trim().toLowerCase()))
  rows(root,matches,data.subtotal,'会话','threads',t=>enter({thread:t.id}))
 }
 function render(same=false){
  editing=false
  const l=left.scrollTop,r=right.scrollTop,expanded=right.querySelector('details')?.open
  const old=page.getRootNode().activeElement
  // Keep the native editor attached during IME composition and background refresh.
  if(same&&old?.classList.contains('find')&&!thread){
   searchRows(right.querySelector('.matches'))
   return
  }
  tip.hidden=true;left.replaceChildren();right.replaceChildren()
  if(source){
   heading(left,source.label+' · 用量排行')
   el('small',left,'按本机记录的 Token 排序')
   rows(left,data.threads,data.total,'会话','window',t=>{thread=t.id;refresh()})
  }else overview()
  const h=el('div',right,null,'line heading')
  if(stack.length||source)button(h,'‹ 返回',back,'back')
  el('strong',h,source?.label||rangeText(focus||range()),'truncate')
  el('span',h,fmt(data.subtotal.total)+' tokens','muted')
  if(!same){
   right.classList.remove('enter')
   void right.offsetWidth
   right.classList.add('enter')
  }
  if(model)button(right,model+' ×',()=>{model=null;thread=null;refresh()},'chip')
  if(thread)detail(right)
  else{
   if(focus){
    rows(right,data.submodels,data.subtotal,'模型','focus',m=>enter({model:m.id}))
    el('hr',right)
   }
   const head=heading(right,focus?(focus.from===focus.to?'当天会话':'时段会话'):'区间会话')
   const input=el('input',head,null,'find')
   input.placeholder='搜索会话';input.value=search
   const results=el('div',right,null,'matches')
   input.oninput=()=>{search=input.value;searchRows(results)}
   searchRows(results)
  }
  if(expanded&&same&&right.querySelector('details'))right.querySelector('details').open=true
  left.scrollTop=l;right.scrollTop=same?r:scroll
  page.classList.toggle('deep',!!(thread||focus||model||source))
 }
 function quotaHead(){
  const h=heading(quota,'高用量会话')
  const seg=el('div',h,null,'seg')
  for(const [i,label] of ['5 小时','每周'].entries())
   selected(button(seg,label,()=>{windowIndex=i;refresh()}),windowIndex===i)
 }
 function renderQuota(){
  quota.replaceChildren();quotaHead()
  const head=el('div',quota,null,'row models head')
  for(const label of ['会话','占比','Tokens','命中率'])el('span',head,label)
  for(const t of data.threads.slice(0,5)){
   const b=button(quota,'',()=>{
    source={range:win(),label:windowIndex?'本周额度窗口':'5 小时窗口'}
    stack=[];focus=model=null;thread=t.id;scroll=0;open(2)
   },'row models')
   el('span',b,t.name,'truncate').title=t.name
   el('span',b,share(t,data.total),'muted');el('span',b,fmt(t.total));el('span',b,rate(t))
  }
  if(!data.threads.length)el('div',quota,'窗口内暂无本机记录','empty')
  el('small',quota,'本机合计 '+exact(data.total.total)+' tokens · 占比为本机份额')
 }
 return {reset,refresh,receive,windows:q=>{windows=q},
  midnight(){if(today!==day(Date.now())||active()===1&&!win())refresh()},
  home(){editing=false;stack=[];delete sorts.overview;delete sorts.focus;delete sorts.detail;thread=model=focus=source=null;search='';scroll=0;left.scrollTop=right.scrollTop=0;refresh()}}
}
