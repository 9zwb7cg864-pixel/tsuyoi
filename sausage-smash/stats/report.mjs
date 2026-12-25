export const jst=ms=>new Date(ms+32400000).toISOString().slice(0,10);
export const shift=(d,n)=>jst(Date.parse(d)+86400000*n);
const gap=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
export function dates(a,b){
  return Array.from({length:gap(a,b)+1},(_,i)=>shift(a,i));
}
const missing="未計測", pending="未確定";
const num=Number.isFinite;
const round=x=>num(x)?Math.round(x*10000)/10000:null;
const ratio=(a,b,k=1)=>num(a)&&b>0?round(k*a/b):null;
const pct=(a,b)=>ratio(a,b,100);
const sum=(rows,k)=>rows.length&&rows.every(r=>num(r[k]))?rows.reduce((a,r)=>a+r[k],0):null;
export function month(d,n=0){
  return jst(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1+n,1));
}
export function ranges(today,a,b,compare="前期間"){
  const n=gap(a,b)+1;
  const offset=compare==="前週"?7:compare==="前日"?1:n;
  const last=d=>month(d,-1).slice(0,8)+String(Math.min(+d.slice(8),+shift(month(d),-1).slice(8))).padStart(2,"0");
  return [[a,b],compare==="前月"?[last(a),last(b)]:[shift(a,-offset),shift(b,-offset)],[month(today),today],[today,today],[month(today,-1),shift(month(today),-1)]];
}
export function costs(items,d){
  const out={};
  for(const x of items){
    if(x.end||x.day>d)continue;
    if(x.day!==d&&!(x.monthly&&Math.min(+x.day.slice(8),+shift(month(d,1),-1).slice(8))===+d.slice(8)))continue;
    const key=["広告収益","スポンサー収益","返金","決済手数料","ストア手数料"].includes(x.kind)?x.kind:x.monthly?"固定費":"変動費";
    out[key]=(out[key]||0)+x.yen;
  }
  return out;
}
export function finance(items,a,b,gross,days){
  const totals={};
  for(const d of dates(a,b))for(const [k,v] of Object.entries(costs(items,d)))totals[k]=(totals[k]||0)+v;
  const {広告収益,スポンサー収益,返金,決済手数料,ストア手数料,固定費,変動費}=totals;
  const fees=(決済手数料||0)+(ストア手数料||0);
  const spend=fees+(固定費||0)+(変動費||0);
  const revenue=num(gross)?gross+(広告収益||0)+(スポンサー収益||0)-(返金||0):null;
  const profit=num(revenue)&&Object.keys(totals).some(k=>!["返金","広告収益","スポンサー収益"].includes(k))?revenue-spend:null;
  return {課金売上:gross,広告収益,スポンサー収益,返金,決済手数料,ストア手数料,固定費,変動費,
    返金後:num(gross)&&num(返金)?gross-返金:null,手数料控除後:num(gross)&&num(返金)&&num(決済手数料)&&num(ストア手数料)?gross-返金-fees:null,
    暫定総収益:revenue,登録経費:num(profit)?spend:null,暫定営業利益:profit,"利益率%":pct(profit,revenue),ユーザー日費用:num(profit)?ratio(spend,days):null,暫定損益分岐売上:num(profit)?spend:null};
}
const offsets=[1,2,3,7,14,30,60,90];
export function retention(co,a,b,today,n,days){
  let den=0,hits=0,waiting=false;
  for(const d in co)if(d>=a&&d<=b){
    if(shift(d,n)>=today){waiting=true;continue;}
    if(days&&!num(days[shift(d,n)]?.active))return null;
    den+=co[d][0];hits+=co[d][n]||0;
  }
  return den?pct(hits,den):waiting?pending:null;
}
function pay(p,active){
  if(!p)p={};
  return {売上:p.amount,決済件数:p.count,課金者:p.payers,初回課金者:p.newPay,既存課金者:num(p.payers)?p.payers-p.newPay:null,
    初回売上:p.initial,再購入売上:num(p.amount)?p.amount-p.initial:null,期間内追加決済:num(p.count)?p.count-p.payers:null,
    "課金率%":pct(p.payers,active),ARPU:ratio(p.amount,active),ARPPU:ratio(p.amount,p.payers),
    平均単価:ratio(p.amount,p.count),単価中央値:p.median,平均決済回数:ratio(p.count,p.payers),iOS売上:p.ios,購入ジェム:p.gems};
}
const zero={amount:0,count:0,payers:0,newPay:0,initial:0,ios:0,gems:0};
export function build(data,periods,grain="日"){
  const {days,co,tot,now,sales,online,history}=data;
  const today=jst(now),[[a,b],[pa,pb]]=periods;
  const {book}=sales,items=book.items;
  const first=Object.keys(days).sort()[0];
  const salesDay=d=>sales.daily[d]||(sales.start&&d>=sales.start&&d<=today?zero:null);
  const unique=(l,h)=>{
    if(!tot.since||l<tot.since||gap(l,h)>90)return null;
    let u=0;
    for(const d of dates(l,h)){
      const v=days[d];if(!v||!num(v.active))return null;
      u+=v.active;
      for(let i=1;i<=gap(l,d);i++)u-=v["gap_"+i]||0;
    }
    return u;
  };
  function day(d){
    const v=days[d]||{},u=v.active,newUsers=num(u)?v.fresh||0:null;
    const mau=unique(shift(d,-29),d);
    const p=salesDay(d);
    const row={日付:d,状態:d===today?"集計中":days[d]?"記録済":"取得不可",DAU:u,新規:newUsers,既存:num(u)?u-newUsers:null,
      復帰:tot.since&&gap(tot.since,d)>=8&&num(u)?v.back||0:null,WAU:unique(shift(d,-6),d),MAU:mau,
      "定着度%":pct(u,mau),"新規比%":pct(newUsers,u),"既存比%":num(u)?pct(u-newUsers,u):null,
      アプリ開始:v.apps,ブラウザ開始:num(u)&&num(v.apps)?u-v.apps:null,訪問:v.visitors,旧プレイ端末:v.players,総試合:v.games,参加完了:v.entries,開始回数:v.starts,
      CPU:v.done_cpu,CPU複:v.done_cpu2,ランダム:v.done_rand,フレンド:v.done_fr,フレンド複:v.done_fr4,
      平均参加:ratio(v.entries,u),プレイ秒:v.sec,旧端末平均秒:ratio(v.sec,v.players),...pay(p,u),ARPDAU:ratio(p?.amount,u)};
    for(const n of offsets)row["D"+n+"%"]=retention(co,d,d,today,n,days);
    return row;
  }
  const daily=dates(a,b).map(day),prior=dates(pa,pb).map(day);
  for(const r of daily){
    const w=dates(shift(r.日付,-6),r.日付);
    r.DAU移動平均=ratio(sum(w.map(d=>days[d]||{}),"active"),7);
    r.売上移動平均=ratio(sum(w.map(d=>salesDay(d)||{}),"amount"),7);
  }
  function overview(i){
    const [l,h]=periods[i],p=sales.periods[i],u=unique(l,h);
    const rows=dates(l,h).map(d=>days[d]||{});
    const ad=sum(rows,"active");
    const r={開始:l,終了:h,アクティブ:u,平均DAU:ratio(ad,rows.length),新規:sum(rows.map(x=>({n:num(x.active)?x.fresh||0:null})),"n"),
      総試合:sum(rows,"games"),プレイ秒:sum(rows,"sec"),...pay(sales.start&&l>=sales.start?p:null,u),記録分売上:p.count?p.amount:null,記録分決済:p.count||null,記録分購入者:p.payers||null,
      "期間内複数購入率%":pct(p.second,p.payers),期間内3回以上:sales.start&&l>=sales.start?p.third:null};
    for(const n of offsets)r["D"+n+"%"]=retention(co,l,h,today,n,days);
    return r;
  }
  const summaries=periods.map((_,i)=>overview(i));
  const [cur,prev]=summaries;
  const compare=Object.keys(cur).slice(2).map(k=>{
    const x=cur[k],y=prev[k],diff=num(x)&&num(y)?round(x-y):null;
    return {指標:k,対象:x,比較:y,増減:diff,"増減率%":pct(diff,y)};
  });
  const fin=periods.map(([l,h],i)=>({開始:l,終了:h,...finance(items,l,h,summaries[i].売上,sum(dates(l,h).map(d=>days[d]||{}),"active"))}));
  const tabs={};
  tabs.経営サマリー=[{...day(today),同時接続:online,累計プレイ端末:tot.players,今月売上:fin[2].課金売上,今月経費:fin[2].登録経費,今月暫定利益:fin[2].暫定営業利益}];
  const snapshot=tabs.経営サマリー[0],yesterday=day(shift(today,-1));
  for(const n of [1,7,30]){
    const k="D"+n+"%",target=shift(today,-n-1),prior=shift(target,-1);
    snapshot[k]=retention(co,target,target,today,n,days);
    yesterday[k]=retention(co,prior,prior,today,n,days);
    snapshot["D"+n+"初回日"]=target;
  }
  const monthPrev={今月売上:fin[4].課金売上,今月経費:fin[4].登録経費,今月暫定利益:fin[4].暫定営業利益};
  tabs.速報比較=Object.keys(snapshot).filter(k=>num(snapshot[k])).map(指標=>{
    const m=Object.hasOwn(monthPrev,指標),y=m?monthPrev[指標]:yesterday[指標],x=snapshot[指標],diff=num(y)?round(x-y):null;
    return {指標,基準:m?"先月全体比":"前日比",現在:x,基準値:y,増減:diff,"増減率%":pct(diff,y)};
  });
  tabs.期間集計=summaries;
  tabs.前期間比較=compare;
  tabs.累計=[{利用記録初日:first,訪問端末:tot.visitors,プレイ端末:tot.players,開始計測端末:tot.tracked,総試合:tot.games,プレイ秒:tot.sec,
    ...pay(sales.start?sales.total:null,tot.players),本番判定等不可件数:sales.unknown,複数購入者:sales.start?sales.second:null,初回から2回目平均日数:round(sales.delay),"2回目到達率%":pct(sales.second,sales.total?.payers),"3回以上":sales.start?sales.third:null}];
  tabs.日別KPI=daily;tabs.比較日別=prior;
  for(const grain of ["週","月"]){
    const groups=Object.groupBy(daily,r=>grain==="月"?month(r.日付):shift(r.日付,-((new Date(r.日付).getUTCDay()+6)%7)));
    tabs[grain+"別"]=Object.entries(groups).map(([k,v])=>({起点:k,平均DAU:ratio(sum(v,"DAU"),v.length),期間端末:unique(v[0].日付,v.at(-1).日付),売上:sum(v,"売上"),新規:sum(v,"新規"),総試合:sum(v,"総試合"),決済:sum(v,"決済件数")}));
  }
  tabs.コホート=Object.keys(co).sort().map(d=>({初回日:d,新規:co[d][0],...Object.fromEntries(offsets.map(n=>["D"+n+"%",retention(co,d,d,today,n,days)]))}));
  tabs.ローリング90日窓=Object.keys(co).sort().map(d=>{
    const v=co[d];
    return {初回日:d,観測終了:shift(d,90)<today?shift(d,90):today,状態:shift(d,90)<today?"終了":"集計中",
      ...Object.fromEntries(offsets.map(n=>["D"+n+"以降%",shift(d,n)>=today?pending:v.last?pct(Object.entries(v.last).reduce((a,[k,c])=>a+(+k>=n?c:0),0),v[0]):null]))};
  });
  tabs.時間帯別=daily.map(r=>({日付:r.日付,...Object.fromEntries(Array.from({length:24},(_,i)=>[i+"時",days[r.日付]?.["hour_"+i]]))}));
  tabs.参加完了分布=daily.map(r=>({開始日:r.日付,...Object.fromEntries(["0試合","1試合","2〜3","4〜5","6〜10","11〜20","21〜50","51以上"].map((k,i)=>[k,days[r.日付]?.dist?.[i]]))}));
  tabs.プレイ行動=daily.map(r=>({日付:r.日付,総試合:r.総試合,参加:r.参加完了,平均参加:r.平均参加,プレイ秒:r.プレイ秒,CPU:r.CPU,CPU複:r.CPU複,ランダム:r.ランダム,フレンド:r.フレンド,フレンド複:r.フレンド複}));
  tabs.曜日別=Array.from("日月火水木金土",(曜日,i)=>{
    const rows=daily.filter(x=>new Date(x.日付).getUTCDay()===i);
    return {曜日,日数:rows.length,平均DAU:ratio(sum(rows,"DAU"),rows.length)};
  });
  tabs.商品別= [...sales.periods.slice(0,2),{products:sales.products||{},amount:sales.total?.amount}].flatMap((s,i)=>Object.entries(s.products).map(([k,p])=>{
    const [code,price]=k.split("/");
    return {期間:["対象","比較","累計"][i],商品:code==="pass"?"月パス":code==="bp960"?"バトルパス":code==="st480"?"はじめてパック":p.gems/p.count+"ジェム",価格:+price,
      個数:p.count,購入人数:p.payers,"複数購入率%":pct(p.repeat,p.payers),売上:p.amount,"構成比%":pct(p.amount,s.amount),初回課金者:p.newPay};
  }));
  tabs.商品日別=sales.periods.slice(0,2).flatMap((p,i)=>Object.entries(p.byDay).flatMap(([日付,v])=>Object.entries(v).map(([商品,売上])=>({期間:i?"比較":"対象",日付,商品,売上}))));
  const rows=daily.map(r=>days[r.日付]||{});
  tabs.モード勝率=Object.entries({cpu:"CPU",cpu2:"CPU複",rand:"ランダム",fr:"フレンド",fr4:"フレンド複"}).map(([k,モード])=>{
    const p=rows.map(x=>x.balance?.[k]).filter(Boolean),n=sum(p,"n");
    return {モード,報告数:n,勝利:sum(p,"w"),"勝率%":pct(sum(p,"w"),n),注意:n?n<30?"少数標本":"参加者報告単位":missing};
  });
  tabs.アクティブ内訳=rows.flatMap((v,i)=>Object.keys(v).filter(k=>/^(country_[A-Z]{2}|os_(Android|Mac|Windows|iOS|Linux|不明))$/.test(k)).map(k=>({日付:daily[i].日付,区分:k,端末:v[k]})));
  tabs.日別収支=daily.map(r=>({日付:r.日付,...finance(items,r.日付,r.日付,r.売上,r.DAU)}));
  tabs.課金ファネル=["launch","shop","detail","buy","checkout","paid","grant"].map((k,i)=>({
    段階:["ゲーム起動","ショップ","ジェムタブ","購入操作","決済遷移","付与済決済","付与完了"][i],
    延べ端末日:i<5?sum(rows.map(x=>({n:x.steps?x["users_"+k]||0:null})),"n"):null,期間課金者:i>=5?cur.課金者:null,回数:i<5?sum(rows.map(x=>({n:x.steps?x["events_"+k]||0:null})),"n"):cur.決済件数
  }));
  tabs.ゲーム内経済=daily.map(r=>({日付:r.日付,現金購入ジェム発行:r.購入ジェム,広告報酬回数:days[r.日付]?.f_tvw}));
  const src={yt:"YouTube",tt:"TikTok",x:"X",ig:"Instagram",igs:"Instagramストーリーズ",gs:"Google検索",ln:"LINE",dr:"直接・参照元なし",sn:"その他SNS",o:"その他",sr:"その他検索",nt:"note",dc:"Discord",rd:"Reddit"};
  for(const [title,prefix] of [["初回流入","s_"],["初回国","c_"],["端末","d_"]]){
    tabs[title]=Object.keys(tot).filter(k=>k.startsWith(prefix)&&/^[a-zA-Z]{1,3}$/.test(k.slice(2))).sort().map(k=>({
      区分:prefix==="s_"?src[k.slice(2)]||k.slice(2):k.slice(2),対象記録:rows.reduce((n,v)=>n+(v[k]||0),0)||null,累計:tot[k]
    }));
  }
  const groups={};
  for(const [d,v] of Object.entries(co))if(d>=a&&d<=b){
    for(const [k,g] of Object.entries(v.groups||{}))(groups[k]??={})[d]=g;
  }
  tabs.属性別継続=Object.entries(groups).map(([k,subset])=>{
    const [属性,key]=k.split("/");
    return {属性,区分:属性==="流入"?src[key]||key:key,新規:sum(Object.values(subset),0),
      ...Object.fromEntries(offsets.map(n=>["D"+n+"%",retention(subset,a,b,today,n,days)]))};
  });
  tabs.経費利益=fin;
  const start=[first,sales.start,...items.map(x=>x.day)].filter(Boolean).sort()[0];
  if(start&&start<=today)tabs.累計収支=[{開始:start,終了:today,...finance(items,start,today,sales.start?sales.total.amount:null,null)}];
  tabs.台帳=items.filter(x=>!x.end).map(x=>({日付:x.day,区分:x.kind,頻度:x.monthly?"毎月":"単発",金額:x.yen}));
  tabs.施策履歴=[...history.map(x=>({開始:x.d,終了:x.d,種類:x.c,内容:x.t})),...items.filter(x=>x.end).map(x=>({開始:x.day+" "+x.from,終了:x.end+" "+x.to,種類:x.kind,内容:"非公開メモ"}))];
  tabs.施策比較=tabs.施策履歴.flatMap((x,i)=>{
    const l=x.開始.slice(0,10),h=x.終了.slice(0,10),n=gap(l,h)+1;
    return [[shift(l,-n),shift(l,-1)],[l,h],[shift(h,1),shift(h,n)]].map(([s,e],j)=>{
      const w=dates(s,e).map(d=>days[d]||{}),p=dates(s,e).map(d=>salesDay(d)||{});
      return {施策順:i+1,区間:["前","期間中","後"][j],開始:s,終了:e,平均DAU:ratio(sum(w,"active"),n),試合:sum(w,"games"),売上:sum(p,"amount"),初回課金者:sum(p,"newPay"),ARPDAU:ratio(sum(p,"amount"),sum(w,"active")),"課金率%":pct(sum(p,"payers"),sum(w,"active")),"D7%":retention(co,s,e,today,7,days)};
    });
  });
  tabs.直近推移=dates(shift(today,-29),today).map(d=>{
    const v=day(d);
    return {日付:d,DAU:v.DAU,売上:v.売上,"課金率%":v["課金率%"],"D1%":v["D1%"],"D7%":v["D7%"],"D30%":v["D30%"]};
  });
  tabs.月末予測=[7,30].map(n=>{
    const avg=ratio(sum(dates(shift(today,-n),shift(today,-1)).map(d=>salesDay(d)||{}),"amount"),n);
    return {完了日数:n,平均日商:avg,予測月商:num(avg)&&num(fin[2].課金売上)?Math.round(fin[2].課金売上-(salesDay(today)?.amount||0)+avg*gap(today,month(today,1))):null};
  });
  tabs.異常検知=["DAU","売上","課金率%","D1%"].map(k=>{
    const d=shift(today,k==="D1%"?-2:-1),x=day(d),y=day(shift(d,-7));
    const drop=num(x[k])?pct(y[k]-x[k],y[k]):null;
    return {指標:k,日付:d,"低下%":drop,"閾値%":book.threshold,判定:!num(drop)||!(y.DAU>=100&&x.DAU>=100)||k==="D1%"&&!(x.新規>=100&&y.新規>=100)?"判定不可":drop>=book.threshold?"要確認":"範囲内"};
  });
  tabs.未計測=Object.entries({
    ユーザー:"統合人数・休眠・最大平均同接・登録別・前日同時刻",
    継続:"90日超ローリング・課金別・初日行動別・イベント別",
    プレイ:"期間通算試合数分布・中央値・試合時間・セッション長と回数・完了率・退出・切断・待ち時間・成功率・再戦・チュートリアル・初試合時間",
    決済:"失敗・未付与成功・自動返金・実手数料・初回までの時間と試合・実換算額",
    商品:"商品別閲覧・購入率・販売開始・段階別ユニーク転換と離脱・属性フィルター",
    経済:"コイン・無償ジェム・消費・残高分布・ガチャ・所持率・使用率・パス完走",
    集客:"直近流入・キャンペーン・流入別プレイ率・収益",
    LTV:"D0/1/3/7/14/30/60/90 課金・広告・合計（端末と決済を未連結）",
    施策:"参加・報酬・完走率",バランス:"キャラ・装備・組合せ・レート・課金別・先攻後攻の勝率と使用率、レート差と分布",
    経営:"損益分岐DAU・決済失敗/切断/待ち/通貨異常・集計停止監視"
  }).map(([分野,未計測])=>({分野,未計測}));
  tabs.集計条件=[
    ["対象",a+" 〜 "+b+" / 比較 "+pa+" 〜 "+pb+" JST・円"],["更新",new Date(now+32400000).toISOString().slice(0,19)+" JST。当日途中、過去も遅延あり"],
    ["開始","利用 "+(first||missing)+" / 試合開始 "+(tot.since||missing)+" / 最古の対象付与 "+(sales.start||missing)+"。サービス開始以前・記録以前は復元不可"],
    ["人数","試合開始端末を日内で一意化。旧端末はプレイ秒または完了報告。新規は過去のプレイ記録なし、既存は差、復帰は空白7日以上。WAU/MAUは直近7/30日、定着度はDAU÷MAU。期間端末は91日以内。"],
    ["継続率","初プレイ端末のうちちょうどN日後に開始した端末÷初プレイ端末。対象日終了済みの分子分母を合算。速報のD1/D7/D30は昨日が対象日のコホート。全コホート掲載。ローリングはN日後から90日後までの再プレイ。"],
    ["売上","本番付与済みの円建て設定価格、付与日計上。旧Stripe判別不能分・保留・未記録の自動更新を除く暫定値。初回は取得範囲初、既存は差、初回売上は最初の1件、再購入は残り。累計も取得分のみ。期間の初日が最古の付与より早い場合は記録分のみ表示。"],
    ["単価","課金率は購入アカウント÷開始端末（累計は旧プレイ端末）。ARPUは売上÷期間端末、ARPDAUは日商÷DAU、ARPPUは売上÷購入者。単価は売上÷成功数、平均回数は成功数÷購入者。"],
    ["行動","総試合は完了報告（対人はホスト）。平均参加は参加完了÷DAU。旧端末平均秒は前景プレイ秒÷旧端末。日跨ぎは受信日。分布は開始日の当日中に完了した参加数。ファネルは各段階の独立集計。"],
    ["収支","登録分のみ。総収益＝課金＋広告＋スポンサー−返金、利益＝総収益−登録経費（手数料込み）。利益率は利益÷総収益。月額は応当日か月末に計上。"],
    ["予測・通知","直近完了日平均×本日以降残日数＋昨日までの月商。異常は前週同曜日比、100端末以上。施策比較は同日数、因果は不明。自由記述は除外。"],
    ["欠測","未計測には分母ゼロ・計測範囲外・欠測を含む。集計値は端末の再設定、旧版、送信漏れの影響あり。"]
  ].map(([項目,内容])=>({項目,内容}));
  if(grain!=="日")tabs.集計条件.push({項目:"表示単位",内容:grain+"別。選択範囲内のみ"});
  return tabs;
}
