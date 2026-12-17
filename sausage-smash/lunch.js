/* ランチボックス。ゲームと同じ Three.js・描画面を使い、可動部ごとに形をまとめる。 */
function createLunchScene(){
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-4,4,4,-4,.1,100)
 cam.position.set(0,5.2,19);cam.lookAt(0,0,0)
 const uni={
  aspect:{value:new T.Vector2()},clock:{value:0},motion:{value:0},pulse:{value:0},
  shade:{value:0},rain:{value:0},glint:{value:0},body:{value:new T.Color()},base:{value:new T.Color()},
  trim:{value:new T.Color()},metal:{value:new T.Color()}
 }
 // 細い放射光、着地影と開封時の光は1枚の背景で描く。
 const back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:uni,depthWrite:false,depthTest:false,
  vertexShader:`
   uniform vec2 aspect; varying vec2 p;
   void main(){p=position.xy*aspect;gl_Position=vec4(position.xy,.99,1.);}`,
  fragmentShader:`
   varying vec2 p;uniform float clock,motion,shade,rain,pulse;
   void main(){
    vec2 d=p-vec2(0.,1.8*motion);
    float r=length(d), a=atan(d.y,d.x+.0001);
    vec3 sky=mix(vec3(.13,.38,.84),vec3(.45,.11,.84),shade);
    vec3 glow=mix(vec3(.34,.87,1.),vec3(.98,.64,1.),shade);
    vec3 hue=.5+.5*cos(a+clock*.7+vec3(0.,-2.1,2.1));
    sky=mix(sky,.06+.62*hue,rain*.86);
    vec3 col=mix(glow,sky,smoothstep(0.,3.7,r));
    col=mix(col,vec3(.076,.035,.298),smoothstep(2.8,7.,r));
    float rays=smoothstep(.28,.32,cos(16.*(a-.058*clock)));
    col+=rays*vec3(.05,.055,.067)*(1.+.45*shade);
    vec2 shadow=vec2(p.x,(p.y+1.86+.67*motion)*4.8);
    col*=.39+.61*smoothstep(0.,3.,length(shadow));
    col=mix(col,mix(vec3(1.,.96,.59),vec3(1.,.88,1.),shade),motion*(1.-smoothstep(.45,3.4,r)));
    col+=pulse*vec3(.79,.72,.57)*(1.-smoothstep(.2,6.,length(p)));
    gl_FragColor=vec4(col,1.);
   }`
 }))
 back.frustumCulled=false;back.renderOrder=-10;scene.add(back)
 const paint=new T.ShaderMaterial({
  uniforms:uni,
  vertexShader:`
   attribute vec4 tint; varying vec3 n; varying vec4 v;
   varying vec2 xy;
   void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    xy=pos.xy;n=normalMatrix*normal;v=tint;gl_Position=projectionMatrix*pos;
   }`,
  fragmentShader:`
   uniform vec3 body,base,trim,metal; uniform float rain,clock,glint;
   varying vec3 n; varying vec4 v; varying vec2 xy;
   void main(){
    if(v.w<-.5){gl_FragColor=vec4(v.rgb,1.);return;}
    vec3 c=v.rgb;
    if(v.w>.5){
     c=v.w<1.5?body:v.w<2.5?base:v.w<3.5?trim:metal;
     if(rain>.0&&v.w<3.5){
      vec3 stripe=.56+.44*cos((xy.x*.95-xy.y*.64-clock*.95)+vec3(0.,2.094,4.189));
      c=mix(c,stripe*(v.w>2.5?.67:1.),rain);
     }
    }
    vec3 N=normalize(n);float l=dot(N,normalize(vec3(-.48,.83,.58)));
    float a=.57+.24*smoothstep(-.4,.42,l)+.23*step(.18,l)+.13*step(.69,l);
    vec3 col=c*a+vec3(.045,.016,.05);
    float spec=dot(N,normalize(vec3(-.32,.49,.81)));
    col+=vec3(.23,.14,.055)*smoothstep(.91,.994,spec);
    col=mix(col,vec3(1.,.94,.76),.92*smoothstep(.988,.996,spec));
    col+=vec3(.34,.16,.07)*smoothstep(.74,.97,1.-abs(N.z))*step(.1,l);
    col+=glint*vec3(.75,.67,.52);
    gl_FragColor=vec4(col,1.);
   }`
 })
 function place(parent,item,x=0,y=0,z=0){parent.add(item);item.position.set(x,y,z);return item}
 const group=(p,...a)=>place(p,new T.Group(),...a)
 const box=group(scene),hinge=group(box,0,1.57,-1.25),lid=group(hinge,0,0,1.25)
 const handle=group(lid,0,1.23,0),lock=group(lid,0,.18,1.44)
 const ink=0x130e30,red=1,base=2,trim=3,bronze=4
 function part(p,g,c,x,y,z,b=.052){
  const m=place(p,new T.Object3D(),x,y,z)
  m.userData={g,c,b}
  return m
 }
 function block(p,c,x,y,z,W,H,D,r=.06,b=.05,dome=false){
  let s=new T.Shape(),a=W/2-r,k=H/2-r
  s.moveTo(-a,-k);s.lineTo(a,-k)
  if(dome){s.lineTo(a,-k+.08);s.absellipse(0,.08-k,a,2*k-.08,0,Math.PI,false)}
  else{s.lineTo(a,k);s.lineTo(-a,k)}
  s.closePath()
  let g=new T.ExtrudeGeometry(s,{depth:D-2*r,bevelThickness:r,bevelSize:r,bevelSegments:3,curveSegments:22})
  g.center();let m=part(p,g,c,x,y,z,b);if(dome)m.rotation.y=Math.PI/2
  return m
 }
 function orb(p,c,x,y,z,a,b,d,line=.04){return part(p,new T.SphereGeometry(1,14,10).scale(a,b,d),c,x,y,z,line)}
 block(box,base,0,.75,0,4.34,1.43,2.52,.22,.075)
 block(box,trim,0,1.44,0,4.5,.21,2.68,.08,.055)
 block(box,0xffc342,0,1.535,0,4.26,.05,2.43,.02,0)
 block(lid,red,0,.65,0,2.54,1.31,4.36,.125,.073,true)
 block(lid,trim,0,-.016,0,4.15,.09,2.3,.04,.024)
 block(lid,base,0,-.067,0,3.87,.055,2.02,.024,.017)
 block(lid,trim,0,.057,0,4.51,.155,2.69,.06,.045)
 for(let i of [-1,1]){
  block(lid,trim,i*2.18,.638,0,2.36,1.18,.105,.04,.034,true)
  block(lid,base,i*2.235,.61,0,2.13,1.03,.06,.025,.025,true)
  block(lid,bronze,i*1.04,1.32,0,.51,.2,.5,.075,.045)
  block(handle,bronze,i*1.04,.34,0,.235,.63,.26,.045,.036)
  block(box,bronze,i*1.22,1.57,-1.25,.62,.25,.27,.09)
  orb(box,0xffbb62,i*1.9,.31,1.26,.062,.064,.025,.018)
 }
 block(lid,bronze,0,.185,1.353,.73,.35,.235,.095,.046)
 block(box,trim,0,1.085,1.295,.58,.49,.138,.065)
 block(lock,bronze,0,-.405,.045,.485,.86,.145,.067,.045)
 block(lock,trim,0,-.5,.126,.289,.41,.082,.038,.024)
 orb(lock,0xffb449,0,-.53,.179,.1,.095,.045,.018)
 function tube(p,pts,r,c,b=.03){
  const path=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)))
  return part(p,new T.TubeGeometry(path,12,r,7,false),c,0,0,0,b)
 }
 // 取っ手のソーセージ
 const meat=group(handle,0,.81,0)
 function sausage(R){
  let pos=[],idx=[],N=30,M=18
  for(let i=0;i<=N;i++){
  let t=(i/N-.5)*Math.PI,x=1.42*Math.sin(t),r=R*Math.sqrt(Math.max(.00001,1-(x/1.42)**8))
  for(let j=0;j<=M;j++){
  let q=2*Math.PI*j/M;pos.push(x,.094*x*x+r*Math.cos(q),r*Math.sin(q))
  let k=i*(M+1)+j;if(i*j)idx.push(k-M-2,k,k-1,k-M-2,k-M-1,k)
  }}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g
 }
 part(meat,sausage(.345),0xc6400a,0,0,0,.06)
 for(let i of [-1,1])for(let j of [-1,0,1])orb(meat,0xb44212,i*1.495,.19+j*.125,0,.173,.09,.145,.034).rotation.z=i*j*.54
 for(let i of [-1,0,1]){
  let pts=[]
  for(let j=0;j<=12;j++){let a=-.32+j*.106,x=.49*i+.16*(j/6-1);pts.push([x,.094*x*x+.344*Math.sin(a),.344*Math.cos(a)])}
  tube(meat,pts,.042,0x4b1209,0)
 }
 orb(meat,0xfff2c8,-.95,.26,.275,.196,.034,.027,0).rotation.z=-.12
 orb(lid,0xffe9bf,-1.54,.8,1.046,.26,.048,.04,0).rotation.z=.16
 // 外側の輪郭は頂点順を反転して同じメッシュに格納。色が変わっても作り直さない。
 function batch(parent){
  const pos=[],normal=[],tint=[],index=[],v=new T.Vector3(),color=new T.Color()
  function append(g,mat,c){
   const start=pos.length/3,outline=c===ink
   const nm=new T.Matrix3().getNormalMatrix(mat),a=g.attributes.position,n=g.attributes.normal
   color.setHex(c)
   for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i).applyMatrix4(mat);pos.push(v.x,v.y,v.z)
    v.fromBufferAttribute(n,i).applyMatrix3(nm);normal.push(v.x,v.y,v.z)
    tint.push(color.r,color.g,color.b,outline?-1:c<=4?c:0)
   }
   for(let i=0;i<(g.index?g.index.count:a.count);i+=3){
    const j=g.index?g.index.array:null
    index.push(start+(j?j[i]:i),start+(j?j[i+(outline?2:1)]:i+(outline?2:1)),start+(j?j[i+(outline?1:2)]:i+(outline?1:2)))
   }
  }
  for(const m of parent.children.slice()){
   const {g,c,b}=m.userData;if(!g)continue
   m.updateMatrix();append(g,m.matrix,c)
   if(b){
    g.computeBoundingBox();const s=g.boundingBox.getSize(v)
    append(g,m.matrix.clone().scale(s.set(1+2*b/s.x,1+2*b/s.y,1+2*b/s.z)),ink)
   }
   parent.remove(m);g.dispose()
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(tint,4))
  geometry.setIndex(index)
  parent.add(new T.Mesh(geometry,paint))
 }
 for(const p of [box,lid,handle,lock,meat])batch(p)
 function render(renderer,width,height,pose){
  const {colors,clock,motion,pulse,glint,rank,drop,bounce,shake,squash,hop,unlock,open,swing}=pose
  const u=Math.min(width/7.65,height/9.9)
  cam.left=-width/2/u;cam.right=-cam.left;cam.top=height/2/u;cam.bottom=-cam.top;cam.updateProjectionMatrix()
  uni.aspect.value.set(cam.right,cam.top)
  uni.clock.value=clock;uni.motion.value=motion;uni.pulse.value=pulse;uni.glint.value=glint
  uni.shade.value=rank>=3?1:0;uni.rain.value=rank===4?1:0
  uni.body.value.setHex(colors[0]);uni.base.value.setHex(colors[1])
  uni.trim.value.setHex(colors[2]);uni.metal.value.setHex(colors[3])
  box.position.set(.075*shake*Math.sin(clock*64),-1.77+6.8*(1-drop*drop)+.68*Math.abs(bounce)-.79*motion+hop,0)
  box.rotation.y=-.45+.065*Math.sin(clock*1.48)+.53*motion-.2*(1-drop)
  box.rotation.z=.046*shake*Math.cos(clock*58)+.28*(1-drop)+.055*bounce
  const stretch=1/Math.sqrt(squash)
  box.scale.set(stretch,squash,stretch)
  lock.rotation.x=-unlock*(1.54+.31*swing)
  hinge.rotation.x=-open*(2.36+.21*swing)
  handle.rotation.x=.38*bounce+.12*shake*Math.sin(clock*56)+open*.39*swing
  renderer.render(scene,cam)
 }
 return {render,dispose(){
  scene.traverse(o=>{if(o.geometry)o.geometry.dispose()})
  paint.dispose();back.material.dispose()
 }}
}

