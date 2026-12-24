// 重ねて出す画面（大会・ランキング・称号・プロフィール）の訳。この画面だけの言葉は lang/tn-<言語>.json、残りはゲーム本体の訳（ssT）を使う。
// 短い言葉が多いので、本体の辞書とは分けてある（混ぜると、本体の訳していない文の一部だけが変わってしまう）。
// 名前など人が書いた文字は、前後に見えない印（U+2060）を付けて渡すと訳さない。data-nt の中も訳さない。日本語の時は何もしない
(()=>{const T=parent.ssT,L=parent.ssLang;if(!T||!L||L==='ja')return;document.documentElement.lang=L;
const JP=/[぀-ヿ一-鿿]/,F=new Set();let q=0,D={},R=[];
const tr=(s,n=0)=>{const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/),k=m[2];if(!k||!JP.test(k)||/^\u2060[^\u2060]*\u2060$/.test(k))return s;let v=D[s]||D[k];
 if(v==null&&n<4)for(const[r,o]of R){const x=r.exec(k);if(x){v=o.replace(/\$(\d)/g,(_,i)=>tr(x[i]||'',n+1));break;}}
 return m[1]+(v??(n?k:T(k)))+m[3];};
window.ssTr=s=>tr(s).replace(/\u2060/g,'');
const fit=()=>{q=0;const o=[];for(const e of F){if(!e.isConnected)continue;let b=e;for(let i=0;i<3&&b;i++,b=b.parentElement){if(/auto|scroll/.test(getComputedStyle(b).overflowX))break;const c=b.clientWidth,w=b.scrollWidth;if(c>30&&w>c+2){const f=parseFloat(getComputedStyle(e).fontSize);if(f)o.push([e,Math.max(f*.6,f*c/w*.97)]);break;}}}
 F.clear();for(const[e,f]of o)e.style.fontSize=f.toFixed(1)+'px';};   // 幅を全部測ってから、まとめて縮める（交互にすると重い）
const tx=n=>{const p=n.parentElement;if(!p||n.__t===n.data||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)||p.closest('[data-nt]')||!JP.test(n.data))return;const t=tr(n.data);n.__t=t;if(t!==n.data){n.data=t;F.add(p);q||=requestAnimationFrame(fit);}};
const el=e=>{const v=e.getAttribute&&e.getAttribute('placeholder');if(v&&e.__p!==v&&JP.test(v)){e.__p=tr(v);e.setAttribute('placeholder',e.__p);}};
const scan=r=>{if(r.nodeType===3)return tx(r);if(r.nodeType!==1)return;el(r);const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;while(n=w.nextNode())n.nodeType===3?tx(n):el(n);};
const go=j=>{D=j.d||{};R=(j.r||[]).map(x=>[new RegExp(x[0]),x[1]]);scan(document.body);
 new MutationObserver(m=>{for(const x of m)if(x.type==='characterData')tx(x.target);else x.addedNodes.forEach(scan);}).observe(document.body,{subtree:true,childList:true,characterData:true});};
fetch('../lang/tn-'+L+'.json?v=2').then(r=>r.json()).then(go).catch(()=>go({}));
})();
