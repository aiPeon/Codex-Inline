// Serialized into the desktop page by orbitScript. No persistent GL context.
export function createBody(canvas,art,fragment,trails,fallback,createFlight){
 const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false})
 if(!gl)return
 const program=gl.createProgram()
 let flight,stopped=false,frame,ready=false,rollback,idle
 function dispose(){
  stopped=true
  flight?.dispose()
  if(flight)document.removeEventListener("visibilitychange",flight.visibility)
  document.removeEventListener("visibilitychange",refresh)
  clearTimeout(idle)
  clearTimeout(rollback)
  cancelAnimationFrame(frame)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
 }
 function compile(type,source){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,source)
  gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader)
  gl.deleteShader(shader)
 }
 try{
  compile(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*vec2(1.,-1.);gl_Position=vec4(p,0.,1.);}')
  compile(gl.FRAGMENT_SHADER,fragment)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 }catch(e){console.warn('Orbit shader',e.message);dispose();return}
 gl.useProgram(program)
 const loc=k=>gl.getUniformLocation(program,k)
 const [kind,time,level,infinity,burst]=['family','time','level','infinity','burst'].map(loc)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 flight=createFlight(art,gl,loc,refresh,reduced)
 document.addEventListener('visibilitychange',flight.visibility)
 let elapsed=0,earthTime=0
 const models=new Map()
 let order=[],cursor=0,goal=0,held=false,last=0,staticSide=null
 let edge=0,edgeGoal=0
 function radius(k,f,h=0){
  if(k===1)return 59+21*f
  if(k===3){
   const u=Math.min(1,Math.max(0,(f-.74)/.26))
   return 72+16*f+11*u*u*(3-2*u)-5*h
  }
  const size=k===0?.71+.29*f:.56+.48*f
  return 124/1.38*(size+(1-size)*h)
 }
 gl.enable(gl.BLEND)
 gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
 function draw(now){
  frame=0
  if(!ready||stopped)return
  const dt=Math.max(0,Math.min(100,now-last)),snap=reduced||document.hidden
  if(!snap&&dt<12){frame=requestAnimationFrame(draw);return}
  last=now
  // Native confirmation can stall the first frame. Don't jump ahead by
  // the entire stall or the previous idle interval.
  const step=Math.min(dt,20)
  if(!held)cursor+=(goal-cursor)*(snap?1:1-Math.exp(-step/86))
  if(Math.abs(cursor-goal)<.001)cursor=goal
  if(!snap)elapsed+=dt
  const t=elapsed/1000
  let moving=!held&&cursor!==goal
  const ease=(a,b)=>snap||Math.abs(a-b)<.01?b:a+(b-a)*(1-Math.exp(-dt/44))
  edge=ease(edge,edgeGoal)
  if(edge!==edgeGoal)moving=true
  const astra=models.get(3)
  const atAstra=cursor===goal&&order[goal]===3
  // The disc reaches Ultra before it collapses. Reverse this path on exit.
  if(astra&&order.includes(3)){
   if(snap||astra.on||astra.h<.68)astra.f+=(astra.target-astra.f)*(snap?1:1-Math.exp(-step/(astra.on?115:75)))
   if(Math.abs(astra.f-astra.target)<.001)astra.f=astra.target
   if(snap)astra.h=+astra.on
   else if(!astra.on)astra.h=Math.max(0,astra.h-dt/650)
   else if(astra.f>.956)astra.h=Math.min(1,astra.h+dt/1080)
   if(astra.f!==astra.target||astra.h!==+astra.on)moving=true
  }
  // Slide the neighbouring planet clear of the accretion disk and reuse its
  // GL layer once settled. Both the slide and the sky follow the same cursor.
  const proximity=astra&&order.includes(3)?Math.max(0,1-Math.abs(cursor-order.indexOf(3))):0
  const earth=models.get(1),center=order[goal]===1
  const voyage=earth&&flight.update(earth,dt,snap,center)
  // Pause the surface clock in flight so the return follows the same longitude.
  if(!snap&&!(voyage&&earth.h))earthTime+=dt/1000
  const slide=voyage?Math.min(1,earth.h*93/36):0
  const inset=slide?38*slide*slide*(3-2*slide):proximity?astra.h*proximity*35:0
  const reuse=atAstra&&staticSide===inset&&edge===0
  staticSide=atAstra&&!edge?inset:null
  if(!reuse)gl.clear(gl.COLOR_BUFFER_BIT)
  trails.clear()
  for(let i=0;i<order.length;i++){
   const distance=i-cursor,d=Math.abs(distance)
   if(d>1.33)continue
   const k=order[i],model=models.get(k)
   const {target,on,start}=model
   if(k!==3){
    model.f+=(target-model.f)*(snap?1:1-Math.exp(-step/75))
    if(k!==1)model.h=snap?+on:Math.max(0,Math.min(1,model.h+(on?1:-1)*dt/320))
    if(Math.abs(model.f-target)<.001)model.f=target
    if(model.f!==target||model.h!==+(on&&(k!==1||center)))moving=true
   }
   const {f,h}=model,progress=snap?1:Math.min(1,Math.max(0,(now-start)/800))
   const central=i===goal
   const reach=central?0:Math.max(0,Math.sign(i-goal)*edge)
   const offset=-Math.sign(i-goal)*reach*(16+inset)
   const emphasis=1+.05*reach
   const scale=emphasis*(.34+.66*Math.pow(Math.cos(Math.min(1,d)*Math.PI/2),2))
   const x=offset+distance*(155+(k===3?0:inset)),r=Math.round(248*scale)
   const transit=k===1&&voyage&&h>0
   if(transit&&flight.draw(trails.ctx,h,on,x,scale))continue
   if(!reuse&&k!==3){
    flight.dusk(transit?h*93/45:0)
    if(transit)gl.viewport(Math.round(320+2*x-320*scale),Math.round(222*(1-scale)),Math.round(640*scale),Math.round(444*scale))
    else gl.viewport(Math.round(320+x*2)-r,222-r,r*2,r*2)
    gl.uniform1i(kind,k)
    gl.uniform1f(time,k===1?earthTime:t)
    gl.uniform1f(level,f)
    gl.uniform1f(infinity,transit?0:h)
    gl.uniform1f(burst,transit?0:1-progress)
    gl.drawArrays(gl.TRIANGLES,0,3)
   }
   if(transit||atAstra&&k!==3)continue
   trails.draw(k,f+(1-f)*h,t,h,progress,x,scale)
  }
  if(!canvas.dataset.ready)canvas.dataset.ready='true'
  if(!snap&&(moving||!atAstra&&!held))frame=requestAnimationFrame(draw)
  else if(!snap&&atAstra&&!held)idle=setTimeout(refresh,astra.on?32:50)
 }
 function refresh(){
  clearTimeout(idle)
  if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0}
  if(ready&&!frame&&!stopped){
   if(document.hidden||reduced)draw(performance.now())
   else frame=requestAnimationFrame(draw)
  }
 }
 document.addEventListener('visibilitychange',refresh)
 Promise.all([trails.prepare(),...['moon','day','night','solar','clouds'].map(async(k,index)=>{
  const i=k==='clouds'?5:index // Unit 4 belongs to the flight texture.
  const img=new Image()
  img.src=art[k]
  await img.decode()
  if(stopped)return
  gl.activeTexture(gl.TEXTURE0+i)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(loc(k==='solar'?'sun':k),i)
 })]).then(()=>{ready=true;draw(performance.now())}).catch(()=>{if(!stopped)fallback()})
 canvas.onwebglcontextlost=()=>{if(!stopped)fallback()}
 // Continue from the released position while the native menu confirms selection.
 return {dispose,flight,
 radius(index){
  const k=order[index],m=models.get(k)
  return radius(k,m.on?1:m.f,m.h)
 },
 dragValue(index,value,dx){
  // Integrate 80% of the changing diameter per unit of progress.
  // Small spatial steps keep rapid and slow gestures on the same curve.
  const k=order[index]
  const steps=Math.ceil(Math.min(Math.abs(dx),200)/4)
  if(!steps)return value
  const step=dx/steps
  for(let i=0;i<steps;i++){
   const mid=Math.max(0,Math.min(1,value+step/(3.2*radius(k,value))))
   value+=step/(1.6*radius(k,mid))
   if(value<=0)return 0
   if(value>=1)return 1
  }
  return value
 },
 hint(side){
  if(edgeGoal===side)return
  edgeGoal=side
  refresh()
 },
 travel(index){
  clearTimeout(rollback)
  const origin=goal
  held=false;goal=index
  rollback=setTimeout(()=>{goal=origin;refresh()},900)
  refresh()
 },slide(dx){
  held=dx!==null
  if(held)cursor=goal-dx/155
  refresh()
 },set(keys,index,value,on,instant=false){
  clearTimeout(rollback)
  if(!order.length)cursor=index
  if(order.join()!==keys.join())staticSide=null
  order=keys;goal=index
  for(const k of keys)if(!models.has(k))models.set(k,{f:.6,target:.6,h:0,on:false,start:-1000})
  const model=models.get(keys[index])
  if(on)value=keys[index]===1?model.target:1
  if(on&&!model.on)model.start=performance.now()
  if(!model.seen&&cursor===index){model.f=value;model.h=keys[index]===1?0:+on}
  // A click eases toward its stop. Continuous scrubbing follows the pointer.
  if(instant){model.f=value;model.h=0}
  if(!frame&&!document.hidden&&performance.now()-last>32)last=performance.now()-13
  Object.assign(model,{target:value,on,seen:true})
  refresh()
 }}
}
