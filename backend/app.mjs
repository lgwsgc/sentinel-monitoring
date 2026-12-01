// SENTINEL release worker. Storage initialization is exclusive to POST /api/seed.
const DAY = 86400;
const DEVICE_SCHEMA = `CREATE TABLE IF NOT EXISTS devices (
  iccid TEXT PRIMARY KEY, name TEXT, status TEXT DEFAULT 'online',
  bat_vol REAL, charge_vol REAL, freq INTEGER, acc_range INTEGER,
  before_time INTEGER, after_time INTEGER, interval_time INTEGER,
  region TEXT, events_24h INTEGER DEFAULT 0, health INTEGER DEFAULT 95,
  updated_at INTEGER, config_json TEXT
)`;
const EVENT_SCHEMA = `CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, iccid TEXT, ts INTEGER,
  peak REAL, axis TEXT, severity TEXT DEFAULT 'normal',
  etype TEXT DEFAULT 'impact', confidence REAL DEFAULT 0.9, data TEXT, seed_key TEXT
)`;
const EVENT_TYPES = ['impact', 'tilt', 'drop', 'vibration'];
const SAMPLE_NODES = [
  ['online', 4.00, 0, '华东 · 上海仓储 A 区', 92],
  ['online', 3.96, 0, '华东 · 上海仓储 A 区', 95],
  ['online', 4.02, 0.12, '华东 · 苏州中转仓', 97],
  ['alert', 3.71, 0, '华南 · 深圳前湾港', 68],
  ['online', 3.99, 4.20, '华南 · 广州保税区', 98],
  ['offline', 3.42, 0, '华北 · 天津空港', 88],
  ['online', 4.01, 0, '华北 · 北京顺义仓', 90],
  ['online', 3.94, 0, '西南 · 成都双流仓', 94],
  ['online', 4.03, 0.35, '西南 · 重庆果园港', 96],
  ['online', 3.97, 0, '华中 · 武汉阳逻港', 91],
];
const iccidAt = index => '898607B91025D042' + (6758 + index);
const nowSeconds = () => Math.floor(Date.now() / 1000);
const round = (value, digits) => Number(value.toFixed(digits));

function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}

