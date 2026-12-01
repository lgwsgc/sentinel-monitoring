// The wire format is [xAngle,yAngle,zAngle,xAcc,yAcc,zAcc], in degrees and mg.
const DAY = 86400;
const EVENT_TYPES = ['impact', 'tilt', 'drop', 'vibration'];
const time = () => Math.floor(Date.now() / 1000);
const rounded = (value, digits = 2) => Number(value.toFixed(digits));

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function normalizeDevice(device) {
  const config = {
    frequency: device.freq ?? 20, beforeTime: device.before_time ?? 3, afterTime: device.after_time ?? 7,
    accRange: device.acc_range ?? 2, intervalTime: device.interval_time ?? 3600,
    gain: [1, 1, 1, 1, 1, 1], offset: [0, 0, 0, 0, 0, -984.261],
    threshold: [10, 10, 10, 300, 300, 300], isTrigger: [1, 1, 0, 1, 1, 1], isOn: [1, 1, 1, 1, 1, 1],
    ...device.config
  };
  return { ...device, config };
}

function fleetStats(devices, events, now) {
  const typeDistribution = Object.fromEntries(EVENT_TYPES.map(type => [type, 0]));
  for (const event of events) typeDistribution[event.etype] = (typeDistribution[event.etype] ?? 0) + 1;
  return {
    total: devices.length, online: devices.filter(d => ['alert', 'online'].includes(d.status)).length,
    alert: devices.filter(d => d.status === 'alert').length, offline: devices.filter(d => d.status === 'offline').length,
    events24h: events.filter(e => e.ts >= now - DAY && e.ts <= now).length,
    avgHealth: devices.length ? rounded(devices.reduce((n, d) => n + Number(d.health), 0) / devices.length, 1) : 0,
    typeDistribution
  };
}

let cachedDemo;
function demoFleet() {
  if (cachedDemo) return cachedDemo;
  const now = time();
  const nodes = [
    ['华东 · 上海仓储 A 区', 4.00, 0, 92], ['华东 · 上海仓储 A 区', 3.96, 0, 95],
    ['华东 · 苏州中转仓', 4.02, 0.12, 97], ['华南 · 深圳前湾港', 3.71, 0, 68],
    ['华南 · 广州保税区', 3.99, 4.20, 98], ['华北 · 天津空港', 3.42, 0, 88],
    ['华北 · 北京顺义仓', 4.01, 0, 90], ['西南 · 成都双流仓', 3.94, 0, 94],
    ['西南 · 重庆果园港', 4.03, 0.35, 96], ['华中 · 武汉阳逻港', 3.97, 0, 91]
  ];
  const devices = nodes.map(([region, bat_vol, charge_vol, health], i) => normalizeDevice({
    iccid: '898607B91025D042' + (6758 + i), name: 'Gamma-' + String(i + 1).padStart(2, '0'),
    region, bat_vol, charge_vol, health, status: i === 3 ? 'alert' : i === 5 ? 'offline' : 'online',
    freq: 20, acc_range: 2, before_time: 3, after_time: 7, interval_time: 3600, events_24h: 0,
    updated_at: now - (i === 5 ? DAY * 2 : i * 9)
  }));
  const random = randomSequence(81286);
  const active = [3, 0, 6, 1, 4, 2, 7, 8, 9];
  const events = [];
  for (let day = 0; day < 7; day++) {
    for (let slot = 0; slot < 12; slot++) {
      const index = day > 1 && slot === 9 ? 5 : active[(slot + day) % active.length];
      const device = devices[index];
      const etype = EVENT_TYPES[(slot + day * 3) % 4];
      events.push({
        id: events.length + 1, iccid: device.iccid, etype, axis: ['Z', 'Y', 'X'][(slot + day) % 3],
        ts: now - day * DAY - slot * 6800 - 240 - Math.floor(random() * 180), peak: rounded(500 + random() * 1300, 1),
        severity: index === 3 || etype === 'drop' ? 'alert' : 'normal', confidence: rounded(0.86 + 0.135 * random(), 3)
      });
      if (day === 0) device.events_24h++;
    }
  }
  cachedDemo = { devices, events, stats: fleetStats(devices, events, now), demo: true };
  return cachedDemo;
}

function forceDemo() {
  return new URLSearchParams(globalThis.location?.search).get('demo') === '1' || globalThis.location?.protocol === 'file:';
}

