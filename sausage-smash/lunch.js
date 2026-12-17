/* ランチボックス。ゲームと同じ Three.js・描画面を使い、可動部ごとに形をまとめる。 */
function createLunchScene(){
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-4,4,4,-4,.1,100)
 cam.position.set(0,5.2,19);cam.lookAt(0,0,0)
 const photo=new T.TextureLoader().load('ui/lunch_bg.webp',()=>{uni.ready.value=true})
 photo.minFilter=T.LinearFilter;photo.generateMipmaps=false
 const uni={
  photo:{value:photo},ready:{value:false},fit:{value:new T.Vector2()},aspect:{value:new T.Vector2()},clock:{value:0},
  lift:{value:0},heat:{value:0},lightColor:{value:new T.Color()},prism:{value:0},
  rain:{value:0},glint:{value:0},body:{value:new T.Color()},base:{value:new T.Color()},
  trim:{value:new T.Color()},metal:{value:new T.Color()}
 }
 // 背景の中央を残して全面に敷き、シートに接地影と箱から漏れた光だけを重ねる。
 const back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:uni,depthWrite:false,depthTest:false,
  vertexShader:`
   uniform vec2 aspect,fit; varying vec2 p,st;
   void main(){p=position.xy*aspect;st=.5+.5*position.xy*fit;gl_Position=vec4(position.xy,.99,1.);}`,
  fragmentShader:`
   varying vec2 p,st;uniform sampler2D photo;uniform bool ready;uniform float lift,heat,prism;uniform vec3 lightColor;
   void main(){
    vec3 col=ready?texture2D(photo,st).rgb:vec3(1.,.83,.74);
    vec2 base=p-vec2(.29,-2.14);
    float shade=1.-smoothstep(.45,1.,length(vec2(base.x/3.28,(base.y-.045*base.x)/.88)));
    float contact=1.-smoothstep(.55,1.,length((base-vec2(-.22,.1))/vec2(2.88,.65)));
    col*=1.-vec3(.55,.66,.47)*(shade*.53+contact*.47)*(1.-.84*lift);
    vec2 q=(p-vec2(0.,-.52+lift*.48))/vec2(3.65,2.45);
    float glow=heat*(1.-smoothstep(.49,1.,length(q)));
    vec3 color=lightColor;
    if(prism>.5&&glow>0.)color=.58+.42*cos(p.x*1.6+vec3(0.,2.094,4.189));
    gl_FragColor=vec4(mix(col,color+.16,glow),1.);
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
 // 上からのぞいたときにも奥行きが見えるよう、側面とふちを中空にする。
 function tray(c,y,w,h,d,round,line){
  const shape=new T.Shape(),hole=new T.Path()
  const rect=(path,x,z)=>{path.moveTo(-x,-z);path.lineTo(x,-z);path.lineTo(x,z);path.lineTo(-x,z);path.closePath()}
  rect(shape,w/2-round,d/2-round);rect(hole,1.85+round+line,.94+round+line)
  shape.holes.push(hole)
  const g=new T.ExtrudeGeometry(shape,{depth:h-2*round,bevelThickness:round,bevelSize:round,bevelSegments:3})
  g.center();g.rotateX(-Math.PI/2)
  part(box,g,c,0,y,0,line)
 }
 tray(base,.75,4.34,1.43,2.52,.089,.068)
 tray(trim,1.44,4.5,.21,2.68,.07,.04)
 tray(bronze,1.555,4.24,.11,2.43,.039,.017)
 tray(0x472032,1.055,4.075,.95,2.19,.02,0)
 block(box,0x793b38,0,.58,0,4.13,.18,2.26,.076,.025)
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
 // ふたのすき間の発光と、その手前に漂う湯気。半透明の部分は奥行きを書き込まない。
 const seam=place(box,new T.Mesh(new T.BoxGeometry(4.42,1,2.64),new T.ShaderMaterial({
  uniforms:uni,transparent:true,depthWrite:false,
  vertexShader:`
   varying float x;
   void main(){x=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
   varying float x;uniform float heat,prism;uniform vec3 lightColor;
   void main(){
    vec3 color=mix(lightColor,.55+.45*cos(x*1.6+vec3(0.,2.094,4.189)),prism);
    gl_FragColor=vec4(color+.35,min(1.,heat*2.));
   }`
 })))
 function instances(parent,geometry,material,n){
  const m=place(parent,new T.InstancedMesh(geometry,material,n))
  m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return m
 }
 const temp=new T.Object3D(),puff=new T.SphereGeometry(1,12,8)
 const mist=instances(box,puff,new T.ShaderMaterial({
  uniforms:uni,transparent:true,depthWrite:false,
  vertexShader:`
   varying vec3 n; varying float vapor;
   void main(){
    n=normalMatrix*normal;vapor=instanceColor.r;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 n;varying float vapor;uniform vec3 lightColor;
   void main(){
    float a=max(0.,normalize(n).z);
    gl_FragColor=vec4(mix(lightColor,vec3(1.),vapor),a*a*(.52+.39*vapor));
   }`
 }),24)
 const color=new T.Color()
 for(let i=0;i<24;i++)mist.setColorAt(i,color.setScalar(i<6?.07:.97))
 function vapor(progress,strength,leak){
  seam.visible=leak>0
  seam.scale.y=.08+leak*.29;seam.position.y=1.55+leak*.14
  seam.rotation.x=-.066*leak
  mist.visible=progress>0&&progress<1
  if(!mist.visible)return
  for(let i=0;i<24;i++){
   const side=i%2?1:-1,j=Math.floor(i/2)
   if(i<6){
    temp.position.set(side*(.49+j*.68),1.59+leak*.16,1.36)
    temp.scale.set(.89,.05+.46*leak,.29).multiplyScalar(.001+Math.sin(progress*Math.PI))
   }else{
    const k=(j-3)%3,row=Math.floor((j-3)/3)
    const t=Math.min(1,Math.max(0,(progress-.07*k-.05*row)/.77))
    const r=.001+(.088+.23*t)*Math.sin(Math.PI*t)*strength
    const x=1.04+.45*row+.64*t+.19*Math.sin(10*t+row+side)
    temp.position.set(side*x,1.57+(1.34+.35*row)*strength*t,1.64+.28*t)
    temp.scale.set(r,r*1.66,r)
   }
   temp.updateMatrix();mist.setMatrixAt(i,temp.matrix)
  }
  mist.instanceMatrix.needsUpdate=true
 }
 // 箱の中身と残高へ飛んでいく粒は同じもの。カメラ正面を向けた板に既存のアイコンを貼る。
 let pile,texture,pieces=[]
 function fill(kind,image){
  texture=new T.Texture(image)
  texture.minFilter=T.LinearFilter;texture.generateMipmaps=false
  if(image.complete&&image.naturalWidth)texture.needsUpdate=true
  else image.onload=()=>{texture.needsUpdate=true}
  if(kind==='gtk')pieces.push([0,2.32,0,2.46,.06])
  else{
   const rows=[6,5,6,5,4,3]
   rows.forEach((count,row)=>{
    for(let j=0;j<count;j++){
     const x=(j-(count-1)*.5)*.64
     const y=1.77+.36*Math.floor(row/3)+.32*(1-x*x/3)+.09*Math.cos(j*8-row)
     const z=(row%3-1)*.82
     pieces.push([x,y,z,.94+.1*Math.sin(j*4+row),.38*Math.sin(j*3+row*9)])
    }
   })
   pieces.sort((a,b)=>a[2]-b[2]||a[1]-b[1])
  }
  pile=instances(scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
   map:texture,transparent:true,depthWrite:false,alphaTest:.04
  }),pieces.length)
  pile.quaternion.copy(cam.quaternion);pile.renderOrder=3
 }
 const view=new T.Matrix4(),v=new T.Vector3()
 function fly(t,dx,dy){
  if(!pile)return
  const fx=lunchFX
  pile.visible=texture.image.naturalWidth>0&&t>=fx.reveal&&t<fx.fly+fx.travel+fx.spread
  if(!pile.visible)return
  box.updateMatrixWorld()
  view.makeRotationFromQuaternion(cam.quaternion).transpose().multiply(box.matrixWorld)
  const emerge=Math.min(1,(t-fx.reveal)/fx.rise)
  let count=0
  for(let i=0;i<pieces.length;i++){
   const [x,y,z,size,tilt]=pieces[i]
   const order=pieces.length===1 ? .5 : ((i*13)%pieces.length)/(pieces.length-1)
   const f=Math.max(0,Math.min(1,(t-fx.fly-fx.spread*order)/fx.travel))
   if(f===1)continue
   const k=f*f,arc=4*f*(1-f)
   v.set(x,y-.45*(1-emerge)**2,z).applyMatrix4(view)
   // 最初に跳ね上げ、ほかの残高の下を通って目的のアイコンに吸い込む。
   const lift=(1.32+(i%5)*.34)*(1-k)-k
   temp.position.set(v.x*(1-k)+dx*k+arc*((i%3-1)*.51+dx*k*.17),
    v.y*(1-k)+dy*k+arc*lift,v.z+3*arc+k*5)
   temp.scale.setScalar(size*(1-.37*(1-emerge)**2)*(1-.53*k))
   temp.rotation.z=tilt+f*(i%2?2:-2)
   temp.updateMatrix();pile.setMatrixAt(count++,temp.matrix)
  }
  pile.count=count;pile.instanceMatrix.needsUpdate=true
 }
 function render(renderer,width,height,pose){
  const {colors,clock,motion,heat,glint,rank,drop,bounce,squash,hop,unlock,spin,leak,steam,power,t,dx,dy,unit}=pose
  cam.left=-width/2/unit;cam.right=-cam.left;cam.top=height/2/unit;cam.bottom=-cam.top;cam.updateProjectionMatrix()
  uni.aspect.value.set(cam.right,cam.top)
  const ratio=width/height/(1600/699)
  uni.fit.value.set(Math.min(1,ratio),Math.min(1,1/ratio))
  uni.clock.value=clock;uni.heat.value=heat;uni.glint.value=glint
  uni.lightColor.value.setHex(lunchFX.light[power]);uni.prism.value=power===4?1:0
  uni.rain.value=rank===4?1:0
  uni.body.value.setHex(colors[0]);uni.base.value.setHex(colors[1])
  uni.trim.value.setHex(colors[2]);uni.metal.value.setHex(colors[3])
  const heightOff=6.8*(1-drop*drop)+.62*Math.abs(bounce)+hop
  uni.lift.value=Math.min(1,heightOff*1.4)
  box.position.set(0,-2.4+heightOff,0)
  box.rotation.set(.055+.32*motion,-.39+.025*Math.sin(clock*1.48)+.28*motion-.2*(1-drop),
   .24*(1-drop)+.055*bounce+.15*hop*Math.sin(clock*36))
  const stretch=1/Math.sqrt(squash)
  box.scale.set(stretch,squash,stretch)
  lock.rotation.x=-unlock*1.63
  handle.rotation.x=.38*bounce+.51*hop
  hinge.visible=spin<1
  if(spin>0){
   // 脱離後はふたの中心を軸に回し、画面の上端より先まで飛ばす。
   const y=(cam.top+6)*spin*(1.38-.38*spin)
   hinge.position.set(-5.6*spin,2.41+y,y*.44)
   lid.position.set(0,-.84,0)
   hinge.rotation.set(-4.1*spin,.57*spin,6.6*spin)
  }else hinge.rotation.x=-.15*leak
  vapor(steam,.85+.21*power,leak)
  fly(t,dx/unit,-dy/unit)
  renderer.render(scene,cam)
 }
 return {render,fill,dispose(){
  scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)o.geometry.dispose()})
  paint.dispose();back.material.dispose();photo.dispose()
  seam.material.dispose();mist.material.dispose();pile?.material.dispose();texture?.dispose()
 }}
}

// 1回の昇格と最後の開封を別に調整する。時間はミリ秒。演出は抽選をしない。
const lunchFX={
 drop:305,finger:2450,step:360,final:1060,flash:88,
 // 昇格1回の中で留め金が戻る時点、跳ね始め、ふたが閉じる時点、色が変わる時点（割合）
 latch:.25,jump:.5,seal:.76,change:.84,
 // 開封開始からの時間と各動作の長さ
 unlock:74,lid:145,spin:410,tilt:286,steam:370,reveal:210,rise:88,fly:535,travel:312,spread:206,
 light:[0xffb33c,0x60caff,0xffb100,0xb93aff,0xff7cf5],
 // 色、表示名、本体と金具の色、跳ねる高さ、音程、振動時間
 levels:[
  ['brown','茶','Brown',[0xb44212,0xa33a10,0x69200e,0xe77827],.14,392,12],
  ['silver','銀','Silver',[0xc9e3ff,0xabc6e3,0x506790,0xe1f3ff],.25,523,16],
  ['gold','金','Gold',[0xffbd24,0xffa612,0xa44105,0xffe77b],.36,659,22],
  ['purple','紫','Purple',[0xaa55fb,0x8435e1,0x451188,0xffbd48],.48,784,33],
  ['rainbow','虹','Rainbow',[0xff78fc,0xffce45,0x9b42ff,0xffd359],.61,1047,45]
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
 d.id='lxDialog';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true')
 d.innerHTML='<div id="lxHud"><div id="lxHead" class="uo3"></div>'+sum('gem')+sum('coin')+'</div>'+
  '<button type="button" id="lxHit"></button><img id="lxPrize" alt="" hidden>'+
  '<div id="lxMsg" class="uo3" aria-live="polite"></div><div id="lxHint" class="uo2"></div><div id="lxFinger" class="uo2" aria-hidden="true" hidden>'+txt('タップして開封','Tap to open')+'</div>'
 const hit=el('Hit'),msg=el('Msg'),hint=el('Hint'),prize=el('Prize'),finger=el('Finger')
 const title=n=>{el('Head').textContent=demo?name+txt('（試し開け）',' · Preview'):name+' ×'+n}
 title(state.count)
 const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>clamp(t)**2*(3-2*clamp(t)),arc=t=>4*t*(1-t)
 const mode=x=>{d.dataset.state=x}
 let start=performance.now(),press=0,drawn=-Infinity,skip=false,rank=-1,target=0,amount=0,kind='',to=0,score=-1
 let sumEl,coinEl,lastCount=-1,click=-1,lastFx=-1,closed=false,width=0,height=0,unit=1,dx=0,dy=0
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
  d.setAttribute('aria-label',name+' '+txt(jp,en))
  if(quiet)return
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
  if(!reduced&&!skip)model.fill(kind,prize)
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
  balance(1);prize.hidden=false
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
  hint.textContent=''
  hit.setAttribute('aria-label',txt('タップでスキップ','Tap to skip'));drawn=-Infinity
 }
 function action(onBox){
  switch(d.dataset.state){
   case 'waiting':skip=true;break
   case 'play':result();break
   case 'idle':case 'retry':if(onBox)open();else close();break
   default:close()
  }
 }
 function collect(t){
  const progress=kind==='gtk'?(t>=fx.fly+fx.travel+fx.spread*.5?1:0):clamp((t-fx.fly-fx.travel)/fx.spread)
  if(progress>0){
   balance(progress)
   const n=Math.floor(progress*3)
   if(n!==score){if(score<0)lunchHaptic(14);score=n;lunchTone(990+125*n,.072,.105)}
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
  finger.hidden=stage!=='idle'||intro<1
  if(!finger.hidden)finger.style.transform='translate(-50%,'+(reduced?0:unit*.05*Math.sin(elapsed*.006))+'px)'
  let hop=0,glint=0,heat=0,leak=0,steam=0,spin=0,unlock=0,motion=0,power=0,t=-1
  const landed=Math.max(0,elapsed-fx.drop)/1000
  const bounce=active||done||reduced?0:Math.sin(landed*24)*Math.exp(-landed*7)
  let squash=1-bounce*.16
  if(active){
   const step=Math.floor(ms/fx.step),k=ms/fx.step-step
   t=ms-target*fx.step
   const current=Math.min(target,step+(k>=fx.change?1:0))
   if(current>rank)rankUp(current,false)
   if(t<0){
    // 留め金が戻った後、すき間が光って湯気が出る。最後に着地して昇格。
    power=step+1
    if(click<step*2){click=step*2;lunchTone(1170+115*step,.11,.075,.42)}
    if(k>=fx.latch&&click===step*2){click++;lunchTone(670+95*step,.12,.082,1.75);lunchHaptic(9+step*3)}
    unlock=arc(clamp(k/fx.latch))*(.57+.09*power)
    steam=clamp((k-fx.latch)/(1-fx.latch))
    leak=arc(clamp((k-fx.latch)/(fx.seal-fx.latch)))*(.52+.15*power)
    heat=Math.min(1,leak)
    hop=levels[power][4]*arc(clamp((k-fx.jump)/(fx.change-fx.jump)))
    squash-=.09*arc(clamp((k-fx.change)/(1-fx.change)))
   }else{
    power=target
    const special=target>=3
    unlock=smooth(t/fx.unlock)
    steam=clamp((t-fx.unlock)/fx.steam)
    leak=arc(clamp((t-fx.unlock)/(fx.reveal-fx.unlock)))
    heat=(.66+.08*target)*arc(clamp((t-fx.unlock)/(fx.fly-fx.unlock)))
    motion=smooth((t-fx.unlock)/fx.tilt)
    spin=clamp((t-fx.lid)/fx.spin)
    if(lastFx<0){lastFx=0;lunchTone(820,.14,.095,.47)}
    if(t>=fx.lid&&lastFx===0){
     lastFx=1;lunchTone(245,.13,.24,3.1);lunchHaptic(levels[target][6]+24)
    }
    if(t>=fx.reveal&&lastFx===1){
     lastFx=2;lunchTone(660,.15,.46);lunchTone(988,.11,.41)
     if(special){lunchTone(1320,.11,.62);lunchTone(1650,.07,.55)}
     msg.textContent=label[kind]+' +'+amount
    }
    collect(t)
    if(t>=fx.final){result();return animate(now)}
   }
   if(current>0){
    const since=ms-(current-1+fx.change)*fx.step
    glint=(1-smooth(since/fx.flash))*(current>=3?.65:.4)
    heat=Math.max(heat,(1-smooth(since/(fx.flash*1.6)))*(current>=3?.98:.68))
    if(since<fx.flash)power=current
   }
  }else if(done){
   spin=unlock=motion=1
  }
  const i=Math.max(0,rank)
  model.render(renderer,width,height,{rank:i,colors:levels[i][3],clock:reduced?0:elapsed*.001,
   motion,heat,glint,drop:intro,bounce,squash,hop,unlock,spin,leak,steam,power,t,dx,dy,unit})
 }
 mode(state.count?'idle':'empty');rankUp(0,true)
 msg.textContent=state.count?'':txt('ランダム・フレンド対戦で勝ち＋2、負け＋1','Random or friend match · Win +2 / Loss +1')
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
