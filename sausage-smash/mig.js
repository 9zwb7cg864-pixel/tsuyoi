/* ===== 新しいドメイン（sausagesmash.com）への引っ越し =====
   ・古いURL（github.io）で開いた時：新しいドメインが開ける状態なら、この端末のデータ（ss・bad-edit で始まる項目）を持って移る
     ドメインがまだ使えない間は何もしない（今のURLのまま遊べる）。?stay=1 を付けると移らない
   ・新しいドメインで開いた時：初めての時だけ、持ってきたデータを受け取る（試合の履歴は大きいので持っていかない）
   ・index.html と game.html の一番最初に読む */
(function(){
 var NEW='sausagesmash.com',h=location.hostname,q=location.search;
 function pack(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^(ss|bad-edit)/.test(k))o[k]=localStorage.getItem(k);}return o;}
 /* 受け取る（12/13）：前は、この端末の新しいアドレスにもうアカウントがあっても、持ってきたデータで丸ごと上書きしていた
    （古いアドレスのリンクを開いただけで、別の古いアカウントに切りかわってしまう）。
    今は、進んでいる方のアカウントで遊び、もう一方は「引き継ぎ・連携」の「前のアカウントに戻す」に残す（どちらも消えない） */
 function J(s){try{return JSON.parse(s||'null');}catch(e){return null;}}
 function prog(pf){var p=J(pf)||{};return {nm:p.name||'',lv:p.lv|0,g:p.games|0,v:(p.lv|0)*1e6+(p.games|0)};}
 function take(d){
  var ma=J(localStorage.getItem('ss-acct')),ta=J(d['ss-acct']);if(!(ma&&ma.id))ma=null;if(!(ta&&ta.id))ta=null;
  var mp=prog(localStorage.getItem('ss-prof')),tp=prog(d['ss-prof']);
  if(ma&&ta&&ma.id===ta.id)return '';   /* 同じアカウント：そのまま（データはサーバーにある） */
  var prev=(J(localStorage.getItem('ss-acct-prev'))||[]).concat(J(d['ss-acct-prev'])||[]),use=!ma||tp.v>mp.v,k;
  if(use){
   if(ma){prev.unshift({id:ma.id,sec:ma.sec,nm:mp.nm,lv:mp.lv,t:Date.now()});localStorage.removeItem('ss-acct');}
   ['ss-pt','ss-base','ss-bq'].forEach(function(x){localStorage.removeItem(x);});   /* 前のアカウントの保存の印は使わない */
   for(k in d)if(/^(ss|bad-edit)/.test(k)&&!/^(ss-acct-prev|ss-dev)$/.test(k))localStorage.setItem(k,d[k]);
  }else if(ta)prev.unshift({id:ta.id,sec:ta.sec,nm:tp.nm,lv:tp.lv,t:Date.now()});
  var cur=J(localStorage.getItem('ss-acct')),seen={},L=[];
  for(var i=0;i<prev.length;i++){var x=prev[i];if(!x||!x.id||seen[x.id]||(cur&&cur.id===x.id))continue;seen[x.id]=1;L.push(x);}
  localStorage.setItem('ss-acct-prev',JSON.stringify(L.slice(0,5)));
  return use?(ma?'swap:'+mp.lv:''):(ta?'keep:'+tp.lv:'');}
 try{var m=location.hash.match(/[#&]mig=([^&]+)/);if(m){if(!localStorage.getItem('ss-mig')){var d=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));var nt=take(d);if(nt)try{sessionStorage.setItem('ssMigNote',nt);}catch(e){}}
  localStorage.setItem('ss-mig',String(Date.now()));if(history.replaceState)history.replaceState(null,'',location.pathname+q);}}catch(e){}
 /* 移る */
 if(!/github\.io$/.test(h)||/[?&](stay|edit|pose|demo|dev)=/.test(q))return;
 var mm=function(x){try{return window.matchMedia&&matchMedia(x).matches;}catch(e){return false;}};
 var alone=navigator.standalone===true||mm('(display-mode: standalone)')||mm('(display-mode: fullscreen)')||mm('(display-mode: minimal-ui)');
 var payload=function(){try{return encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(pack())))));}catch(e){return '';}};
 /* ホーム画面のアイコン（古いアドレス）から開いた時：飛ばさずに遊べるままにして、追加し直しのお知らせを出す */
 if(alone){var ua=navigator.userAgent||'',isA=/Android/i.test(ua),isI=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  var show=function(){if(!/game(\.html)?$/.test(location.pathname))return;try{if(sessionStorage.getItem('ss-old-note'))return;sessionStorage.setItem('ss-old-note','1');}catch(e){}var I='#170a2e',F='"Hiragino Sans","Noto Sans JP",system-ui,sans-serif',d=document.createElement('div');
   d.style.cssText='position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;background:rgba(18,8,40,.8);font-family:'+F;
   var u='https://'+NEW+'/?from=old#mig='+payload(),href=isI?'x-safari-'+u:isA?'intent://'+NEW+'/?from=old#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u)+';end':u;
   var bt=function(c,t){return '<a href="#" data-k="'+c+'" style="display:block;min-width:250px;margin:8px auto 0;padding:11px 18px;border:3px solid '+I+';border-radius:14px;box-shadow:0 4px 0 '+I+';text-decoration:none;font-weight:900;font-size:17px;white-space:nowrap;'+(c==='go'?'background:linear-gradient(180deg,#ffe066,#ffb400);color:'+I:'background:linear-gradient(180deg,#8a80a8,#5d5577);color:#fff')+'">'+t+'</a>';};
   d.innerHTML='<div style="max-width:470px;padding:18px 24px 20px;border:3px solid '+I+';border-radius:20px;background:linear-gradient(180deg,#5b35b8,#3a1f7c);box-shadow:0 6px 0 '+I+';color:#fff;text-align:center">'+
    '<div style="font-weight:900;font-size:21px;white-space:nowrap">新しいアドレスに引っ越しました</div>'+
    '<div style="margin-top:8px;font-size:14px;line-height:1.6"><span style="display:block;white-space:nowrap">Sausage Smash は <b style="color:#ffe066">sausagesmash.com</b> になりました。</span><span style="display:block;white-space:nowrap">新しいアドレスでホーム画面に追加し直して、</span><span style="display:block;white-space:nowrap">このアイコンは削除してください。</span></div>'+
    bt('go','新しいアドレスで開く')+bt('later','あとで')+'</div>';
   ['pointerdown','pointerup','touchstart','touchend','mousedown','mouseup'].forEach(function(t){d.addEventListener(t,function(e){e.stopPropagation();});});
   d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-k]');if(!a)return;e.preventDefault();e.stopPropagation();if(a.getAttribute('data-k')==='go')location.href=href;d.remove();});
   document.body.appendChild(d);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show);else show();
  return;}
 var done=false,go=function(){if(done)return;done=true;var s=payload();
  var qs=q.replace(/[?&]t=\d+/,'').replace(/^&/,'?');location.replace('https://'+NEW+'/'+(qs.length>1?qs:'')+(s?'#mig='+s:''));};
 /* 新しいドメインだけが「ほかのサイトから読んでよい」印（_headers）を付けて返す。準備中のエラーページでは移らない */
 try{var ac=window.AbortController?new AbortController():null;setTimeout(function(){if(ac)ac.abort();},4000);
  fetch('https://'+NEW+'/manifest.json?c='+Date.now(),{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){if(r.ok)go();}).catch(function(){});}catch(e){}
})();
