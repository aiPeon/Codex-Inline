// Serialized by orbitScript. Each desktop page shares one decoded atlas across menus.
// The expensive noise fields are baked into space, spiral and horizon.webp.
export function starAtlas(art){
 const tau=2*Math.PI,{sin,cos,abs}=Math
 const mix=(a,b,f)=>a+(b-a)*f, cap=x=>x<0?0:x>1?1:x
 const ease=(x,l=0,h=1)=>{const a=cap((x-l)/(h-l));return a*a*(3-2*a)}
 let seed=3712730950
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const norm=()=>rand()+rand()+rand()-1.5
 function canvas(w=220,h=w,s=2){
  const a=document.createElement('canvas')
  a.width=w*s;a.height=h*s
  const c=a.getContext('2d')
  c.setTransform(s,0,0,s,w*s/2,h*s/2)
  return c
 }
 function glow(c,x,y,r,stops){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  for(const [p,k] of stops)g.addColorStop(p,k)
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 function dot(c,x,y,r,col){
  c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
 }
 const tints=['#abd7ff','#ffe0a6','#fcbbde','#c4b9ff']
 const flares=tints.map((color,k)=>{
  const c=canvas(40,40,3)
  glow(c,0,0,19,[[0,'white'],[.056,'#ffffff'],[.103,color],[.2,color+'87'],[.36,color+'2c'],[.61,color+'0e'],[1,color+'00']])
  c.fillStyle='#ffffffc4'
  for(let i=0;i<4;i++){
   c.rotate(Math.PI/2);c.beginPath();c.moveTo(-.68,0);c.lineTo(0,i%2?11:8);c.lineTo(.68,0);c.fill()
  }
  dot(c,0,0,1.4,'white')
  return c.canvas
 })
 function flare(c,x,y,r,col=0,opacity=1){
  c.globalAlpha=cap(opacity)
  c.drawImage(flares[col],x-r,y-r,r*2,r*2)
 }
 function phase(r){return 5.65*Math.log(.305+r)-.85}
 let bg,disk,hole,ready
 async function decode(key){
  const img=new Image()
  img.src=art[key]
  await img.decode()
  return img
 }
 function prepare(){
  return ready??=Promise.all(['space','spiral','horizon'].map(decode)).then(images=>{
   ;[bg,disk,hole]=images
  })
 }
 // Keep each star on the same orbit when the user reverses a scrub.
 const particles=[]
 for(let i=0;i<680;i++){
  const a=rand()*tau,u=Math.sqrt(rand())*87,r=.1+.81*rand()**1.1,group=i%2
  const end=phase(r)+Math.PI*group+((i%7<2)?Math.PI/2:0)+norm()*.24
  const big=i<16
  particles.push({a,u,x:cos(end)*r*95,y:sin(end)*r*95,phase:rand()*tau,speed:rand()*.49+.68,
   rad:big?(i<6?10+rand()*4:4+rand()*5):rand()**3*1.07+.48,
   color:i%8===1?1:group?2:0,lag:rand()*.25,opacity:rand()*.48+.5,big})
 }
 const streams=Array.from({length:125},(_,i)=>({a:rand()*tau,r:40+rand()**1.7*102,s:rand()*.68+.46,w:.3+rand()*.7,d:rand()*3}))
 function flow(c,t,h){
  const pulse=.5+.5*sin(t*1.38)
  c.save()
  c.rotate(-.295+.03*sin(.56*t))
  const b=ease(h,.23,.94)
  c.scale(.28+.72*b,.2+.8*b)
  c.globalAlpha=ease(h,.22,.67)
  c.drawImage(hole,-160,-82,320,164)
  c.globalCompositeOperation='lighter'
  for(const p of streams){
   const a=p.a+t*p.s*1.43,dx=p.r*cos(a)
   if(sin(a)<0&&abs(dx)<39)continue
   c.globalAlpha=h*(.13+.3*sin(a)**2)*(1-ease(abs(dx),116,145))
   c.lineWidth=p.w;c.strokeStyle=dx<0?'#ffba96':'#cab4ff'
   c.beginPath();c.ellipse(0,3,p.r,p.r*.091,0,a,a+.048+p.d*.028);c.stroke()
  }
  for(let i=0;i<12;i++){
   const p=streams[i],a=p.a+t*p.s*1.5
   c.strokeStyle=i%2?'#ffd3a9':'#fdbafa';c.lineWidth=p.w
   c.globalAlpha=h*(.26+.15*pulse)
   c.beginPath();c.arc(0,0,36.1+p.d*1.15,a,a+.51);c.stroke()
  }
  for(let i=0;i<18;i++){
   const seed=streams[3*i],q=(i*.618+t*(.23+seed.s*.15))%1
   const sign=i%2?1:-1,dp=1-q
   const x=sign*(34+103*dp**1.5)
   const y=4+(seed.d-1.4)*(1+dp*5)-dp*dp*3.7
   const bright=h*sin(q*Math.PI)
   c.globalAlpha=.54*bright
   c.strokeStyle=sign>0?'#e6caff':'#ffd8ac';c.lineWidth=.45+.43*seed.w
   c.beginPath();c.moveTo(x,y);c.lineTo(x+sign*dp*10,y+dp*(seed.d-1.8));c.stroke()
   flare(c,x,y,3.5+seed.w*3,sign>0?3:1,.81*bright)
  }
  const orbit=t*.95
  for(let i=0;i<3;i++){
   const a=orbit+i*tau/3
   flare(c,36.3*cos(a),36.3*sin(a),7,2,.59*h)
  }
  flare(c,-39,5,18+6*pulse,1,h*.94)
  flare(c,42,4,16+5*(1-pulse),3,h*.82)
  c.restore()
 }
 function draw(c,f,t,h){
  const birth=ease(f,0,.52),g=ease(f,.16,1),finish=ease(f,.74,1)
  const v=ease(h),peak=sin(Math.PI*v)
  const r=72+16*f+11*finish+3*peak-5*v,scale=r/90
  const spin=f*1.83-1.56+t*.059+.7*v
  const tilt=-.44+.085*finish+.04*sin(t*.4)
  const size=.42+.48*g+.245*finish+.10*peak+.28*v,ratio=.58+.13*g+.131*finish-.51*v
  c.save()
  c.scale(scale,scale)
  glow(c,0,0,105,[[0,'#a494f0'],[.77,'#9765fc77'],[.89,'#997dff37'],[1,'#b49fff00']])
  c.drawImage(bg,-110,-110,220,220)
  c.save()
  c.beginPath();c.arc(0,0,89.9,0,tau);c.clip()
  c.globalCompositeOperation='screen'
  c.save();c.rotate(tilt);c.scale(size,size*ratio);c.rotate(spin)
  c.globalAlpha=(.43*ease(f,0,.41)+.57*ease(f,.38,1))*(1-.66*v)
  c.drawImage(disk,-110,-110,220,220)
  c.restore()
  c.globalCompositeOperation='lighter'
  c.globalAlpha=(.56*birth+.35*g)*(1-ease(h,.22,.62))
  c.save();c.rotate(tilt);c.scale(1,ratio)
  const cr=8+10*g+10*finish+12*peak
  glow(c,0,0,cr,[[0,'#fff'],[.123,'#fff2ca'],[.28,'#ffcc8a9c'],[.53,'#ff7e7431'],[1,'#ff729f00']])
  c.restore()
  // Avoid a screen blend pass for every small particle.
  c.globalCompositeOperation='lighter'
  const ct=cos(tilt),st=sin(tilt),cs=cos(spin),ss=sin(spin)
  c.fillStyle='#d1dfff'
  for(const p of particles){
   const q=.32*ease(f,p.lag*.25,.39)+.68*ease(f,.24,.79+p.lag)
   const a=p.a+t*p.speed*.045+(1.47+1.37*(1-p.u/86))*q
   const tx=(p.x*cs-p.y*ss)*size,ty=(p.x*ss+p.y*cs)*size*ratio
   const rr=p.u*(1-q*.55)
   const x=mix(rr*cos(a),tx*ct-ty*st,q),y=mix(rr*sin(a),tx*st+ty*ct,q)
   const pulse=.5+.5*sin(t*(1.21+p.speed)+p.phase)
   if(p.big){
    flare(c,x,y,p.rad*(.81+.44*pulse**3)*(1-.36*g),p.color,(.61+.39*pulse)*(.95-.36*finish))
   }else{
    c.globalAlpha=p.opacity*(.25+.33*birth-.22*g)*(.71+.29*pulse)
    c.fillRect(x-p.rad*.5,y-p.rad*.5,p.rad,p.rad)
   }
  }
  c.restore()
  if(finish>0||v>0){
   c.globalAlpha=(.11+.22*finish+.24*v)
   c.strokeStyle='#eed8ff';c.lineWidth=1.4
   c.beginPath();c.arc(0,0,89.4,0,tau);c.stroke()
  }
  c.restore()
  if(h>0){
   if(peak>.01){
    c.save();c.scale(1,.88)
    c.globalAlpha=.51*peak
    c.lineWidth=1.25;c.strokeStyle='#d2a0ff'
    c.beginPath();c.arc(0,0,16+111*v,0,tau);c.stroke()
    c.restore()
   }
   flow(c,t,h)
  }
 }
 function icon(v){
  const i=Math.round(v*5)
  let out=''
  const points=[[12,12,2.45],[6,7,1.35],[18,16,1.4],[8,17,1.1],[16,6,1.1],[4,13,.8],[20,10,.85],[11,4,.83],[13,20,.8]]
  for(const [x,y,r] of points.slice(0,[1,3,7,1,1,1][i]))out+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
  if(i>2){
   const d=i===3?'M4 12Q7 8 12 8M20 12Q17 16 12 16':i===4?'M3 13C5 6 17 4 18 11M21 11C19 18 7 20 6 13':'M2 13C3 4 19 2 18 10Q18 13 15 13M22 11C21 20 5 22 6 14Q6 11 9 11'
   out+='<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.55" transform="rotate(-25 12 12)" d="'+d+'"/>'
  }
  return out
 }
 const names=['深空','星群汇聚','星河初现','旋臂展开','螺旋星系','银河满盈']
 return {prepare,draw,icon,name:v=>names[Math.round(v*5)]}
}
