/* ===== 新しいドメイン（sausagesmash.com）への引っ越し =====
   ・古いURL（github.io）で開いた時：新しいドメインが開ける状態なら、この端末のデータ（ss・bad-edit で始まる項目）を持って移る
     ドメインがまだ使えない間は何もしない（今のURLのまま遊べる）。?stay=1 を付けると移らない
   ・新しいドメインで開いた時：初めての時だけ、持ってきたデータを受け取る（試合の履歴は大きいので持っていかない）
   ・index.html と game.html の一番最初に読む */
(function(){
 var NEW='sausagesmash.com',h=location.hostname,q=location.search;
 function pack(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^(ss|bad-edit)/.test(k))o[k]=localStorage.getItem(k);}return o;}
 /* 受け取る */
 try{var m=location.hash.match(/[#&]mig=([^&]+)/);if(m){if(!localStorage.getItem('ss-mig')){var d=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));for(var k in d)if(/^(ss|bad-edit)/.test(k))localStorage.setItem(k,d[k]);}
  localStorage.setItem('ss-mig',String(Date.now()));if(history.replaceState)history.replaceState(null,'',location.pathname+q);}}catch(e){}
 /* 移る */
 if(!/github\.io$/.test(h)||/[?&](stay|edit|pose|demo|dev)=/.test(q))return;
 var done=false,go=function(){if(done)return;done=true;var s='';try{s=encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(pack())))));}catch(e){}
  var qs=q.replace(/[?&]t=\d+/,'').replace(/^&/,'?');location.replace('https://'+NEW+'/'+(qs.length>1?qs:'')+(s?'#mig='+s:''));};
 /* 新しいドメインだけが「ほかのサイトから読んでよい」印（_headers）を付けて返す。準備中のエラーページでは移らない */
 try{var ac=window.AbortController?new AbortController():null;setTimeout(function(){if(ac)ac.abort();},4000);
  fetch('https://'+NEW+'/manifest.json?c='+Date.now(),{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){if(r.ok)go();}).catch(function(){});}catch(e){}
})();