// 1回の昇格と最後の開封を別に調整する。時間はミリ秒。演出は抽選をしない。
const lunchFX={
 drop:305,step:355,change:.71,final:1020,shake:240,unlock:155,lid:225,burst:348,
 rise:287,fly:556,travel:275,spread:156,flash:85,
 // 色、表示名、本体と金具の色、跳ねる高さ、音程、振動時間
 levels:[
  ['brown','茶','Brown',[0xb44212,0xa33a10,0x69200e,0xe77827],.13,392,12],
  ['silver','銀','Silver',[0xc9e3ff,0xabc6e3,0x506790,0xe1f3ff],.19,523,16],
  ['gold','金','Gold',[0xffbd24,0xffa612,0xa44105,0xffe77b],.25,659,22],
  ['purple','紫','Purple',[0xaa55fb,0x8435e1,0x451188,0xffbd48],.32,784,33],
  ['rainbow','虹','Rainbow',[0xff78fc,0xffce45,0x9b42ff,0xffd359],.4,1047,45]
 ]
}
function lunchTone(hz,vol,life,slide=1){
 if(typeof ac==='undefined'||!ac||ac.state!=='running')return
 const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain()
 o.type='sine';o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*slide,t+life)
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+life)
 o.connect(g);g.connect(mOut());o.start(t);o.stop(t+life)
}
function lunchHaptic(ms){
 try{
  const h=window.Capacitor?.Plugins?.Haptics
  if(h&&window.Capacitor.isPluginAvailable?.('Haptics'))h.impact({style:ms>=40?'HEAVY':ms>=20?'MEDIUM':'LIGHT'}).catch(()=>{})
  else navigator.vibrate?.(ms)
 }catch(e){}
}
function showLunch({demo,state,before,claim,leave,ja}){
 const fx=lunchFX,levels=fx.levels,txt=(jp,en)=>ja?jp:en
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const icons={coin:'coin',gem:'ic_gem',gtk:'ic3_ticket',xp:'ic3_xp'}
 const label={coin:txt('コイン','Coins'),gem:txt('ジェム','Gems'),gtk:txt('ガチャチケット','Gacha Ticket'),xp:txt('経験値','XP')}
 const src=k=>'ui/'+icons[k]+'.webp?v=1'
 const name=txt('ランチボックス','Lunch Box'),tap=txt('タップで開ける','Tap to open'),back=txt('タップで戻る','Tap to return')
 const model=createLunchScene(),d=document.createElement('div'),prev=document.activeElement
 const el=id=>d.querySelector('#lx'+id)
 const sum=k=>'<div class="lxSum uo2" id="lxSum'+k+'"><img alt="'+label[k]+'" src="'+src(k)+'"><span>'+before[k]+'</span></div>'
 d.id='lxDialog';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',name)
 d.innerHTML='<div id="lxHud"><div id="lxHead" class="uo3"></div>'+sum('gem')+sum('coin')+'</div>'+
  '<button type="button" id="lxHit"></button><img id="lxPrize" alt="" hidden>'+
  '<div id="lxMsg" class="uo3" aria-live="polite"></div><div id="lxHint" class="uo2"></div><div id="lxFlash"></div>'
 const hit=el('Hit'),msg=el('Msg'),hint=el('Hint'),prize=el('Prize'),flash=el('Flash')
 const title=n=>{el('Head').textContent=demo?name+txt('（試し開け）',' · Preview'):name+' ×'+n}
 title(state.count)
 const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>clamp(t)**2*(3-2*clamp(t)),arc=t=>4*t*(1-t)
 const mode=x=>{d.dataset.state=x}
 let start=performance.now(),press=0,drawn=-Infinity,skip=false,rank=-1,target=0,amount=0,kind='',to=0,score=-1
 let sumEl,coinEl,lastCount=-1,lastFx=-1,closed=false,fly=[],width=0,height=0,unit=1,dx=0,dy=0
 function layout(){
  width=d.clientWidth;height=d.clientHeight;unit=Math.min(width/7.65,height/9.9)
  d.style.setProperty('--u',unit+'px')
  // 使用ロジック上の横長画面で測る。縦持ち時に回転した座標を二度変換しない。
  if(coinEl){
   const hud=el('Hud')
   dx=hud.offsetLeft+sumEl.offsetLeft+coinEl.offsetLeft+coinEl.offsetWidth/2-width/2
   dy=hud.offsetTop+sumEl.offsetTop+coinEl.offsetTop+coinEl.offsetHeight/2-height/2
  }
 }
 function close(){
  if(closed)return
  closed=true;d.remove();document.body.classList.remove('lxOn')
  model.dispose();leave();prev?.focus?.({preventScroll:true})
 }
 function rankUp(i,quiet){
  rank=i
  const [color,jp,en,,,hz,vibrate]=levels[i]
  d.dataset.color=color
  if(quiet)return
  msg.textContent=txt(jp,en)
  lunchTone(hz,.1+i*.018,.21,1.07);lunchTone(hz*2,.048,.14)
  lunchHaptic(vibrate)
 }
 function setGift(gift,after){
  target=levels.findIndex(v=>v[0]===gift.color)
  if(target<0||!Object.prototype.hasOwnProperty.call(icons,gift.kind))throw Error('gift')
  amount=gift.amount;kind=gift.kind;to=after[kind]
  prize.src=src(kind)
  if(!el('Sum'+kind))el('Head').insertAdjacentHTML('afterend',sum(kind))
  sumEl=el('Sum'+kind);coinEl=sumEl.firstElementChild
  for(let i=0;i<(target>=3?8:5)&&!reduced;i++){
   const img=new Image();img.className='lxFly';img.alt='';img.src=src(kind);img.hidden=true
   d.appendChild(img);fly.push(img)
  }
  layout();title(Math.max(0,state.count-1))
 }
 function balance(t){
  const n=Math.round(to-amount*(1-t))
  if(n!==lastCount){sumEl.lastElementChild.textContent=n;lastCount=n}
  sumEl.style.transform='scale('+(1+.12*arc(t))+')'
 }
 function result(){
  rankUp(target,true);mode('done')
  msg.textContent=label[kind]+' +'+amount;hint.textContent=back;hit.setAttribute('aria-label',back)
  balance(1);for(const img of fly)img.hidden=true
  flash.style.opacity=0;prize.hidden=false
  prize.style.transform='translateY('+(-3.02*unit)+'px)'
  drawn=-Infinity
 }
 async function open(){
  window.sfxInit?.();mode('waiting');skip=false;press=performance.now()
  lunchTone(385,.14,.115,.42);lunchHaptic(12)
  msg.textContent='';hint.textContent=txt('確認中…','Checking…')
  try{
   const {gift,after}=await claim()
   if(closed)return
   setGift(gift,after)
  }catch(e){
   mode('retry');msg.textContent=txt('箱をタップして再確認','Tap the box to retry')
   hint.textContent=txt('箱の外をタップで戻る','Tap outside to return')
   return
  }
  if(skip||reduced){result();return}
  // 通信にかかった時間で途中の色を飛ばさない。
  press=performance.now();mode('play');rankUp(0,true)
  hint.textContent=txt('タップでスキップ','Tap to skip')
  hit.setAttribute('aria-label',hint.textContent);drawn=-Infinity
 }
 function action(onBox){
  switch(d.dataset.state){
   case 'waiting':skip=true;break
   case 'play':result();break
   case 'idle':case 'retry':if(onBox)open();else close();break
   default:close()
  }
 }
 function flight(t){
  const rise=clamp((t-fx.burst)/fx.rise)
  if(!rise)return
  prize.hidden=false
  const y=-3.02+3.82*(1-rise)**3-.22*Math.sin(Math.PI*rise)
  prize.style.transform='translateY('+y*unit+'px) rotateY('+(360*(1-rise)**2)+'deg) scale('+(smooth(rise*1.4)+.16*arc(rise))+')'
  for(let i=0;i<fly.length;i++){
   const f=clamp((t-fx.fly-fx.spread*i/(fly.length-1))/fx.travel),img=fly[i]
   img.hidden=f===0||f===1
   if(img.hidden)continue
   const k=f*f,x=dx*k+arc(f)*unit*(.57+i%3*.23)
   const y=dy*k-unit*(1-k)*3.02+arc(f)*unit*(i%2?.61:-.52)
   img.style.transform='translate('+x+'px,'+y+'px) rotate('+(i%2?1:-1)*240*f+'deg) scale('+(.16+.17*arc(f))+')'
  }
  const progress=clamp((t-fx.fly-fx.travel)/fx.spread)
  if(progress>0){
   balance(progress)
   const n=Math.floor(progress*3)
   if(n!==score){score=n;lunchTone(990+125*n,.072,.105);if(!n)lunchHaptic(14)}
  }
 }
 function animate(now){
  if(document.hidden||glLostT)return
  const stage=d.dataset.state,active=stage==='play',done=stage==='done'
  const elapsed=Math.max(0,now-start),ms=Math.max(0,now-press)
  const rate=active||elapsed<700?60:done?15:30
  if(now-drawn<1000/rate-2)return
  drawn=now
  if(width!==d.clientWidth||height!==d.clientHeight)layout()
  const intro=active||done||reduced?1:clamp(elapsed/fx.drop)
  let shake=0,hop=0,glint=0,pulse=0,open=0,unlock=0,motion=0,swing=0
  const landed=Math.max(0,elapsed-fx.drop)/1000
  const bounce=active||done||reduced?0:Math.sin(landed*24)*Math.exp(-landed*7)
  let squash=1-bounce*.16
  if(stage==='waiting')shake=.35
  if(active){
   const step=Math.floor(ms/fx.step),k=ms/fx.step-step,t=ms-target*fx.step
   const current=Math.min(target,step+(k>=fx.change?1:0))
   if(current>rank)rankUp(current,false)
   if(t<0){
    const jump=arc(clamp(k/fx.change)),lift=levels[step+1][4]
    hop=lift*jump;unlock=jump*.37;open=jump*.105
    squash-=.12*Math.sin(Math.PI*2*k);shake=.32*jump
   }
   if(current>0){
    const since=ms-(current-1+fx.change)*fx.step
    glint=(1-smooth(since/fx.flash))*(current>=3?.87:.58)
    pulse=(1-smooth(since/(fx.flash*2)))*(current>=3?.96:.64)
   }
   if(t>=0){
    const special=target>=3
    shake=(1-smooth((t-fx.shake*.72)/(fx.shake*.38)))*smooth(t/80)*(special?1.27:.88)
    squash-=.064*shake
    unlock=smooth((t-fx.unlock)/100)
    motion=smooth((t-120)/420);open=smooth((t-fx.lid)/225)
    swing=Math.sin((t-fx.burst)*.026)*Math.exp(-Math.max(0,t-fx.burst)*.006)
    const impact=Math.exp(-(((t-fx.burst)/fx.flash)**2))
    pulse=Math.max(pulse,impact);flash.style.opacity=impact*(special?.91:.67)
    if(t>=fx.unlock&&lastFx<1){lastFx=1;lunchTone(720,.14,.085,.48)}
    if(t>=fx.burst&&lastFx<2){
     lastFx=2;lunchTone(660,.15,.46);lunchTone(988,.11,.41)
     if(special){lunchTone(1320,.11,.62);lunchTone(1650,.07,.55)}
     lunchHaptic(levels[target][6]+24);msg.textContent=label[kind]+' +'+amount
    }
    flight(t)
    if(t>=fx.final){result();return animate(now)}
   }
  }else if(done){
   open=unlock=motion=1
   if(!reduced)prize.style.transform='translateY('+unit*(-3.02+.053*Math.sin(elapsed*.004))+'px)'
  }
  const i=Math.max(0,rank)
  model.render(renderer,width,height,{rank:i,colors:levels[i][3],clock:reduced?0:elapsed*.001,
   motion,pulse,glint,drop:intro,bounce,shake,squash,hop,unlock,open,swing})
 }
 mode(state.count?'idle':'empty');rankUp(0,true)
 msg.textContent=state.count?tap:txt('ランダム・フレンド対戦で勝ち＋2、負け＋1','Random or friend match · Win +2 / Loss +1')
 if(!state.count){
  msg.appendChild(document.createElement('br'))
  msg.append(txt('10ポイントで1箱、1日5箱まで（日本時間0時更新）','10 points per box · 5 per day · Resets at midnight JST'))
 }
 hint.textContent=state.count?'':state.points+'/10　'+txt('今日 ','Today ')+state.today+'/5　'+back
 hit.setAttribute('aria-label',state.count?tap:back)
 for(const type of ['pointerdown','pointerup','touchstart','touchend'])d.addEventListener(type,e=>e.stopPropagation())
 d.addEventListener('click',e=>{e.stopPropagation();action(e.target===hit)})
 d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();action(false)}})
 document.body.classList.add('lxOn');document.body.appendChild(d);layout();hit.focus({preventScroll:true})
 return animate
}
