// git show 5c43cd9:sausage-smash/cos_sausage_montsuki.glb > /tmp/before.glb
// BEFORE_GLB=/tmp/before.glb node tools/ss-skin/rec.mjs sausage_montsuki /tmp/test.mp4 10
// 同じ試合の姿勢を旧GLBにも適用。録画した各コマにつき各三角形を1回集計する。
export async function measure(pg, before, count) {
  await pg.route(/\/cos_v5_before[.]glb/, r => r.fulfill({ path: before }));
  await pg.evaluate(async n => {
    const old = sauLoadK('cos_v5_before');
    if (!old.ready) await new Promise(resolve => old.cbs.push(resolve));
    const previous = { sau: sauBody(old) };
    const current = P[0].rig.sau.M;
    if (!current.montsuki) throw Error('紋付袴の新GLBを読み込めませんでした');
    const step = sauStep;
    let ready = false;
    sauStep = (pl, rig, joints) => {
      step(pl, rig, joints);
      if (pl === P[0]) {
        step({ xp: pl.xp }, previous, joints);
        ready = true;
      }
    };

    // 2辺のグラム行列。変形後と変形前の一般化固有値の大きい方の平方根が
    // 面内で最も伸びた向きの長さ倍率（辺に平行とは限らない）。
    function gram(p, i, j, k) {
      const x=p[j]-p[i], y=p[j+1]-p[i+1], z=p[j+2]-p[i+2];
      const u=p[k]-p[i], v=p[k+1]-p[i+1], w=p[k+2]-p[i+2];
      return [x*x+y*y+z*z, u*u+v*v+w*w, x*u+y*v+z*w];
    }
    function meter(m) {
      const faces = [];
      for (let t=0; t<m.IX.length; t+=3) {
        const a=m.IX[t], i=3*a, j=3*m.IX[t+1], k=3*m.IX[t+2];
        const [x,y,z]=gram(m.P0,i,j,k), det=x*y-z*z;
        if (det <= 0) continue; // 元の面積ゼロ
        const u=m.UV[a*2]*6144, v=m.UV[a*2+1]*4096;
        // 袴の腰板は飾りと一緒に動く。袖山・内側のひだと切り口の裏地も含める。
        const atlasCloth=(u<2560 && v<2560) || (u>=2560 && u<4096 && v<1536);
        const cloth=m.montsuki ? (m.BN[a]>=30 && m.BN[a]<=34) ||
          (m.BN[a]>=39 && m.BN[a]<=44) || (m.BN[a]===38 && atlasCloth) : atlasCloth;
        faces.push({i,j,k,x,y,z,det,cloth});
      }
      const all = new Float64Array(n*faces.length);
      const cloth = new Float64Array(n*faces.filter(f=>f.cloth).length);
      let ai=0, ci=0;
      function report(values, size) {
        if (size!==values.length) throw Error('コマ数が合いません');
        values.sort();
        return { faces:size/n, p95:values[Math.ceil(size*.95)-1], max:values[size-1] };
      }
      return {
        add(p) {
          for (const f of faces) {
            const [a,b,c]=gram(p,f.i,f.j,f.k);
            const t=a*f.y+b*f.x-2*c*f.z;
            const d=Math.max(0,t*t-4*f.det*(a*b-c*c));
            const r=Math.sqrt((t+Math.sqrt(d))/(2*f.det))/SAU.S;
            if (!Number.isFinite(r)) throw Error('伸び率が不正です');
            all[ai++]=r;
            if (f.cloth) cloth[ci++]=r;
          }
        },
        result: () => ({ all: report(all,ai), cloth: report(cloth,ci) })
      };
    }
    const a=meter(old), b=meter(current);
    window.measureFrame = () => {
      if (!ready || P[0].rig.sau.M!==current) throw Error('試合の姿勢が取得できません');
      a.add(previous.sau.pos);
      b.add(P[0].rig.sau.pos);
      ready=false;
    };
    window.stretchReport = () => ({ frames:n, before:a.result(), after:b.result() });
  }, count);
}
