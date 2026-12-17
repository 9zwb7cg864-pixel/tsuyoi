import {build,dates,jst,shift,month,ranges} from "./report.mjs";
import {grid,markdown,archive} from "./export.mjs";
const el=id=>document.getElementById(id);
const box=el("business"),msg=el("bizMsg");
const esc=s=>String(s??"未計測").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const fmt=v=>typeof v==="number"?v.toLocaleString("ja-JP",{maximumFractionDigits:2}):esc(v);
const opts=arr=>arr.map(x=>"<option>"+esc(x)+"</option>").join("");
let current,page="経営サマリー",generation=0,busy=false,scenarios={};
async function read(path,init){
  const r=await fetch(path,{cache:"no-store",...init});
  if(!r.ok)throw Error([401,403].includes(r.status)?"管理者認証が必要です":r.status===429?"再試行までお待ちください":"取得不可 "+r.status);
  const v=await r.json();
  if(v.error)throw Error(v.error);
  return v;
}
const owner=body=>read(RELAY+"ss-v1-acct/obusiness",{method:"POST",body:JSON.stringify({...body,code:ownerPW||PW})});
async function task(fn){
  if(busy){msg.textContent="処理中です。完了後に再度お試しください";return;}
  busy=true;msg.textContent="集計中…";
  const g=generation;
  try{await fn();if(msg.textContent==="集計中…")msg.textContent="更新しました";}
  catch(e){if(g===generation){msg.textContent="処理失敗 · "+e.message;
    // 売上は持ち主の合言葉（利用状況のパスワードとは別）が要る。ログインし直さなくても、ここで入れられるようにする
    if(e.message==="管理者認証が必要です"){ownerPW="";el("bizAuth").hidden=false;msg.textContent="売上の集計には管理者用の合言葉（利用状況のパスワードとは別）が必要です";el("bizPw").focus();}}}
  finally{busy=false;}
}
async function loadAll(selection){
  const g=generation,days={},co={};
  const check=()=>{if(!PW||g!==generation)throw Error("ログアウト済み");};
  let stat,after="";
  do{
    check();
    stat=await read(RELAY+"ss-v1-stats/view?business=1&after="+after,{headers:{"X-Pass":PW}});
    if(stat.business!==1||!stat.co||!stat.days)throw Error("集計APIを確認してください");
    Object.assign(days,stat.days);Object.assign(co,stat.co);
    after=Object.keys(stat.days).at(-1);
  }while(stat.more&&after);
  const today=jst(stat.now);
  let a=shift(today,-29),b=today;
  if(selection){
    const p=el("period").value;
    if(p==="今日")a=b;
    else if(p==="昨日")a=b=shift(today,-1);
    else if(p==="今月")a=month(today);
    else if(p==="先月"){a=month(today,-1);b=shift(month(today),-1);}
    else if(p==="全期間")a=Object.keys(days).sort()[0]||today;
    else if(p==="任意"){a=el("since").value;b=el("until").value;}
    else a=shift(today,1-parseInt(p));
  }
  if(!a||!b||a>b||b>today||a<"2000-01-01")throw Error("期間を確認してください");
  const periods=ranges(today,a,b,selection?el("compare").value:undefined);
  let sales;
  do{
    check();sales=await owner({ranges:periods});
    if(sales.pending)await new Promise(r=>setTimeout(r,100));
  }while(sales.pending);
  const history=await read("sesaku.json");
  const online=await read(RELAY+"ss-v1-acct/online",{method:"POST",body:"{}"}).catch(()=>({all:"取得不可"}));
  check();
  const data={days,co,tot:stat.tot,now:stat.now,sales,online:online.all,history};
  const tabs=build(data,periods,selection?el("grain").value:"日");
  if(Object.keys(scenarios).length)tabs.試算保存=Object.values(scenarios);
  return {tabs,data,a,b};
}
function download(body,ext){
  const url=URL.createObjectURL(body instanceof Blob?body:new Blob([body],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="Sausage-Smash-"+jst(Date.now())+"."+ext;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function copy(promise){
  const g=generation;
  const content=promise.then(x=>markdown(x.tabs));
  let written;
  try{
    if(window.ClipboardItem&&navigator.clipboard?.write){
      written=navigator.clipboard.write([new ClipboardItem({"text/plain":content.then(t=>new Blob([t],{type:"text/plain"}),()=>Promise.reject(Error("集計失敗")))})]).then(()=>true,()=>false);
    }
  }catch{}
  const text=await content;
  if(g!==generation)return;
  try{
    if(!(await written))await navigator.clipboard.writeText(text);
    msg.textContent="全表をコピーしました · "+text.length.toLocaleString()+"文字";
  }catch{
    download(text,"txt");msg.textContent="コピーできなかったため全文を保存しました";
  }
}
el("copyAll").onclick=()=>task(()=>copy(loadAll(false)));
el("bizAuth").onsubmit=e=>{e.preventDefault();const v=el("bizPw").value.trim();if(!v)return;ownerPW=v;el("bizPw").value="";el("bizAuth").hidden=true;task(()=>copy(loadAll(false)));};
function clear(){
  generation++;el("bizAuth").hidden=true;el("bizPw").value="";current=null;box.hidden=true;box.replaceChildren();msg.textContent="";
  el("bizOpen").textContent="経営分析";scenarios={};page="経営サマリー";
}
el("out").addEventListener("click",clear);
addEventListener("pagehide",clear);
el("bizOpen").onclick=()=>{
  if(!box.hidden){clear();return;}
  box.hidden=false;
  el("bizOpen").textContent="利用状況へ";
  box.innerHTML='<header><select id="period">'+opts(["30日間","今日","昨日","7日間","14日間","90日間","今月","先月","全期間","任意"])+'</select><input type="date" id="since"><input type="date" id="until"><select id="grain">'+opts(["日","週","月"])+'</select><select id="compare">'+opts(["前期間","前日","前週","前月"])+'</select><button id="apply">適用</button><button id="theme">明暗</button></header><header><select id="format">'+opts(["Markdown","CSV ZIP","JSON","Excel"])+'</select><button id="output">経営分析レポートを出力</button></header><p id="asof"></p><div class="layout"><nav></nav><article></article></div>';
  el("theme").onclick=()=>box.classList.toggle("light");
  for(const k of ["since","until"])el(k).onchange=()=>el("period").value="任意";
  el("apply").onclick=()=>task(async()=>{page=el("grain").value==="日"?"日別KPI":el("grain").value+"別";await refresh();});
  el("output").onclick=()=>task(async()=>{
    if(!current)throw Error("未取得");
    const f=el("format").value;
    if(f==="Markdown")return copy(Promise.resolve(current));
    if(f==="JSON")download(JSON.stringify(current.tabs,(_,v)=>v??"未計測",2),"json");
    else download(archive(current.tabs,f==="Excel"),f==="Excel"?"xlsx":"zip");
    msg.textContent="表示中の集計期間で保存しました";
  });
  task(refresh);
};
el("reload").addEventListener("click",()=>{if(!box.hidden)task(refresh);});
async function refresh(){
  current=await loadAll(true);
  el("since").value=current.a;el("until").value=current.b;
  el("asof").textContent=current.a+" 〜 "+current.b+" · "+current.tabs.集計条件[1].内容+" · 端末基準 / 売上は確認済み付与分・収支暫定";
  render();
}
function table(rows){
  const [keys,...body]=grid(rows);
  return '<div class="scroll"><table><thead><tr>'+keys.map(k=>"<th>"+esc(k)+"</th>").join("")+"</tr></thead><tbody>"+body.map(row=>"<tr>"+row.map((v,i)=>'<td'+(page==="コホート"&&i>=2&&Number.isFinite(v)?' style="background:rgba(27,184,144,'+Math.min(.9,v/60)+')"':"")+">"+fmt(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table></div>";
}
function chart(rows,k){
  const max=Math.max(1,...rows.map(r=>Number(r[k])||0)),w=300/rows.length;
  const points=rows.map((r,i)=>[w*(i+.5),59-56*r[k]/max]);
  let line="";
  rows.forEach((r,i)=>{if(Number.isFinite(r[k]))line+=(i&&Number.isFinite(rows[i-1][k])?"L":"M")+points[i].join(",");});
  return '<svg viewBox="0 0 300 64" aria-label="'+esc(k)+'"><path d="'+line+'" fill="none" stroke="currentColor" stroke-width="2"/>'+rows.map((r,i)=>{
    const [x,y]=points[i];
    const note=current.tabs.施策履歴.filter(e=>e.開始.slice(0,10)===r.日付||e.終了.slice(0,10)===r.日付).map(e=>e.種類).join("・");
    const marker=note?'<path stroke="#de9d3b" stroke-dasharray="2 2" d="M'+x+' 0v64"/>':"";
    return marker+(Number.isFinite(r[k])?'<circle cx="'+x+'" cy="'+y+'" r="1.8" fill="currentColor"/>':"")+'<rect x="'+i*w+'" width="'+w+'" height="64" fill="transparent" data-tip="'+esc(r.日付+" · "+k+" "+(r[k]??"未計測")+" "+note)+'"/>';
  }).join("")+"</svg>";
}
function summary(t){
  const rows=t.日別KPI,s=t.経営サマリー[0];
  return '<p>本日・今月の速報 / グラフは選択期間</p><div class="metrics">'+["DAU","売上","課金率%","D1%","同時接続","新規","既存","累計プレイ端末","総試合","課金者","決済件数","初回課金者","既存課金者","ARPDAU","ARPPU","D7%","D30%","今月売上","今月経費","今月暫定利益","月末予測"].map(k=>{
    const v=k==="月末予測"?t.月末予測[0].予測月商:s[k];
    const c=t.速報比較.find(r=>r.指標===k);
    return '<div title="'+esc(t.集計条件.find(x=>x.項目===(k.startsWith("D")&&k!=="DAU"?"継続率":"単価")).内容)+'">'+k+"<strong>"+fmt(v)+"</strong>"+(rows.some(x=>Number.isFinite(x[k]))?chart(rows,k):"")+(c?"<small>"+c.基準+" "+fmt(c.増減)+" / "+fmt(c["増減率%"])+"%</small>":"")+"</div>";
  }).join("")+"</div>"+table(t.異常検知);
}
function render(){
  const t=current.tabs,article=box.querySelector("article"),nav=box.querySelector("nav");
  const titles=[...Object.keys(t),"登録・編集","シミュレーター"];
  if(!titles.includes(page))page=titles[0];
  nav.innerHTML=titles.map(k=>'<button aria-pressed="'+(page===k)+'">'+k+"</button>").join("");
  nav.onclick=e=>{if(e.target.tagName==="BUTTON"){page=e.target.textContent;render();}};
  article.innerHTML="<h2>"+page+'</h2><output id="hover"></output>';
  if(page==="登録・編集")return ledger(article);
  if(page==="シミュレーター")return simulate(article);
  const rows=t[page];
  if(page==="経営サマリー"){
    article.insertAdjacentHTML("beforeend",summary(t)+'<h3>直近の推移 · 金線は施策の開始・終了</h3><select id="recent">'+opts(["30日","7日"])+'</select><div id="trends" class="metrics"></div>');
    const trends=()=>{
      const w=t.直近推移.slice(-parseInt(el("recent").value));
      el("trends").innerHTML=["DAU","売上","課金率%","D1%","D7%","D30%"].map(k=>"<div>"+k+(w.some(r=>Number.isFinite(r[k]))?chart(w,k):" · 未計測／未確定")+"</div>").join("");
    };
    el("recent").onchange=trends;trends();
  }
  if(page==="日別KPI"){
    const max=Math.max(1,...rows.map(x=>x.DAU||0));
    article.insertAdjacentHTML("beforeend",'<p>新規（緑）＋ 既存（青）</p><div class="stack">'+rows.map(x=>'<div data-tip="'+x.日付+' 新規 '+fmt(x.新規)+' 既存 '+fmt(x.既存)+'"><i style="height:'+100*(x.新規||0)/max+'%"></i><i style="height:'+100*(x.既存||0)/max+'%"></i></div>').join("")+"</div>");
  }
  if(page==="ゲーム内経済")article.insertAdjacentHTML("beforeend","<h3>購入ジェム発行</h3>"+chart(rows,"現金購入ジェム発行"));
  if(page==="課金ファネル")article.insertAdjacentHTML("beforeend","<p>各段階の独立回数・順序未検証</p>"+rows.map(x=>'<div class="funnel" style="width:'+100*(x.回数||0)/Math.max(1,...rows.map(x=>x.回数||0))+'%">'+x.段階+" "+fmt(x.回数)+"</div>").join(""));
  article.insertAdjacentHTML("beforeend",table(rows));
  article.onpointermove=article.onclick=e=>{const v=e.target.closest("[data-tip]");if(v)el("hover").textContent=v.dataset.tip;};
  article.querySelectorAll("th").forEach(th=>{
    let sign=1;
    th.onclick=()=>{
      const body=th.closest("table").tBodies[0],value=r=>r.cells[th.cellIndex].textContent.replaceAll(",","");
      const cmp=(x,y)=>Number.isFinite(+x)&&Number.isFinite(+y)?x-y:x.localeCompare(y,"ja",{numeric:true});
      body.append(...Array.from(body.rows).sort((x,y)=>sign*cmp(value(x),value(y))));sign*=-1;
    };
  });
}
function ledger(article){
  const {book,kinds}=current.data.sales;
  const save=edit=>task(async()=>{await owner({edit,rev:book.rev});await refresh();});
  article.insertAdjacentHTML("beforeend",'<p>費用・収益・施策 / JST。メモは出力対象外。手数料と返金は各1回だけ登録してください。</p><form id="entry"><select name="kind">'+opts(kinds)+'</select><input required type="date" name="day"><input type="number" name="yen" min="0" value="0" required>円 <label><input type="checkbox" name="monthly">月額</label><div>施策の開始時刻・終了日時 <input type="time" name="from" value="00:00"><input type="date" name="end"><input type="time" name="to" value="23:59"></div><input name="note" maxlength="160" placeholder="施策名・内容・備考"><button>保存</button></form><p>低下の警告基準 <input type="number" id="threshold" min="1" max="100" value="'+book.threshold+'">% <button id="setAlert">変更</button></p>');
  const form=el("entry");
  let index=book.items.length;
  form.elements.day.value=form.elements.end.value=jst(current.data.now);
  form.onsubmit=e=>{
    e.preventDefault();
    const item=Object.fromEntries(new FormData(form));item.yen=+item.yen;item.monthly=!!item.monthly;
    save({index,item});
  };
  el("setAlert").onclick=()=>save({threshold:+el("threshold").value});
  book.items.forEach((x,i)=>{
    const row=document.createElement("p");
    row.innerHTML=esc([x.day,x.from,x.end,x.to,x.kind,x.yen,x.monthly?"月額":"",x.note].join(" "))+' <button>編集</button><button>削除</button>';
    row.firstElementChild.onclick=()=>{
      index=i;form.reset();
      for(const [k,v] of Object.entries(x))if(k==="monthly")form.elements[k].checked=v;else form.elements[k].value=v;
      form.scrollIntoView();
    };
    row.lastElementChild.onclick=()=>{if(confirm("この登録を削除しますか？"))save({index:i,remove:true});};
    article.append(row);
  });
}
export function estimate(v,n){
  const [u,p,f,c,a,m,e,s,r,h,z]=v;
  const pay=u*p/100*f*c,day=pay+u*a/100*m*e/1000+s/n;
  const profit=(day-pay*r/100)*n-h-z;
  return {日商:Math.round(day),月商:Math.round(day*n),年商:Math.round(day*n*12),月利益:Math.round(profit),年利益:Math.round(profit*12),"利益率%":day?Math.round(profit/day/n*10000)/100:null};
}
function simulate(article){
  const s=current.tabs.経営サマリー[0],f=current.tabs.経費利益[2];
  const n=dates(month(current.b),shift(month(current.b,1),-1)).length;
  const values={DAU:s.DAU,"日次課金率%":s["課金率%"],平均決済回数:s.平均決済回数,平均単価:s.平均単価,"広告視聴率%":null,視聴回数:null,eCPM:null,月スポンサー:f.スポンサー収益,"決済手数料率%":f.課金売上&&f.決済手数料!=null?100*f.決済手数料/f.課金売上:null,月固定費:f.固定費,月変動費:f.変動費};
  article.insertAdjacentHTML("beforeend","<p>試算 · 本日実績と今月登録分を初期値に使用。空欄は試算上のみ0と仮定。月"+n+"日、年12か月換算。保存はこの画面を閉じるまで。</p>"+Object.entries(values).map(([k,v])=>'<label>'+k+' <input type="number" min="0" step="any" value="'+(v??"")+'" placeholder="未計測"></label>').join("")+'<div id="result"></div><select id="scenario">'+opts(["悲観","標準","楽観"])+'</select><button id="keep">保存</button><div id="saved"></div>');
  const get=()=>Array.from(article.querySelectorAll("input"),x=>+x.value);
  const update=()=>{
    el("result").innerHTML=table([estimate(get(),n)]);
    el("saved").innerHTML=table(Object.values(scenarios));
  };
  el("keep").onclick=()=>{
    const k=el("scenario").value,v=get();
    scenarios[k]={試算:k,月日数:n,...Object.fromEntries(Object.keys(values).map((key,i)=>[key,v[i]])),...estimate(v,n)};
    current.tabs.試算保存=Object.values(scenarios);update();
  };
  article.oninput=update;update();
}
