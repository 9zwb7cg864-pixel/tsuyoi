/* 遊び方。試合と同じ定数を読むため、ページを開いたときに各表を組み立てる。 */
window.ssGuide=(()=>{
 const data={};
 const titles=['試合のきほん','操作','打ち方','タイミング','スタミナとダッシュ','ゾーンとカウンター',
  'キャラ','ソース','技','ギア','モード','レートとシーズン','育てる・集める','つながる'];
 const clips=[
  ['serve','ロングサーブからのラリー'],
  ['move','右へ動いてジャンプ'],
  ['jump','空中でスマッシュ'],
  ['timing','輪を合わせてクリア'],
  ['dash','左右にダッシュして返す'],
  ['return','カウンターを重ねてゾーンへ']
 ];
 const sauces={
  hayai:'強打を受ける時を除き、相手の球を早く取るほど返球が速くなる。',
  kime:'ヘアピンやストップの直後に強打すると、その一打が速くなる。',
  kankyu:'緩い球の次は強打が速くなる。強打の次はネット前の球が低く、ドロップやカットは短くなる。',
  line:'左右と奥のライン際を狙える。タイミングがずれるとアウトにもなりやすい。',
  renda:'スマッシュを続けるほど加速。違う球を打つと元に戻る。',
  kabe:'強打を続けて受けると崩れにくくなり、届く範囲も広がる。',
  rejump:'ジャンプスマッシュの後、早く動けて次のジャンプも早く出せる。'
 };
 // 現行の装備候補とは別の技。通常操作で発動するかのようには案内しない。
 const skills={
  curve:'フリックの途中で弧を描くと、その曲げ方に応じて球が曲がる。',
  slice:'左右を狙って打つと、球が内側から外へ逃げる。',
  cutsm:'高い打点で横にはじく。速く出て、ネットを越えると急に失速する。',
  dclear:'押さえてから上へ。クリアの弾道が低くなり、速く奥へ伸びる。',
  hairpin:'ネット前で下にはじく。白帯すれすれを越えてすぐに落ちる。',
  dive:'遠い強打に飛び込んで返した後、すぐに立ち上がれる。',
  wrist:'上にはじく。低めの打点や少し崩れた姿勢でもスマッシュを打ちやすい。',
  leap:'ジャンプ中に打つと、体勢の崩れが小さく強打を保ちやすい。'
 };
 const percent=k=>Math.round(100*k);
 function chapter(index,t){
  const f=TEC.flow,j=TEC.jr,m=MATCH_RULES,c=window.CHC,r=REWARDS;
  const {gear,pass,ad,gacha,heatLabels}=data;
  const heat=(n,name)=>t(name).toUpperCase()===heatLabels[n]?heatLabels[n]:t(name)+' / '+heatLabels[n];
  switch(index){
   case 0:return {rows:[
    [t('{0}点マッチ',m.target),'相手コートに落とすと1点。得点した側が次のサーブ。'],
    ['同点のとき',t('{0}対{0}からは{1}点差で勝ち。{2}点に先に届けば1点差でも勝ち。',m.target-1,m.lead,m.cap)],
    ['サーブ','上でロング、横か下でショート。偶数点は右、奇数点は左から対角へ。'],
    ['フォルト','サーブが手前の線に届かない、逆の区画に入る、ダブルスの奥のサーブ線を越えると失点。'],
    ['アウト・ネット','ライン上はイン。外に落ちるか、ネットを越えず自陣に落ちると失点。'],
    ['シングルス','1対1。サイドは内側の線まで。'],
    ['ダブルス','2対2。外側の線まで使える。サーブは対角の人だけが返せる。水色の輪は味方の担当。'],
    ['連続得点','ダブルスでサーブ側が得点すると、同じ人が左右を替えてサーブ。'],
    ['ラリー',t('{0}打を過ぎると両方の球がだんだん速くなる。加速は最大{1}%。',f.n0,percent(f.r))],
    ['オンライン',t('自分のサーブで{0}秒待つと、自動でショートサーブ。',m.serveSeconds)]
   ]};
   case 1:return {columns:['操作','スマホ','PC'],rows:[
    ['移動','左半分をなぞる','WASD / 矢印キー'],
    ['ダッシュ','左で素早くはじく','右クリック。移動キー＋Shiftでも可'],
    ['ジャンプ','左をダブルタップ','Space'],
    ['打つ','右半分をはじく','左ボタンでドラッグ'],
    ['押さえる',t('右を{0}秒以上押してからはじく',TIMING.hold/1000),'同じ時間、左ボタンを押してから動かす'],
    ['単押し','右をタップ','左クリック']
   ],note:'ネット前の単押しはストップ。強打にはブロック。移動キーを押しながら右クリックすると、その方向にダッシュ。'};
   case 2:return {rows:[
    ['クリア','高めの打点で、押さえてから上へ。奥に返して立て直す。'],
    ['ドライブ','中くらいの高さで上にはじく。強打を受ける時も上で速く返せる。'],
    ['スマッシュ','高い打点で上へ強くはじく。地上で短く払うと弱めのスマッシュ。'],
    ['ジャンプスマッシュ','先に跳び、空中で高い球を上にはじく。強力な分、着地後に隙ができる。'],
    ['ドロップ','高い球を下にはじくと速く落ちる。押さえてから下なら遅く、ネット寄りに。'],
    ['カット','高い球を真横にはじいて、左右の手前に切り落とす。'],
    ['ヘアピン','ネット前で下か横へ。押さえてから下に払うと回転がかかる。'],
    ['ロブ','ネット前や低い打点で、押さえてから上へ。高く奥に逃がす。'],
    ['ネット前の攻め','上にはじくとプッシュ。相手が浮かせた球は高い所で叩ける。'],
    ['強打を受ける','下か横でブロック。押さえてから下ならクロスに返す。'],
    ['ストレートとクロス','打点と同じ側を狙えばストレート、反対ならクロス。上向きは指と同じ左右、下向きは左右が逆。'],
    ['低く奥へ','やや高めの打点でドライブを長く払う。タイミングが合うほど低く深く飛ぶ。'],
    ['フェイント','専用の操作はない。相手が動き出したら、逆を狙うと相手の一歩目が遅れる。']
   ]};
   case 3:return {rows:[
    ['100点','外の輪が落下点の輪と重なる瞬間にはじく。灰色の間は球に近づこう。'],
    ['PERFECT',t('{0}点以上。高得点ほど球に勢いがつき、狙ったコースに近づく。',TIMING.perfect)],
    ['GOOD',t('{0}点以上、{1}点未満。早すぎ・遅すぎに比べてコースが安定する。',TIMING.good,TIMING.perfect)],
    ['EARLY / LATE','早いとクロス寄りで深め、遅いとストレート寄りで浅め。ずれるほどネットやアウトの危険が増す。'],
    ['崩れやすい時','遠い球や体の後ろの球を取る時、逆方向に走りながら打つ時は要注意。'],
    ['崩れた時','球が弱まり、動き出しも遅れる。スマッシュが弱い球やクリアに変わることも。'],
    ['装備の影響','判定の文字は振った瞬間に決まる。装備や焦げで点数が補正され、表示とずれることがある。']
   ]};
   case 4:return {rows:[
    ['スタミナ','試合中は名前の下のバーを見よう。ダッシュ、ジャンプ、飛び込み、打球で減る。'],
    ['消費','長いダッシュや強打は消費が大きい。ジャンプスマッシュは跳ぶ分も使う。'],
    ['息切れ',t('残り{0}%未満で加速と走る速さが落ちる。空でも動ける。',percent(STC.lowAt))],
    ['回復',t('動いていても少しずつ、止まるとより速く回復。次のサーブで最大{0}%分戻る。',percent(STC.rest))],
    ['ダッシュ','球の方向にはじくと、打てる位置までの距離に合わせて進む。'],
    ['一歩目','相手が打った直後に出ると最速。先読みも速いが、逆を突かれると切り返しが遅れる。']
   ]};
   case 5:return {labels:['zone','counter'],rows:[
    ['ゾーン・黄',t('サーブを除き、PERFECTを{0}回続けると黄色く光る。その一打から球速が{1}%上がる。',f.zn,percent(f.z-1))],
    ['カウンター・赤',t('スマッシュやプッシュなどをドライブで{0}点以上。ドライブ同士なら{1}点以上。',j.sc,j.scD)],
    ['ゾーンの継続','次もPERFECTで返そう。得点をまたいでも続き、PERFECT以外の返球で切れる。'],
    ['ラケット破損',t('ゾーン中のジャンプスマッシュをPERFECT以外で返すと傷がつく。{0}回で予備に替わり、予備も壊れると負け。',window.RKBMAX||m.damage)],
    ['カウンターの効果',t('ネットを越えて入る弾道があると赤く光り、鋭く返す。連続で返すと最大{0}段階まで相手が崩れやすくなる。',j.max)],
    ['持ち物','避雷針ならカウンターでゾーンへ。砂時計ならゾーンが切れた後、次のPERFECTで復帰。']
   ]};
   case 6:return {columns:['キャラ','持ち味と使い方'],icons:['ch_sausage','ch_chorizo','ch_frank','ch_wiener','ch_bologna'],rows:[
    ['ソーセージ','固有の補正がない基本のキャラ。打ち分けや装備の違いを確かめやすい。'],
    ['チョリソー','返球させるたびに相手のスタミナを削る。ゾーンに入る前のPERFECTが残るが、自分の回復は遅い。'],
    ['フランクフルト','名前の下に焼き加減を表示。強打で焼き、軽い球で冷ます。ラリーごとにリセット。'],
    ['ウインナー',t('前で軽い球を打つと肉汁が最大{0}滴たまる。次の攻めの球が曲がる。奥で打つとこぼれる。',c.wMag.length-1)],
    ['ボロニア',t('ジャンプ操作で足元に輪切りを最大{0}枚置く。置くほど足は速く、球は遅くなる。',c.bMax)],
    ['輪切り','相手の球を跳ね上げた直後はスマッシュが強力。オンラインのダブルスでは跳ね上がらない。'],
    ['焼ける球',t('スマッシュ、ドライブ、プッシュ、クリア、ロングサーブ、高いロブで＋{0}。',c.fUp)],
    ['冷める球',t('ドロップ、カット、ヘアピン、ストップ、ブロックで−{0}。',c.fDn)],
    [heat(0,'レア'),t('{0}未満。球速は通常どおり。',c.fLv[0])],
    [heat(1,'ミディアム'),t('{0}から球速＋{1}%。',c.fLv[0],percent(c.fSpd[1]-1))],
    [heat(2,'ウェルダン'),t('{0}から{1}まで球速＋{2}%。焦げる前に軽い球を挟もう。',c.fLv[1],c.fLv[2],percent(c.fSpd[2]-1))],
    [heat(3,'焦げ'),t('{0}を超えると球速が通常より{1}%落ち、タイミングのずれも大きくなる。{2}以下に冷ますと解除。',c.fLv[2],percent(1-c.fBurnSpd),c.fCool)]
   ]};
   case 7:return {columns:['ソース','効き目'],intro:'ビルドで1つ選ぶ。デビルソースとマヨネーズの段階はラリーごとにリセット。',
    icons:TECHS.map(x=>'sx_'+x.id),rows:TECHS.map(x=>[x.n,sauces[x.id]||x.d]).concat([
     ['重ねがけ',t('最大{0}段階。デビルソースは1段階ごとに次のスマッシュの速さが{1}%上がる。',SXC.max,percent(SXC.renda))]
    ])};
   case 8:return {columns:['技','出し方と効き目'],intro:'この8つの技は現在装備できません。下の表は技が付いている場合の動きです。',
    rows:TECHS_OFF.map(x=>[x.n,skills[x.id]||x.d])};
   case 9:return {columns:['ビルド','役割と選び方'],rows:[
    ['ラケット','パワー、振りやすさ、コントロールで球速や精度が変わる。予備も選んでおこう。'],
    ['シューズ','一歩目、走る速さ、ジャンプの滞空、回復などを強化。苦手な動きに合わせて選ぶ。'],
    ['ガット','硬いと球が速く、タイミングはシビア。柔らかいと球が遅く、タイミングは合わせやすい。'],
    ['ヘッド・スキン','被り物や衣装で見た目を変える。能力は変わらない。'],
    ['レア度','Nはノーマル、Rはレア、SRはスーパーレア。色と特性を比べよう。'],
    ['特性','スマッシュの加速、ネット前の低さ、レシーブの安定など、特定の場面で効く。'],
    ['ステータス',t('パワー・スピード・テクニック・スタミナ・ディフェンスに計{0}点を配分。各{1}点まで。',gear.total,gear.max)],
    ['持ち物','最初から1つ選べる。例として充電池はPERFECTのたびにスタミナを回復。']
   ]};
   case 10:return {columns:['モード','始め方と遊び方'],rows:[
    ['CPUマッチ',LVN.map(name=>t(name)).join(' → ')],
    ['CPUダブルス','味方と相手2人の強さを別々に選べる。'],
    ['ランダムマッチ','近いレートの相手と1対1。待つほど対戦相手の範囲が広がる。'],
    ['フレンドマッチ','4けたの部屋番号やリンクを共有。シングルスかダブルスを選ぶ。'],
    ['ダブルス','フレンド戦の空席にはCPUが入る。ランダムは1人かペアで参加し、4人で対戦。'],
    ['練習','チュートリアルで基本操作を確認。球出しを選んで同じショットを繰り返せる。'],
    ['観戦','試合中のフレンドの「観戦」を押す。観られるのは同時に4人まで。'],
    ['リプレイ','ホームの「履歴」から再生。端末に新しい50試合まで残る。']
   ]};
   case 11:return {columns:['レートとシーズン','決まり'],rows:[
    ['レート','ランダム戦は1000から。勝てば増え、負ければ減る。同じ強さなら通常は16ずつ動く。'],
    ['相手の強さ','格上に勝つほど大きく増え、格下に負けるほど大きく減る。ダブルスはチームの平均で比較。'],
    ['ランキング','シングルスとダブルスは別々に集計。パーティで組んだペアにも順位がつく。ペア順位は報酬なし。'],
    ['シーズン','日本時間で2か月ごと。参加した種目は終了時のレートに応じてジェムを獲得。1000との差は半分に。'],
    ['ランク',t('レートとは別にLPで決まる。ランダムは勝ち＋{0}、負け{1}。CPUは＋{2}、{3}。フレンド戦は変化なし。',...r.rand,...r.cpu)],
    ['一時的な中断','シングルスはサーブから再開。ラリー中に通信が切れた側を特定できると、その側が1点失う。'],
    ['途中退出','ランダムのシングルスで途中退出と判定されると負け。再接続時にLPが引かれることもある。'],
    ['切断元が不明','点数で判定し、同点はサーブ側の勝ち。この判定での負けは1日2回までレートとLPを保護。点数も不明なら無効。'],
    ['切断・ダブルス','部屋を作った人の途中退出が確認されると、その人だけが負け。味方のレートはそのまま。判定できず無効になる場合もある。'],
    ['再戦','ランダムダブルスで人が抜け、CPUが入った再戦はレートもLPも変わらない。'],
    ...Array.from({length:Math.ceil(LG.length/4)},(_,i)=>[i?'LP':'ランクの目安',LG.slice(i*4,i*4+4).map(([name,n])=>t(name)+' '+n).join('  /  ')])
   ]};
   case 12:return {columns:['育てる・集める','入手方法と使い道'],rows:[
    ['経験値',t('試合で{0}、自分の得点ごとに＋{1}、勝つとさらに＋{2}。',r.xp,r.perPoint,r.winXp)],
    ['レベル',t('必要な経験値をためるとレベルアップ。今はLv{0}。次まであと{1}。',PRF.lv,xpNeed(PRF.lv)-PRF.xp)],
    ['コイン',t('試合で勝つと{0}、負けても{1}。ミッションでも集めてガチャに使える。',r.coin+r.winCoin,r.coin)],
    ['ジェム','報酬や購入で手に入る。ショップのキャラやギア、ガチャに使える。'],
    ['ミッション','毎日の3つを達成して報酬を受け取ろう。全部受け取ると追加で2ジェム。週の課題はバトルパスへ。'],
    ['バトルパス',t('試合とミッションで{0}ポイントごとに1段、全{1}段。無料の列と、今シーズンだけの有料の列がある。',pass.points,pass.tiers)],
    ['ガチャ',t('1回は{0}コイン、40ジェム、またはチケット1枚。種類を選んで引く。重複するとコインが戻る。',gacha.coins)],
    ['1回の確率',gacha.odds.map(([name,n])=>name+' '+n+'%').join('  /  ')],
    ['10連','コインでもジェムでも、レア以上が必ず1つは出る。'],
    ['ショップ','今日のおすすめ、キャラ、ギア、ジェムをチェック。キャラ券は対象のキャラと交換できる。'],
    ['月パス','毎日のログインで追加の10ジェム。Web版で申し込む月ごとの自動更新。'],
    ['広告のコイン',t('テレビが出たら動画を最後まで見ると{0}コイン。日本時間で1日{1}回まで。',ad.coins,ad.limit)]
   ]};
   case 13:return {columns:['つながる','できること'],rows:[
    ['フレンド','8けたのフレンド番号で申請。相手が承認すると一覧に追加。'],
    ['さそう','オンラインのフレンドを対戦にさそう。試合中のフレンドは観戦できる。'],
    ['クラン','仲間を探して参加・申請するか、自分で作る。招待が必要なクランもある。'],
    ['チャット','クランの仲間と話したり、対戦やパーティの募集に参加したりできる。'],
    ['クラン戦','週末のランダム戦の勝ち数を合計して競う。1人10勝まで。同点なら勝った人数が多い方が勝ち。'],
    ['メール','運営からのお知らせが届く。プレゼント付きならメールの中で受け取ろう。']
   ]};
  }
 }

 const el=(tag,cls,text)=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  return e;
 };
 const button=(cls,text,fn)=>{
  const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
 };
 let session=null,english;
 async function dictionary(){
  if(window.ssLang==='ja')return {};
  const local=await window.ssLangReady;
  if(local)return local;
  // 未翻訳の言語では、遊び方の本文だけ英語で表示する。
  if(!english)english=window.ssLangFile('en').then(j=>({...j.d,...j.how})).catch(()=>({}));
  return english;
 }
 function close(){
  if(!session)return;
  session.cleanup();
  session.root.replaceChildren();
  session=null;
 }
 async function open(root,back){
  close();
  const run=session={root,cleanup:()=>{}};
  const dict=await dictionary();
  if(session!==run)return;
  const t=(key,...args)=>(dict[key]||key).replace(/\{(\d+)\}/g,(_,i)=>args[i]);
  root.dataset.nt='1';
  const header=el('div','guideTop'),tabs=el('div','guideTabs'),main=el('div','guideMain');
  const count=el('span','guideCount'),title=el('h1','uo3',t('遊び方'));
  const home=button('guideBack uo2',t('◀ もどる').replace('◀','◀︎'),back);
  let active=0,video=null;
  const prev=button('guideStep','◀︎',()=>select(active-1)),next=button('guideStep','▶︎',()=>select(active+1));
  prev.setAttribute('aria-label',t('前の項目'));next.setAttribute('aria-label',t('次の項目'));
  header.append(home,title,prev,count,next);
  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',title.textContent);
  main.id='guidePanel';main.setAttribute('role','tabpanel');
  const choices=titles.map((name,i)=>{
   const b=button('guideTab',null,()=>select(i));
   b.id='guideTab'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls',main.id);
   b.append(el('span','',i+1),t(name));tabs.append(b);return b;
  });
  root.replaceChildren(header,tabs,main);
  function showClip([file,label]){
   const box=el('div','guideFilm'),v=video=el('video');
   v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute('muted','');
   v.setAttribute('aria-label',t(label));
   const toggle=button('guidePlay',null,()=>{
    if(v.error)v.load();
    if(v.paused)play();else v.pause();
   });
   function state(){toggle.textContent=t(v.error?'再読み込み':v.paused?'再生':'一時停止');}
   function play(){v.play().catch(state);}
   v.onplay=v.onpause=v.onerror=state;v.onclick=toggle.onclick;
   const caption=el('div','guideCaption');
   caption.append(el('span','',t(label)),toggle);box.append(v,caption);main.append(box);
   v.src='howto/'+file+'.mp4';state();
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
  }
  function reveal(){
   const b=choices[active];
   tabs.scrollLeft=b.offsetLeft+(b.offsetWidth-tabs.clientWidth)/2;
  }
  function select(i){
   if(i<0||i>=titles.length)return;
   active=i;prev.disabled=!i;next.disabled=i===titles.length-1;
   count.textContent=(i+1)+' / '+titles.length;
   choices.forEach((b,n)=>{b.setAttribute('aria-selected',n===i);b.tabIndex=n===i?0:-1;});
   reveal();
   if(video)video.pause();
   video=null;main.replaceChildren();
   main.setAttribute('aria-labelledby',choices[i].id);
   if(clips[i])showClip(clips[i]);
   const page=chapter(i,t),scroll=el('div','guideScroll'),table=el('table');
   if(page.columns?.length===3)scroll.classList.add('guideControls');
   scroll.tabIndex=0;scroll.setAttribute('aria-label',t(titles[i]));
   if(page.intro)scroll.append(el('div','guideNote',t(page.intro)));
   if(page.columns){
    const tr=table.createTHead().insertRow();
    for(const name of page.columns){const th=el('th','',t(name));th.scope='col';tr.append(th);}
   }
   const body=table.createTBody();
   page.rows.forEach(([name,...cells],n)=>{
    const tr=body.insertRow(),th=el('th');th.scope='row';
    const label=el('div','guideLabel');
    if(page.labels?.[n])label.classList.add(page.labels[n]);
    if(page.icons?.[n]){
     const icon=el('img');icon.alt='';icon.src='ui/'+page.icons[n]+'.webp';label.append(icon);
    }
    label.append(t(name));th.append(label);tr.append(th);
    for(const cell of cells)tr.insertCell().textContent=t(cell);
   });
   scroll.append(table);
   if(page.note)scroll.append(el('div','guideNote',t(page.note)));
   main.append(scroll,el('div','guideProgress'));
   scroll.onscroll=progress;
   progress();
  }
  function progress(){
   const scroll=main.querySelector('.guideScroll'),bar=main.querySelector('.guideProgress');
   const {clientHeight:h,scrollHeight:all,scrollTop:y}=scroll;
   if(!all||h>=all){bar.hidden=true;return;}
   bar.hidden=false;
   bar.style.height=100*h/all+'%';
   bar.style.top=100*Math.max(0,Math.min(y,all-h))/all+'%';
  }
  function key(e){
   if(e.key==='Escape'){back();return;}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();select(active+(e.key==='ArrowLeft'?-1:1));choices[active].focus({preventScroll:true});
   }
  }
  tabs.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();tabs.scrollLeft+=e.deltaY;}};
  const resize=new ResizeObserver(()=>{reveal();progress();});resize.observe(tabs);resize.observe(main);
  // 縦持ちはゲーム全体が90度回転している。ゲーム用に変換済みの座標で指の移動量を読む。
  let drag=null;
  function startDrag(e){
   drag=null;
   if(!document.documentElement.classList.contains('rot')||e.touches.length!==1)return;
   const box=e.target.closest('.guideScroll,.guideTabs');
   if(!box)return;
   const key=box===tabs?'scrollLeft':'scrollTop',axis=box===tabs?'clientX':'clientY';
   drag={box,key,axis,from:e.touches[0][axis],offset:box[key],scale:box.getBoundingClientRect().height/box.offsetWidth};
  }
  function moveDrag(e){
   if(!drag||e.touches.length!==1)return;
   const {box,key,axis,from,offset,scale}=drag;
   const delta=from-e.touches[0][axis];
   if(Math.abs(delta)>4||box[key]!==offset){if(e.cancelable)e.preventDefault();box[key]=offset+delta/scale;}
  }
  root.addEventListener('touchstart',startDrag,{passive:true});
  root.addEventListener('touchmove',moveDrag,{passive:false});
  window.addEventListener('keydown',key);
  run.cleanup=()=>{if(video)video.pause();resize.disconnect();root.removeEventListener('touchstart',startDrag);root.removeEventListener('touchmove',moveDrag);window.removeEventListener('keydown',key);};
  select(0);
 }
 return {data,open,close};
})();
