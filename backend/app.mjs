// SENTINEL v2 后端：设备集群 + 事件 + 分析摘要
const SCHEMA = `
CREATE TABLE IF NOT EXISTS devices (
  iccid TEXT PRIMARY KEY, name TEXT, status TEXT DEFAULT 'online',
  bat_vol REAL, charge_vol REAL, freq INTEGER, acc_range INTEGER,
  before_time INTEGER, after_time INTEGER, interval_time INTEGER,
  region TEXT, events_24h INTEGER DEFAULT 0, health INTEGER DEFAULT 95,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, iccid TEXT, ts INTEGER,
  peak REAL, axis TEXT, severity TEXT DEFAULT 'normal',
  etype TEXT DEFAULT 'impact', confidence REAL DEFAULT 0.9, data TEXT
);
`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      if (pathname === '/api/devices' && request.method === 'GET') {
        await env.RIVET_STORAGE.sql.exec(SCHEMA);
        const r = await env.RIVET_STORAGE.sql.exec('SELECT * FROM devices ORDER BY iccid');
        return json({ ok: true, devices: r.rows });
      }
      if (pathname === '/api/events' && request.method === 'GET') {
        await env.RIVET_STORAGE.sql.exec(SCHEMA);
        const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100);
        const iccid = url.searchParams.get('iccid');
        const rows = iccid
          ? await env.RIVET_STORAGE.sql.exec('SELECT * FROM events WHERE iccid=? ORDER BY ts DESC LIMIT ?', [iccid, limit])
          : await env.RIVET_STORAGE.sql.exec('SELECT * FROM events ORDER BY ts DESC LIMIT ?', [limit]);
        return json({ ok: true, events: rows.rows });
      }
      if (pathname === '/api/seed' && request.method === 'POST') {
        await env.RIVET_STORAGE.sql.exec(SCHEMA);
        const exists = await env.RIVET_STORAGE.sql.exec('SELECT COUNT(*) AS n FROM devices');
        if (exists.rows[0].n > 0) return json({ ok: true, seeded: false });
        const now = Math.floor(Date.now() / 1000);
        const devs = [
          ['898607B91025D0426758','Gamma-01','online',4.00,0.00,'华东 · 上海仓储 A 区',14,92],
          ['898607B91025D0426759','Gamma-02','online',3.96,0.00,'华东 · 上海仓储 A 区',9,95],
          ['898607B91025D0426760','Gamma-03','online',4.02,0.12,'华东 · 苏州中转仓',6,97],
          ['898607B91025D0426761','Gamma-04','alert',3.71,0.00,'华南 · 深圳前湾港',31,68],
          ['898607B91025D0426762','Gamma-05','online',3.99,4.20,'华南 · 广州保税区',4,98],
          ['898607B91025D0426763','Gamma-06','offline',3.42,0.00,'华北 · 天津空港',0,88],
          ['898607B91025D0426764','Gamma-07','online',4.01,0.00,'华北 · 北京顺义仓',11,90],
          ['898607B91025D0426765','Gamma-08','online',3.94,0.00,'西南 · 成都双流仓',7,94],
          ['898607B91025D0426766','Gamma-09','online',4.03,0.35,'西南 · 重庆果园港',5,96],
          ['898607B91025D0426767','Gamma-10','online',3.97,0.00,'华中 · 武汉阳逻港',12,91],
        ];
        for (const [iccid,name,status,bat,chg,region,ev,hp] of devs) {
          await env.RIVET_STORAGE.sql.exec(
            `INSERT INTO devices (iccid,name,status,bat_vol,charge_vol,freq,acc_range,before_time,after_time,interval_time,region,events_24h,health,updated_at)
             VALUES (?,?,?,?,?,20,2,3,7,3600,?,?,?,?)`,
            [iccid,name,status,bat,chg,region,ev,hp,now]);
        }
        const types=['impact','tilt','drop','vibration'];
        const sevmap={impact:'normal',tilt:'normal',drop:'alert',vibration:'normal'};
        for (const [iccid] of devs.filter(d=>d[2]!=='offline')) {
          const n = 3 + Math.floor(Math.random()*4);
          for (let i=0;i<n;i++){
            const t = types[Math.floor(Math.random()*types.length)];
            const peak = (t==='drop'?600+Math.random()*500:80+Math.random()*450).toFixed(1);
            await env.RIVET_STORAGE.sql.exec(
              'INSERT INTO events (iccid,ts,peak,axis,severity,etype,confidence) VALUES (?,?,?,?,?,?,?)',
              [iccid, now - Math.floor(Math.random()*86400), peak, ['X','Y','Z'][Math.floor(Math.random()*3)],
               sevmap[t], t, (0.75+Math.random()*0.24).toFixed(2)]);
          }
        }
        return json({ ok: true, seeded: true });
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      return json({ ok: false, error: String(e && e.message || e) }, 500);
    }
  }
};
