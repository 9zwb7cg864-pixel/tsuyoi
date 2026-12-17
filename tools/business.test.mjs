import test from "node:test";
import assert from "node:assert/strict";
import {jst,shift,dates,build,retention,ranges,finance} from "../sausage-smash/stats/report.mjs";
import {grid,markdown,archive} from "../sausage-smash/stats/export.mjs";
const today="2026-12-17",a=shift(today,-29);
const spans=ranges(today,a,today);
function setup(){
  const days={},co={};
  const sales={daily:{},book:{items:[],threshold:30},periods:spans.map(()=>({products:{},byDay:{}}))};
  return {days,co,sales,tot:{},history:[],now:Date.parse(today)};
}
test("JSTの境界と連続する比較範囲",()=>{
  assert.equal(jst(Date.parse("2026-12-16T14:59:59Z")),"2026-12-16");
  assert.equal(jst(Date.parse("2026-12-16T15:00:00Z")),today);
  assert.equal(dates(...spans[1]).length,30);
  assert.equal(shift(spans[1][1],1),a);
});
test("D7は7日後のみ、分母加重・未確定・欠測",()=>{
  const co={"2026-12-01":{0:10,6:5,7:2,8:6},"2026-12-02":{0:90,7:8},"2026-12-10":{0:50,7:2}};
  assert.equal(retention(co,a,today,today,7),10);
  assert.equal(retention(co,"2026-12-10",today,today,7),"未確定");
  assert.equal(retention(co,a,today,today,7,{}),null);
});
test("返金と手数料を一度だけ減算・月末繰越・未登録",()=>{
  const items=[{kind:"返金",day:"2026-02-01",yen:120},{kind:"サーバー",day:"2026-01-31",monthly:true,yen:250},{kind:"決済手数料",day:"2026-02-01",yen:30}];
  const v=finance(items,"2026-02-01","2026-02-28",1000,10);
  assert.equal(v.暫定営業利益,600);assert.equal(v.登録経費,280);assert.equal(v.ユーザー日費用,28);
  assert.equal(finance([],a,today,1000,10).暫定営業利益,null);
});
test("計測なし・全表出力・非公開項目・CSV/XLSX",async()=>{
  const d=setup();
  d.sales.book.items.push({kind:"更新",day:a,end:today,from:"10:00",to:"12:00",note:"private@example.org"});
  d.sales.book.items.push({kind:"AI",day:a,yen:50,note:"192.0.2.1"});
  d.days[today]={active:2};
  const t=build(d,spans),md=markdown(t);
  assert.equal(t.日別KPI.length,30);assert.equal(t.比較日別.length,30);
  assert.equal(t.経営サマリー[0].売上,undefined);
  assert.doesNotMatch(md,/private|192\.0\.2|NaN|undefined/);
  assert.match(md,/未計測/);
  for(const k of Object.keys(t))assert.ok(md.includes("## "+k+"\n"));
  assert.equal(grid([{v:NaN}])[1][0],"未計測");
  for(const f of [true,false])assert.ok((await archive(t,f).arrayBuffer()).byteLength>md.length);
});
test("直近期間の再訪を重複排除",()=>{
  const d=setup();d.tot.since=a;
  for(const day of dates(a,today))d.days[day]={active:2,gap_1:1,apps:1};
  const t=build(d,spans);
  assert.equal(t.経営サマリー[0].WAU,8);assert.equal(t.経営サマリー[0].MAU,31);
  assert.equal(t.期間集計[0].アクティブ,31);
});
