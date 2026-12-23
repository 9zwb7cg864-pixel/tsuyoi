// 本物の大会サーバーとのやり取り。返ってきた形を、画面（tn.js）が使う形にそろえる
{const G=parent.TNT,U=window.TN_U={};window.TN_LIVE=1;
const me=()=>Object.assign(U,G.me());me();
const row=t=>({joined:0,isHost:0,pl:[],round:1,rounds:1,rtMin:0,rtMax:0,...t});
window.TN_API=async(a,b={})=>{me();
 if(a==='tnls'){const [l,m]=await Promise.all([G.call('tnls',b.q?{q:b.q}:{}),G.call('tnmine')]);if(l.err)return{list:[],err:l.err};
  const M=new Map((m.list||[]).map(t=>[t.id,row(t)]));if(m.list)G.setMine(m.list);const list=(l.list||[]).map(t=>({...row(t),...(M.get(t.id)||{})}));
  for(const t of M.values())if(!list.some(x=>x.id===t.id)&&(!b.q||t.n.includes(b.q)))list.push(t);return{list,mode:l.mode};}
 const {id,...x}=b,j=await G.call(a,{...x,...(id?{tn:id}:{}),...(['tnmk','tnjoin'].includes(a)?{bv:G.bv()}:{})});me();
 if(a==='tnget'&&!j.err){for(const p of j.players)p.fig=p.cs||'';for(const m of j.matches)m.fx=m.fixed;while(j.split.length<3)j.split.push(0);j.ranks=j.ranks&&j.ranks.length?j.ranks:null;}
 return j;};}
