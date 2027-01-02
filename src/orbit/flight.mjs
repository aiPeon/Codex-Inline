// Shared clock with the picker. First 45 ticks are rendered by body.frag.
export function createFlight(art,gl,loc,refresh,reduced){
 let video,frames,loaded=false,disposed=false,failed=false
 let flying=false,returning=false,dx=0,dy=0
 let wanted=localStorage.getItem('inline.terra')!=='aurora',selected=wanted
 const passage=loc('passage')
 gl.uniform1i(loc('voyage'),4)
 gl.activeTexture(gl.TEXTURE4)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
 function prepare(){
  if(video||!wanted)return
  video=document.createElement('video')
  video.loop=video.muted=video.playsInline=true
  video.preload='auto'
  video.src=art.loop
  frames=art.frames.map(src=>{
   const image=new Image()
   image.src=src
   return image
  })
  Promise.all(frames.map(i=>i.decode())).then(()=>{
   if(disposed)return
   gl.activeTexture(gl.TEXTURE4)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frames[0])
   loaded=true
   refresh()
  }).catch(()=>{failed=true;refresh()})
 }
 function play(){
  if(flying&&!document.hidden)video.play().catch(()=>{})
 }
 function stop(){
  if(!flying)return
  const drift=art.drift,now=drift[Math.floor(video.currentTime*30)%180]
  dx=now[0]-drift[0][0];dy=now[1]-drift[0][1]
  video.pause()
  flying=false
  returning=true
 }
 return {
  get enabled(){return wanted},
  toggle(){
   wanted=!wanted
   localStorage.setItem('inline.terra',wanted?'flight':'aurora')
   refresh()
  },
  visibility(){if(document.hidden)video?.pause();else play()},
  dispose(){
   disposed=true
   if(video){video.pause();video.removeAttribute('src');video.load()}
   frames=null
  },
  update(model,dt,snap,center){
   if(center)prepare()
   const mode=wanted&&!failed
   if(snap||!model.h||!center)selected=mode
   const on=center&&model.on&&mode===selected
   const duration=selected?(on?3100:2140):320
   model.h=!center||selected&&!loaded?0:snap?+on:
    Math.max(0,Math.min(1,model.h+(on?dt:-dt)/duration))
   if(!selected||model.h<1)stop()
   if(!model.h){returning=false;dx=dy=0}
   return selected
  },
  dusk(value){gl.uniform1f(passage,value)},
  draw(ctx,h,on,x,scale){
   const q=93*h-45
   if(q<0)return false
   ctx.save()
   ctx.translate(x,0);ctx.scale(scale,scale)
   const paint=img=>ctx.drawImage(img,-160,-111,320,222)
   if(h===1&&!reduced){
    if(!flying){flying=true;video.currentTime=0;play()}
    paint(video.readyState>=2&&!video.seeking?video:frames[47])
   }else{
    if(on){dx*=.78;dy*=.78}
    const s=Math.max(0,Math.min(1,(q-30)/18)),linger=s*s*(3-2*s)
    ctx.translate(dx*linger,dy*linger)
    const i=Math.min(47,Math.floor(q)),base=returning?48:0
    paint(frames[base+i])
    if(i<47){ctx.globalAlpha=q-i;paint(frames[base+i+1])}
   }
   ctx.restore()
   return true
  }
 }
}
