// 縦持ちで画面を90度回している時のスクロール。回した中では標準のスクロールが効かないので、指の動きを見て自分で動かす（勢いも付ける）
{const st=document.getElementById('stage'),rot=()=>/rotate/.test(st.style.transform),K=()=>+(st.style.transform.match(/scale\(([\d.]+)\)/)||[0,1])[1];
let el=null,px=0,py=0,mv=0,vx=0,vy=0,t0=0,raf=0,eat=0;
const s=document.createElement('style');s.textContent='.rotd .sc,.rotd .sc *{touch-action:none}';document.head.append(s);
const cls=()=>st.classList.toggle('rotd',rot());addEventListener('resize',()=>setTimeout(cls,0));cls();
st.addEventListener('touchstart',e=>{cancelAnimationFrame(raf);el=null;if(!rot()||e.touches.length>1||e.target.closest('input,textarea'))return;el=e.target.closest('.sc');if(!el)return;px=e.touches[0].clientX;py=e.touches[0].clientY;mv=vx=vy=0;t0=performance.now();},{passive:true});
st.addEventListener('touchmove',e=>{if(!el)return;const x=e.touches[0].clientX,y=e.touches[0].clientY,k=K(),dy=(x-px)/k,dx=-(y-py)/k,n=performance.now(),dt=Math.max(4,n-t0);px=x;py=y;t0=n;mv+=Math.abs(dx)+Math.abs(dy);
 if(mv>7){el.scrollTop+=dy;el.scrollLeft+=dx;vx=vx*.4+dx/dt*.6;vy=vy*.4+dy/dt*.6;if(e.cancelable)e.preventDefault();}},{passive:false});
st.addEventListener('touchend',()=>{if(!el)return;const b=el;el=null;if(mv<=7)return;eat=performance.now()+350;if(performance.now()-t0>90)return;let l=performance.now();const go=n=>{const d=Math.min(40,n-l);l=n;b.scrollTop+=vy*d;b.scrollLeft+=vx*d;const f=Math.pow(.996,d);vx*=f;vy*=f;if(Math.hypot(vx,vy)>.02&&b.isConnected)raf=requestAnimationFrame(go);};raf=requestAnimationFrame(go);},{passive:true});
addEventListener('click',e=>{if(performance.now()<eat){eat=0;e.stopPropagation();e.preventDefault();}},true);}   // なぞった後に、ボタンを押したことにしない
