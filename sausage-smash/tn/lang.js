// 重ねて出す画面（大会・ランキング）の訳。言葉はゲーム本体の lang/<言語>.json を使う。
// 日本語が残る中途半端な訳にはせず、全部訳せた文だけを置きかえる。data-nt の中（名前など）は訳さない
(()=>{const T=parent.ssT,L=parent.ssLang;if(!T||!L||L==='ja')return;document.documentElement.lang=L;
const JP=/[぀-ヿ一-鿿]/,F=new Set();let q=0;
const fit=()=>{q=0;for(const e of F){if(!e.isConnected)continue;let b=e;for(let i=0;i<3&&b;i++,b=b.parentElement){const c=b.clientWidth,w=b.scrollWidth;if(c>30&&w>c+2){const f=parseFloat(getComputedStyle(e).fontSize);if(f)e.style.fontSize=Math.max(f*.6,f*c/w*.97).toFixed(1)+'px';break;}}}F.clear();};
const tx=n=>{const p=n.parentElement;if(!p||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)||p.closest('[data-nt]')||!JP.test(n.data))return;const t=T(n.data);if(t!==n.data&&!JP.test(t)){n.data=t;F.add(p);q||=requestAnimationFrame(fit);}};
const el=e=>{const v=e.getAttribute&&e.getAttribute('placeholder');if(v&&JP.test(v)){const t=T(v);if(!JP.test(t))e.setAttribute('placeholder',t);}};
const scan=r=>{if(r.nodeType===3)return tx(r);if(r.nodeType!==1)return;el(r);const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;while(n=w.nextNode())n.nodeType===3?tx(n):el(n);};
new MutationObserver(m=>{for(const x of m)if(x.type==='characterData')tx(x.target);else x.addedNodes.forEach(scan);}).observe(document.body,{subtree:true,childList:true,characterData:true});
scan(document.body);let k=0;const t=setInterval(()=>{scan(document.body);if(++k>5)clearInterval(t);},1000);   // 言葉のファイルが後から届いた時のため
})();