async function api(path, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), 4500);
  const release = globalThis.__LIGHTVELA_RELEASE_ID__;
  try {
    const response = await fetch(new URL('../api/' + path, import.meta.url), {
      signal: controller.signal, credentials: 'same-origin',
      headers: release ? { 'X-Website-Release': String(release) } : {}
    });
    if (!response.ok) {
      const error = new Error('API HTTP ' + response.status);
      error.status = response.status;
      throw error;
    }
    const payload = await response.json();
    if (payload.ok !== true) throw new Error(payload.error || 'Invalid API response');
    return payload;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function loadFleet({ signal } = {}) {
  signal?.throwIfAborted();
  if (forceDemo()) return demoFleet();
  try {
    const [devicesResult, eventsResult, statsResult] = await Promise.all([
      api('devices', signal), api('events?limit=100', signal), api('stats', signal)
    ]);
    if (!Array.isArray(devicesResult.devices) || !Array.isArray(eventsResult.events) || !statsResult.stats)
      throw new Error('Incomplete fleet response');
    return {
      devices: devicesResult.devices.map(normalizeDevice), events: eventsResult.events,
      stats: statsResult.stats, demo: false
    };
  } catch {
    signal?.throwIfAborted();
    return demoFleet();
  }
}

export async function loadDevice(iccid, fleet) {
  if (!fleet) fleet = await loadFleet();
  if (!fleet.demo && !forceDemo()) {
    try {
      const result = await api('devices/' + encodeURIComponent(iccid));
      if (!result.device || !Array.isArray(result.events)) throw new Error('Incomplete device response');
      return { device: normalizeDevice(result.device), events: result.events, demo: false };
    } catch (error) {
      if (error.status === 404) return { device: null, events: [], demo: false };
    }
  }
  return {
    device: fleet.devices.find(d => d.iccid === iccid) ?? null,
    events: fleet.events.filter(e => e.iccid === iccid), demo: true
  };
}

function eventSamples(event) {
  const random = randomSequence((event.ts ^ Math.imul(event.id, 97)) >>> 0);
  const axis = Math.max(0, ['X', 'Y', 'Z'].indexOf(event.axis));
  const peak = Number(event.peak);
  return Array.from({ length: 200 }, (_, i) => {
    const t = (i - 60) / 20;
    const angles = [], acc = [];
    for (let ch = 0; ch < 3; ch++) {
      const factor = ch === axis ? 1 : 0.15 + ch * 0.08;
      const movement = event.etype === 'tilt' && t >= 0 ? 3.4 * (1 - Math.exp(-1.6 * t)) * factor : 0;
      angles.push(rounded((ch - 1) * 0.22 + movement + (random() - 0.5) * 0.10, 3));
      let shape = 0;
      if (t >= 0) {
        const sustain = event.etype === 'vibration';
        shape = Math.exp(-(sustain ? 0.32 : 2.7) * t) * Math.cos(2 * Math.PI * (sustain ? 3 : 4.7) * t);
        if (event.etype === 'drop') shape *= -1;
      }
      const noise = i === 60 ? 0 : (random() - 0.5) * 6;
      acc.push(rounded(Math.max(-peak, Math.min(peak, factor * peak * shape + noise))));
    }
    return [...angles, ...acc];
  });
}

export async function loadEvent(id, fleet) {
  if (!fleet) fleet = await loadFleet();
  if (!fleet.demo && !forceDemo()) {
    try {
      const { event } = await api('events/' + encodeURIComponent(id));
      if (!Array.isArray(event?.data) || event.data.length !== 200 ||
        !event.data.every(row => Array.isArray(row) && row.length === 6 && row.every(Number.isFinite))) {
        throw new Error('Incomplete waveform');
      }
      return { event, demo: false };
    } catch (error) {
      if (error.status === 404) return { event: null, demo: false };
    }
  }
  const row = fleet.events.find(e => String(e.id) === String(id));
  if (!row) return { event: null, demo: true };
  const node = fleet.devices.find(d => d.iccid === row.iccid);
  return { demo: true, event: { ...row, type: 'triggerData', unixtime: row.ts - 3,
    batVol: node?.bat_vol ?? null, chargeVol: node?.charge_vol ?? null,
    frequency: 20, beforeTime: 3, afterTime: 7, simulated: true, data: eventSamples(row) } };
}

/** A second of calibrated demo telemetry; tick advances by one per packet. */
export function samplePacket(device, tick = 0) {
  const index = Number.parseInt(String(device.iccid).slice(-4), 16) || 0;
  const random = randomSequence(index + Math.imul(Math.trunc(tick), 997));
  const phase = (index % 13) / 5;
  const data = Array.from({ length: 20 }, (_, i) => {
    const t = tick + i / 20;
    const angles = [], acc = [];
    for (let ch = 0; ch < 3; ch++) {
      const p = phase + 1.2 * ch;
      angles.push(rounded(0.24 * Math.sin(t * 0.8 + p) + (random() - 0.5) * 0.1, 3));
      const vibration = Math.sin(2 * Math.PI * t * (1.3 + ch * 0.8) + p);
      const impact = device.status === 'alert' ? 240 * Math.exp(-2.5 * ((t % 5 + 5) % 5)) : 14;
      acc.push(rounded((30 + ch * 12 + impact) * vibration + 8 * Math.sin(t * 17 + p) + (random() - 0.5) * 9));
    }
    return [...angles, ...acc];
  });
  return { iccid: device.iccid, type: 'triggerData', unixtime: time(),
    batVol: device.bat_vol, chargeVol: device.charge_vol, data };
}
