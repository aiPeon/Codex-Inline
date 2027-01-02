// The orbital layer shares the body's animation clock and lifetime.
export function orbitTrails(canvas,atlas){
 const ctx=canvas.getContext('2d')
 ctx.setTransform(2,0,0,2,320,222)
 const tau=Math.PI*2
 function dot(x,y,r,color){
  ctx.fillStyle=color
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
 }
 function light(x,y,size,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,size)
  g.addColorStop(0,color);g.addColorStop(1,'transparent')
  dot(x,y,size,g)
 }
 return {ctx,prepare:atlas.prepare,clear(){ctx.clearRect(-160,-111,320,222)},draw(family,f,t,h,progress,x,scale){
  ctx.save()
  ctx.translate(x,0);ctx.scale(scale,scale)
  if(family===3){atlas.draw(ctx,f,t,h);ctx.restore();return}
  if(h>.01){
   ctx.save()
   const colors=['#568add','#00a79e','#2482fa']
   const ink=colors[family]
   ctx.strokeStyle=ink
   ctx.globalAlpha=h*(1-progress)
   ctx.lineWidth=2
   ctx.beginPath();ctx.arc(0,0,13+143*Math.sqrt(progress),0,tau);ctx.stroke()
   if(family===0){
    for(let i=0;i<3;i++){
     const phase=(t*.35+i/3)%1
     ctx.globalAlpha=(1-phase)*.54*h
     ctx.lineWidth=1.6-phase
     ctx.beginPath();ctx.arc(0,0,90+phase*34,0,tau);ctx.stroke()
    }
   }
   for(let i=0;i<66;i++){
    const a=i*2.4+t*(.08+.09*(i%3))
    const d=90+((i*17+t*12)%40)
    ctx.globalAlpha=h*(130-d)/40
    const x=d*Math.cos(a),y=d*Math.sin(a)
    dot(x,y,.8,ink)
    if(i%8===0)light(x,y,4,ink)
   }
   ctx.restore()
  }
  if(family===2){
   ctx.save()
   const radius=89*(.56+.48*f)*.92
   ctx.strokeStyle=h>.5?'#217ffc':'#ff7917'
   ctx.lineWidth=1.35
   ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=8
   for(let i=0;i<3+f*7;i++){
    const k=4+f*12+4*Math.sin(2*t+i)
    ctx.rotate(2.4+.016*Math.sin(t+i)+.065*f)
    ctx.globalAlpha=(.46+.32*Math.sin(t*1.7+i))*Math.min(1,Math.max(0,(scale-.34)*12))
    ctx.beginPath();ctx.moveTo(radius,-6)
    ctx.bezierCurveTo(radius+k,-24,radius+1.7*k,18,radius,7);ctx.stroke()
   }
   ctx.restore()
  }
  ctx.restore()
 }}
}
