// Serialized by inline-worker. All ranges select whole reset periods.
export function cycleView(root,{el,button,fmt,date,forecast,current,active,expand}){
 const left=el('div',root,null,'column cycle-overview')
 const right=el('div',root,null,'column cycle-detail drill')
 const palette=['#05ae89','#458cef','#e67832','#d69c16','#9667d8','#cd5e8e']
 const colors=new Map()
 function color(id){
  if(!colors.has(id))colors.set(id,palette[colors.size%palette.length])
  return colors.get(id)
 }
 const full=n=>n.toLocaleString('zh-CN')+' tokens'
 const percent=n=>n==null?'—':(100*n).toFixed(1)+'%'
 const status=p=>p.end>Date.now()?'本期累计':p.early?'提前重置':'正常到期'
 const range=p=>date(p.start)+' – '+date(p.end)
 let seq=0,selected=null,data,expires,size=4,from=null,to=null
 function refresh(){
  if(!active())return
  if(!data)left.textContent='正在核对重置记录…'
  window.__requestInlineHistory(JSON.stringify({id:current(),seq:++seq,filters:{cycles:true}}))
 }
 function reset(){
  seq++;data=null;selected=null;expires=null;size=4;from=to=null
  left.replaceChildren();right.replaceChildren();colors.clear()
 }
 function receive(result){
  if(!active()||result.id!==current()||result.seq!==seq)return
  if(result.error){
   left.replaceChildren();right.replaceChildren();setOpen(false)
   el('div',left,result.error==='account'?'无法确认当前账号':'周期读取失败','empty')
   button(left,'重试',refresh);return
  }
  data=result.cycles
  // Do not interrupt the native range picker during a log update.
  const focused=root.getRootNode().activeElement
  if(!left.contains(focused)||focused?.tagName!=='SELECT')render()
 }
 function setOpen(value){
  right.hidden=!value
  root.classList.toggle('deep',value)
  expand(value)
 }
 function change(){
  selected=null;left.scrollTop=0
  render(true)
 }
 function row(parent,text,cls=''){
  const n=el('div',parent,null,'row '+cls)
  for(const t of text)el('span',n,t)
  return n
 }
 function modelName(line,id){
  const name=el('span',line,null,'name')
  el('span',name,null,'dot').style.background=color(id)
  el('span',name,id,'truncate').title=id
 }
 function detail(p){
  const head=el('div',right,null,'line heading')
  el('strong',head,'本周额度明细')
  button(head,'‹ 收起',()=>{selected=null;render()},'back cycle-close')
  el('div',right,range(p),'muted cycle-period')
  const summary=el('div',right,null,'line cycle-total')
  const label=el('div',summary)
  el('span',label,status(p),'cycle-tag'+(p.end>Date.now()?' live':''))
  el('span',label,' 已用 ')
  el('strong',label,p.used+'%','hero')
  el('strong',summary,fmt(p.total)+' tokens','cycle-count').title=full(p.total)
  const meter=el('div',right,null,'track cycle-meter')
  el('div',meter).style.width=p.used+'%'
  const table=el('div',right,null,'cycle-table')
  row(table,['模型','估占周额','Tokens','命中率'],'models head').children[1].title='仅统计两次额度变化间只出现该主模型的区间，含随附审批开销'
  for(const m of p.models){
   const line=el('div',table,null,'row models')
   modelName(line,m.id)
   const review=m.id==='codex-auto-review'
   const quota=el('span',line,review?'随附':m.points?'≈'+m.points+'%':'—','muted')
   quota.title=review?'自动审批用量单列，额度随主模型估算':m.points?'可归属样本 '+full(m.measured):'没有独立样本'
   line.title='Token 占比 '+percent(p.total?m.total/p.total:null)
   el('span',line,fmt(m.total)).title=full(m.total)
   el('span',line,percent(m.input?m.cached/m.input:null)).title=m.cached.toLocaleString()+' / '+m.input.toLocaleString()
  }
  if(!p.models.length)el('div',table,'本机未记录到该期用量','empty')
  el('small',right,(p.partial?'首期记录可能不全 · ':'')+'最近采样 '+date(p.at))
  if(p.unknown)el('small',right,'混用或记录不足，未归属 '+Number(p.unknown.toFixed(2))+'% 周额度。')
  el('small',right,'按额度变化间的主模型估算，自动审批开销随主模型计入。')
 }
 function render(resetScroll=false){
  const top=left.scrollTop,detailTop=right.scrollTop,barTop=left.querySelector('.cycle-bars')?.scrollTop||0
  left.replaceChildren();right.replaceChildren()
  const head=el('div',left,null,'line heading')
  el('strong',head,'按周额度统计')
  el('span',head,'单模型整周预估','muted')
  const list=data
  expires=list[0]?.end>Date.now()?list[0].end:null
  if(!list.length){el('div',left,'暂无该窗口的额度记录','empty');setOpen(false);return}
  const periods=from==null?list.slice(0,size):list.filter(p=>p.start>=from&&p.start<=to)
  const controls=el('div',left,null,'line cycle-range')
  function selector(label,choices,initial,choose){
   const select=el('select',controls)
   select.ariaLabel=label
   for(const [id,name] of choices)el('option',select,name).value=String(id)
   select.value=String(initial)
   select.onchange=()=>{select.blur();choose(Number(select.value));change()}
   return select
  }
  const options=list.map(p=>[p.start,date(p.start)])
  const ends=list.map(p=>[p.start,p.end>Date.now()?'至今':date(p.end)])
  selector('起始周期',options,periods.at(-1)?.start,v=>{from=v;to=Math.max(v,periods[0]?.start??v)})
  el('span',controls,'–','muted')
  selector('结束周期',ends,periods[0]?.start,v=>{to=v;from=Math.min(v,periods.at(-1)?.start??v)})
  const presets=[[1,'本期'],[4,'近4期'],[8,'近8期'],[12,'近12期'],[Infinity,'全部']]
  if(from!=null)presets.push([0,'自选'])
  selector('统计范围',presets,from==null?size:0,v=>{if(v){size=v;from=to=null}})
  const summary=forecast(periods)
  summary.forEach(m=>color(m.id))
  row(left,['起始时间','已用额度','Tokens'],'cycle-key head')
  const bars=el('div',left,null,'cycle-bars')
  for(const p of periods){
   const bar=button(bars,'',()=>{
    selected=selected===p.start?null:p.start
    right.scrollTop=0;render()
   },'row cycle-key')
   bar.ariaPressed=String(p.start===selected)
   bar.title=range(p)+' · '+status(p)+' · 已用 '+p.used+'% · '+full(p.total)
   bar.ariaLabel=bar.title
   const label=el('span',bar,date(p.start),'cycle-time')
   if(p.end>Date.now())label.classList.add('current-time')
   const cell=el('span',bar,null,'cycle-fill')
   const track=el('span',cell,null,'cycle-track')
   for(const m of p.models){
    if(!m.points)continue
    const part=el('span',track)
    part.style.width=m.points+'%'
    part.style.background=color(m.id)
   }
   el('span',cell,p.used+'%')
   el('span',bar,fmt(p.total))
   if(p.unknown){
    const part=el('span',track)
    part.style.width=p.unknown+'%';part.style.background='#9ba3ae'
   }
  }
  bars.scrollTop=resetScroll?0:barTop
  const heading=row(left,['模型','独用一周','平均命中率'],'head estimate-head')
  heading.children[1].title='只使用该主模型的区间内，模型 Tokens ÷ 周额度增量 × 100%'
  heading.children[2].title='逐期计算缓存输入 ÷ 输入，再对有输入的周期取算术平均'
  const table=el('div',left,null,'estimates')
  for(const m of summary){
   const line=el('div',table,null,'row')
   modelName(line,m.id)
   const estimate=el('span',line,m.estimate==null?'样本不足':'≈'+fmt(m.estimate))
   estimate.title='样本 '+full(m.measured)+' · 周额度累计 '+m.points+' 个百分点'+(m.estimate?' · 整周约 '+full(m.estimate):' · 至少需要 3 个百分点')
   el('span',line,percent(m.rate)).title=m.n+' 期有输入记录'
  }
  if(!summary.length)el('div',left,'尚无主模型记录','empty')
  el('small',left,'按单一主模型区间折算整周，含随附审批开销。')
  if(summary.some(m=>m.estimate==null))el('small',left,'累计可归属周额度达到 3% 后显示估算。')
  if(periods.some(p=>p.unknown))el('small',left,'灰色为混用或无法归属的额度。')
  const p=periods.find(item=>item.start===selected)
  setOpen(!!p)
  if(p)detail(p)
  left.scrollTop=top;right.scrollTop=detailTop
 }
 return {refresh,reset,receive,home(){selected=null;setOpen(false);if(data)render();refresh()},
  wake(){if(active()&&expires&&Date.now()>=expires)render()}}
}