async function ensureColumns(sql, table, additions) {
  const columns = await sql.exec(`PRAGMA table_info(${table})`);
  for (const [column, declaration] of additions) {
    if (columns.rows.some(row => row.name === column)) continue;
    try {
      await sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${declaration}`);
    } catch (error) {
      // Simultaneous seed requests may both observe a missing column.
      if (!/duplicate column/i.test(String(error.message))) throw error;
    }
  }
}

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function seedEvents(anchor) {
  const random = randomSequence(81286);
  const active = [3, 0, 6, 1, 4, 2, 7, 8, 9];
  const rows = [];
  for (let day = 0; day < 7; day++) {
    for (let slot = 0; slot < 12; slot++) {
      const index = day > 1 && slot === 9 ? 5 : active[(slot + day) % active.length];
      const type = EVENT_TYPES[(slot + day * 3) % EVENT_TYPES.length];
      const ts = anchor - day * DAY - slot * 6800 - 240 - Math.floor(random() * 180);
      const peak = round(500 + random() * 1300, 1);
      rows.push([iccidAt(index), ts, peak, ['Z', 'Y', 'X'][(slot + day) % 3],
        index === 3 || type === 'drop' ? 'alert' : 'normal', type,
        round(0.86 + 0.135 * random(), 3), `week-v3-${day}-${slot}`]);
    }
  }
  return rows;
}

async function insertMissing(sql, table, columns, rows) {
  const placeholders = '(' + columns.map(() => '?').join(',') + ')';
  const batchSize = Math.floor(96 / columns.length);
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    const query = `INSERT OR IGNORE INTO ${table} (${columns.join(',')}) VALUES ${batch.map(() => placeholders).join(',')}`;
    await sql.exec(query, batch.flat());
  }
}

async function seed(sql) {
  await sql.exec(DEVICE_SCHEMA);
  await sql.exec(EVENT_SCHEMA);
  await ensureColumns(sql, 'devices', [['health', 'INTEGER DEFAULT 95'], ['region', 'TEXT'],
    ['events_24h', 'INTEGER DEFAULT 0'], ['config_json', 'TEXT']]);
  await ensureColumns(sql, 'events', [['etype', "TEXT DEFAULT 'impact'"],
    ['severity', "TEXT DEFAULT 'normal'"], ['confidence', 'REAL DEFAULT 0.9'], ['data', 'TEXT'], ['seed_key', 'TEXT']]);
  await sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS sentinel_events_seed ON events(seed_key)');
  await sql.exec('CREATE INDEX IF NOT EXISTS sentinel_events_ts ON events(ts DESC)');
  await sql.exec('CREATE INDEX IF NOT EXISTS sentinel_device_events ON events(iccid, ts DESC)');
  await sql.exec('CREATE TABLE IF NOT EXISTS sentinel_seed (version TEXT PRIMARY KEY, anchor INTEGER NOT NULL)');
  await sql.exec('INSERT OR IGNORE INTO sentinel_seed (version,anchor) VALUES (?,?)', ['week-v3', nowSeconds()]);
  const { rows: [version] } = await sql.exec('SELECT anchor FROM sentinel_seed WHERE version=?', ['week-v3']);
  const { rows: existing } = await sql.exec('SELECT seed_key FROM events WHERE seed_key LIKE ?', ['week-v3-%']);
  const existingKeys = new Set(existing.map(row => row.seed_key));
  const { rows: knownDevices } = await sql.exec('SELECT iccid FROM devices');
  const knownIccids = new Set(knownDevices.map(row => row.iccid));
  const nodes = SAMPLE_NODES.map(([status, bat, charge, region, health], i) => [
    iccidAt(i), 'Gamma-' + String(i + 1).padStart(2, '0'), status, bat, charge, 20, 2,
    3, 7, 3600, region, health, version.anchor - (status === 'offline' ? DAY * 2 : i * 9)
  ]).filter(row => !knownIccids.has(row[0]));
  await insertMissing(sql, 'devices', ['iccid', 'name', 'status', 'bat_vol', 'charge_vol',
    'freq', 'acc_range', 'before_time', 'after_time', 'interval_time', 'region', 'health', 'updated_at'], nodes);
  const rows = seedEvents(version.anchor).filter(row => !existingKeys.has(row.at(-1)));
  await insertMissing(sql, 'events', ['iccid', 'ts', 'peak', 'axis', 'severity', 'etype', 'confidence', 'seed_key'], rows);
  return { ok: true, seeded: Boolean(nodes.length || rows.length) };
}

function parseJson(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}

function publicDevice(row) {
  const { config_json, recent_events, ...device } = row;
  const stored = parseJson(config_json) || {};
  const config = {
    frequency: device.freq ?? 20, accRange: device.acc_range ?? 2, beforeTime: device.before_time ?? 3,
    afterTime: device.after_time ?? 7, intervalTime: device.interval_time ?? 3600, gain: [1,1,1,1,1,1],
    offset: [0,0,0,0,0,-984.261], threshold: [10,10,10,300,300,300], isTrigger: [1,1,0,1,1,1], isOn: [1,1,1,1,1,1]
  };
  for (const key of Object.keys(config)) {
    const value = stored[key];
    if (Array.isArray(config[key])) {
      if (Array.isArray(value) && value.length === 6 && value.every(v => typeof v === 'boolean' || Number.isFinite(v))) config[key] = value;
    } else if (Number.isFinite(value)) config[key] = value;
  }
  return { ...device, events_24h: Number(recent_events ?? device.events_24h ?? 0), config };
}

async function devices(sql, iccid) {
  const query = `SELECT d.*, (SELECT COUNT(*) FROM events e WHERE e.iccid=d.iccid AND e.ts BETWEEN ? AND ?) AS recent_events
    FROM devices d ${iccid ? 'WHERE d.iccid=?' : ''} ORDER BY d.iccid`;
  const now = nowSeconds();
  const { rows } = await sql.exec(query, iccid ? [now - DAY, now, iccid] : [now - DAY, now]);
  return rows.map(publicDevice);
}

async function events(sql, iccid, limit) {
  const query = `SELECT id,iccid,ts,peak,axis,severity,etype,confidence FROM events
    ${iccid ? 'WHERE iccid=?' : ''} ORDER BY ts DESC, id DESC LIMIT ?`;
  const { rows } = await sql.exec(query, iccid ? [iccid, limit] : [limit]);
  return rows;
}

async function stats(sql) {
  const { rows: [counts] } = await sql.exec(`SELECT COUNT(*) AS total,
    COUNT(CASE WHEN status IN ('online','alert') THEN 1 END) AS online,
    COUNT(CASE WHEN status='alert' THEN 1 END) AS alert, COUNT(CASE WHEN status='offline' THEN 1 END) AS offline,
    ROUND(COALESCE(AVG(health),0),1) AS avgHealth FROM devices`);
  const now = nowSeconds();
  const { rows } = await sql.exec(`SELECT etype AS type, COUNT(*) AS total,
    COUNT(CASE WHEN ts BETWEEN ? AND ? THEN 1 END) AS recent FROM events GROUP BY etype`, [now - DAY, now]);
  return { ...counts, events24h: rows.reduce((n, r) => n + r.recent, 0),
    typeDistribution: { ...Object.fromEntries(EVENT_TYPES.map(type => [type, 0])), ...Object.fromEntries(rows.map(row => [row.type, row.total])) } };
}

function waveform(event) {
  const random = randomSequence((event.ts ^ Math.imul(event.id, 97)) >>> 0);
  const mainAxis = Math.max(0, ['X','Y','Z'].indexOf(event.axis));
  const peak = Number(event.peak);
  return Array.from({ length: 200 }, (_, i) => {
    const t = (i - 60) / 20;
    const angles = [], acceleration = [];
    for (let ch = 0; ch < 3; ch++) {
      const factor = ch === mainAxis ? 1 : 0.15 + ch * 0.08;
      const movement = event.etype === 'tilt' && t >= 0 ? 3.4 * (1 - Math.exp(-1.6 * t)) * factor : 0;
      angles.push(round((ch - 1) * 0.22 + movement + (random() - 0.5) * 0.10, 3));
      let shape = 0;
      if (t >= 0) {
        const damping = event.etype === 'vibration' ? 0.32 : 2.7;
        shape = Math.exp(-damping * t) * Math.cos(2 * Math.PI * (event.etype === 'vibration' ? 3 : 4.7) * t);
        if (event.etype === 'drop') shape *= -1;
      }
      const noise = i === 60 ? 0 : (random() - 0.5) * 6;
      acceleration.push(round(Math.max(-peak, Math.min(peak, factor * peak * shape + noise)), 2));
    }
    return [...angles, ...acceleration];
  });
}

function fullEvent(row) {
  const { data: raw, seed_key, bat_vol, charge_vol, ...event } = row;
  const stored = parseJson(raw);
  const samples = Array.isArray(stored) ? stored : stored?.data;
  const valid = Array.isArray(samples) && samples.length === 200 && samples.every(
    row => Array.isArray(row) && row.length === 6 && row.every(Number.isFinite));
  return { ...event, type: 'triggerData', unixtime: stored?.unixtime ?? event.ts - 3,
    batVol: stored?.batVol ?? bat_vol ?? null, chargeVol: stored?.chargeVol ?? charge_vol ?? null,
    frequency: 20, beforeTime: 3, afterTime: 7, data: valid ? samples : waveform(event), simulated: !valid };
}

export default {
  async fetch(request, env) {
    try {
      const { pathname, searchParams } = new URL(request.url);
      const fail = (error, status) => json({ ok: false, error }, status);
      const match = /^\/api\/(devices|events|stats|seed)(?:\/([^/]+))?$/.exec(pathname);
      if (!match) return fail('Route not found', 404);
      const [, resource, key] = match;
      if (key && !['devices','events'].includes(resource)) return fail('Route not found', 404);
      const allowed = resource === 'seed' ? 'POST' : 'GET';
      if (request.method !== allowed) return json({ ok: false, error: 'Method not allowed' }, 405, { Allow: allowed });
      const sql = env.RIVET_STORAGE.sql;
      const validIccid = value => /^[a-f0-9]{18,22}$/i.test(value);
      if (resource === 'seed') return json(await seed(sql));
      if (resource === 'stats') return json({ ok: true, stats: await stats(sql) });
      if (resource === 'devices') {
        if (key && !validIccid(key)) return fail('Invalid ICCID', 400);
        const list = await devices(sql, key);
        if (!key) return json({ ok: true, devices: list });
        if (!list.length) return fail('Device not found', 404);
        return json({ ok: true, device: list[0], events: await events(sql, key, -1) });
      }
      if (key) {
        if (!/^[1-9]\d*$/.test(key) || !Number.isSafeInteger(Number(key))) return fail('Invalid event ID', 400);
        const result = await sql.exec(`SELECT e.*, d.bat_vol, d.charge_vol FROM events e
          LEFT JOIN devices d ON d.iccid=e.iccid WHERE e.id=?`, [Number(key)]);
        if (!result.rows.length) return fail('Event not found', 404);
        return json({ ok: true, event: fullEvent(result.rows[0]) });
      }
      const iccid = searchParams.get('iccid');
      const limit = searchParams.get('limit') ?? '20';
      if (iccid !== null && !validIccid(iccid)) return fail('Invalid ICCID', 400);
      if (!/^[1-9]\d*$/.test(limit) || !Number.isSafeInteger(Number(limit))) return fail('Invalid event limit', 400);
      return json({ ok: true, events: await events(sql, iccid, Math.min(Number(limit), 100)) });
    } catch (error) {
      if (/no such (table|column)/i.test(String(error.message))) {
        return json({ ok: false, error: 'Initialize or upgrade storage with POST /api/seed' }, 503);
      }
      return json({ ok: false, error: 'Storage request failed' }, 500);
    }
  }
};
