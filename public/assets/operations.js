import { loadDevice, loadEvent, samplePacket } from './data.js';

const states = { online: '在线', alert: '告警', offline: '离线' };
const channels = ['X 角度', 'Y 角度', 'Z 角度', 'X 加速度', 'Y 加速度', 'Z 加速度'];
const types = ['impact', 'tilt', 'drop', 'vibration'];
const advice = {
  impact: '核对装卸或施工记录，检查冲击发生时的支撑与固定状态。',
  tilt: '比对事件前后的姿态角，复测设备的安装基准。',
  drop: '复核触发前的失重段，并检查固定件与外观。',
  vibration: '比对主频和运行转速，检查持续振动的来源。'
};

function fixed(value, digits = 0) {
  return value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—';
}

function percent(value) {
  return Math.max(0, Math.min(100, Number(value) * 100 || 0));
}

function statusBadge(status) {
  const key = Object.hasOwn(states, status) ? status : 'unknown';
  return `<span class="op-status op-st-${key}"><i></i>${states[key] || '未知'}</span>`;
}

function sourceTag(demo) {
  return `<span class="op-source ${demo ? 'op-source-demo' : ''}"><i></i>${demo ? 'DEMO DATA' : 'API DATA'}</span>`;
}

function deviceLink(iccid) {
  return '#/device/' + encodeURIComponent(iccid);
}

function byNewest(events) {
  return [...events].sort((a, b) => b.ts - a.ts);
}

function gaugeOption(health) {
  const score = Math.min(100, Math.max(0, Number(health) || 0));
  const hue = score < 75 ? Math.max(0, (score - 60) * 2.5) : 38 + (score - 75) * 4.9;
  return {
    animation: false,
    series: [{
      type: 'gauge', startAngle: 90, endAngle: -270, radius: '87%', center: ['50%', '50%'],
      pointer: { show: false }, progress: { show: true, roundCap: true, width: 8, itemStyle: { color: `hsl(${hue},74%,70%)` } },
      axisLine: { lineStyle: { width: 8, color: [[1, '#30363b']] } },
      splitLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
      detail: { show: false }, title: { show: false }, data: [{ value: score }], silent: true
    }]
  };
}

function statsMarkup(stats, total) {
  const metrics = [
    ['在线节点', 'ONLINE', fixed(stats.online), '/ ' + total, 'mint'],
    ['告警节点', 'ALERTS', fixed(stats.alert), '台', 'coral'],
    ['近 24 小时事件', 'EVENTS', fixed(stats.events24h), '起', ''],
    ['平均健康分', 'HEALTH', fixed(stats.avgHealth, 1), '/ 100', '']
  ];
  return metrics.map(([label, en, value, unit, tone]) => `<div class="op-stat ${tone}">
    <span class="op-stat-label"><i></i>${label}</span><span class="op-code">${en}</span>
    <strong>${value}</strong><small>${unit}</small></div>`).join('');
}

function waveformButtons(mode) {
  return [['time', '时域'], ['freq', '频域 FFT'], ['angle', '姿态角']].map(([key, label]) =>
    `<button type="button" data-mode="${key}" aria-pressed="${key === mode}">${label}</button>`).join('');
}

function bindEventLoading(fleetGetter) {
  const cache = new Map();
  return id => {
    const key = String(id);
    if (!cache.has(key)) {
      const task = loadEvent(id, fleetGetter()).catch(error => { cache.delete(key); throw error; });
      cache.set(key, task);
    }
    return cache.get(key);
  };
}

function drawThumbnail(canvas, event) {
  const data = event?.data;
  if (!data?.length) return;
  const axis = Math.max(0, ['X', 'Y', 'Z'].indexOf(event.axis)) + (event.etype === 'tilt' ? 0 : 3);
  const values = data.map(sample => Number(sample[axis]) || 0);
  const lo = Math.min(...values), hi = Math.max(...values);
  const g = canvas.getContext('2d');
  const { width, height } = canvas;
  g.clearRect(0, 0, width, height);
  g.fillStyle = '#182a28';
  g.fillRect(width * .3, 0, width * .7, height);
  g.strokeStyle = '#a7b9b7';
  g.beginPath(); g.moveTo(width * .3, 0); g.lineTo(width * .3, height); g.stroke();
  g.strokeStyle = '#70e4c2'; g.lineWidth = 1.8; g.beginPath();
  values.forEach((value, i) => {
    const x = i * width / (values.length - 1 || 1);
    const y = height - 2 - (value - lo) / (hi - lo || 1) * (height - 4);
    if (!i) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.stroke();
}

export function consolePage(ctx) {
  const { root, esc, signal, chart, typeLabel, formatTime } = ctx;
  let fleet = ctx.fleet;
  let selected = (fleet.devices.find(d => d.status === 'alert') || fleet.devices[0])?.iccid;
  let filter = 'all', view = 'telemetry', mode = 'time', paused = false, syncing = false;
  let closedAlert = '', wave, gauge, samples = [], nextSample = 0, tick = 0, packet;
  const getEvent = bindEventLoading(() => fleet);
  const device = () => fleet.devices.find(d => d.iccid === selected);
  const events = () => byNewest(fleet.events.filter(e => e.iccid === selected));
  const $ = selector => root.querySelector(selector);
  root.innerHTML = `<div class="ops op-console">
    <header class="op-title"><div><p class="op-kicker">FLEET OPERATIONS</p><h1>集群控制台</h1></div>
      <div class="op-title-actions"><span class="op-synced" data-synced></span><button type="button" class="op-button" data-refresh>刷新数据 <span aria-hidden="true">↻</span></button></div></header>
    <div class="op-stats" data-stats></div><div data-alert></div>
    <div class="op-mobile-switch op-switch" role="group" aria-label="控制台视图">
      <button type="button" data-view="nodes">设备列表</button><button type="button" data-view="telemetry">实时监测</button><button type="button" data-view="insights">AI 洞察</button></div>
    <div class="op-layout" data-layout>
      <section class="op-panel op-node-panel" data-pane="nodes" aria-label="设备列表">
        <div class="op-section-head"><h2>设备列表</h2><span data-node-count class="op-count"></span></div>
        <div class="op-filters op-switch" role="group" aria-label="设备状态筛选"></div><div class="op-node-list"></div>
      </section>
      <div class="op-main" data-pane="telemetry"></div>
      <aside data-pane="insights" class="op-aside" aria-label="AI 洞察"></aside>
    </div></div>`;
  const filters = $('.op-filters');
  for (const [key, label] of [['all', '全部'], ...Object.entries(states)]) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.dataset.filter = key; btn.textContent = label; filters.append(btn);
  }

  function setView(value) {
    view = value;
    $('[data-layout]').dataset.active = view;
    root.querySelectorAll('[data-view]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.view === view)));
  }

  function renderStats() {
    $('[data-synced]').textContent = '同步于 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false });
    $('[data-stats]').innerHTML = statsMarkup(fleet.stats, fleet.devices.length);
    const alert = byNewest(fleet.events).find(e => e.severity === 'alert');
    const node = alert && fleet.devices.find(d => d.iccid === alert.iccid);
    $('[data-alert]').innerHTML = alert && String(alert.id) !== closedAlert ? `<div class="op-banner">
      <span class="op-alert-sign" aria-hidden="true">!</span><p><strong>事件待复核</strong><span>${esc(node?.name || alert.iccid)} · ${esc(typeLabel(alert.etype))} · 峰值 ${fixed(alert.peak, 1)} mg</span></p>
      <button class="op-link" type="button" data-report="${esc(alert.id)}">查看报告 <span aria-hidden="true">↗</span></button>
      <button class="op-close" type="button" data-dismiss="${esc(alert.id)}" aria-label="关闭告警横幅">×</button></div>` : '';
  }

  function shownDevices() {
    return fleet.devices.filter(d => filter === 'all' || (filter === 'online' ? ['online', 'alert'].includes(d.status) : d.status === filter));
  }

  function renderNodes() {
    const shown = shownDevices();
    filters.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter)));
    $('[data-node-count]').textContent = `${shown.length} / ${fleet.devices.length}`;
    $('.op-node-list').innerHTML = shown.map(d => `<button type="button" class="op-node" data-node="${esc(d.iccid)}" aria-pressed="${d.iccid === selected}">
      <span class="op-node-line"><b>${esc(d.name)}</b>${statusBadge(d.status)}</span><span class="op-region">${esc(d.region || '区域未知')}</span></button>`).join('') || '<p class="op-empty">此状态下暂无设备。</p>';
  }

  function nextFrame() {
    if (!packet || nextSample === packet.data.length) {
      packet = samplePacket(device(), tick++); nextSample = 0;
    }
    return packet.data[nextSample++];
  }

  function updateWave() {
    if (!wave) return;
    wave.update(mode === 'freq' ? ctx.spectrumOption(samples) : ctx.waveOption(samples, { mode, start: -10, trigger: false }));
  }

  function drawTelemetry(d, list) {
    $('.op-main').innerHTML = `<section class="op-panel op-wave-panel">
      <header class="op-wave-head"><div><p class="op-kicker">NODE TELEMETRY</p><div class="op-node-title"><h2>${esc(d.name)}</h2>${statusBadge(d.status)}</div></div>
      <a class="op-link" href="${deviceLink(d.iccid)}">设备详情 <span aria-hidden="true">↗</span></a></header>
      <div class="op-node-meta"><span>${esc(d.region || '区域未知')}</span><span>电池 <b>${fixed(d.bat_vol, 2)} V</b></span></div>
      <div class="op-signal-header"><h3>六通道波形</h3><span class="op-code">${d.status === 'offline' ? 'OFFLINE' : '20 Hz · 模拟采样'}</span></div>
      ${d.status === 'offline' ? '<div class="op-wave op-empty op-offline">设备离线，等待下一次上报。</div>' : '<div class="op-wave" data-wave role="img" aria-label="六通道实时模拟波形"></div>'}
      <div class="op-wave-footer"><div class="op-switch" role="group" aria-label="波形视图">${waveformButtons(mode)}</div>
      ${d.status !== 'offline' ? `<button class="op-link op-play" type="button" data-pause aria-pressed="${paused}">${paused ? '继续采样' : '暂停采样'}</button>` : ''}</div>
      </section>
      <section class="op-panel op-time-panel"><div class="op-section-head"><h2>事件时间线</h2><span class="op-code">RECENT EVENTS</span></div>
      <div class="op-timeline">${list.slice(0, 8).map(e => `<div class="op-time-row" data-preview="${esc(e.id)}"><button type="button" data-report="${esc(e.id)}">
        <span class="op-time ${e.severity === 'alert' ? 'op-flag' : ''}">${esc(formatTime(e.ts))}</span><strong>${esc(typeLabel(e.etype))}</strong><span class="op-peak">${fixed(e.peak, 1)} mg</span><span aria-hidden="true">↗</span>
        </button><div class="op-mini"><canvas width="480" height="42" aria-label="事件触发轴的十秒波形"></canvas><small>−3 s</small><small>+7 s</small></div></div>`).join('') || '<p class="op-empty">该设备暂无事件记录。</p>'}</div></section>`;
    if (d.status !== 'offline') {
      samples = Array.from({ length: 200 }, nextFrame);
      wave = chart($('[data-wave]'), mode === 'freq' ? ctx.spectrumOption(samples) : ctx.waveOption(samples, { mode, start: -10, trigger: false }));
    } else {
      $('.op-wave-footer').querySelectorAll('button').forEach(btn => { btn.disabled = true; });
    }
  }

  function drawInsights(d, list) {
    const recent = list.slice(0, 5);
    $('.op-aside').innerHTML = `<section class="op-panel op-ai"><div class="op-section-head"><h2>AI 洞察</h2><span class="op-ai-star" aria-hidden="true">✧</span></div>
      <div class="op-gauge-line"><div class="op-gauge-wrap"><div data-gauge role="img" aria-label="健康分 ${fixed(d.health)}，满分 100"></div><b>${fixed(d.health)}</b></div>
      <div><h3>设备健康分</h3><small>${esc(d.name)} / 100</small></div></div>
      <div class="op-classifier"><h3>最近事件判读</h3>
      ${recent.map(e => `<button type="button" class="op-confidence" data-report="${esc(e.id)}" aria-label="查看${esc(typeLabel(e.etype))}诊断报告，置信度 ${fixed(percent(e.confidence))}%"><span>${esc(typeLabel(e.etype))}</span><b>${fixed(percent(e.confidence))}%</b><i><em style="width:${percent(e.confidence)}%"></em></i></button>`).join('') || '<p class="op-empty">暂无判读结果。</p>'}</div></section>
      <section class="op-panel"><div class="op-section-head"><h2>建议动作</h2><span class="op-code">FEED</span></div>
      <div class="op-feed">${list.slice(0, 12).map(e => `<article><small>${esc(formatTime(e.ts))} · ${esc(typeLabel(e.etype))}</small><p>${advice[e.etype] || '复核触发窗口并记录现场情况。'}</p></article>`).join('') || '<p class="op-empty">暂无待办建议。</p>'}</div></section>`;
    gauge = chart($('[data-gauge]'), gaugeOption(d.health));
  }

  function renderSelection() {
    wave?.dispose(); gauge?.dispose(); wave = null; gauge = null;
    packet = null; nextSample = 0; tick = 0; samples = [];
    const d = device();
    if (!d) {
      $('.op-main').innerHTML = '<div class="op-panel op-empty">暂无匹配设备。</div>'; $('.op-aside').replaceChildren(); return;
    }
    const list = events();
    drawTelemetry(d, list); drawInsights(d, list);
  }

  async function preview(target) {
    const row = target.closest('[data-preview]');
    if (!row || row.dataset.loaded) return;
    row.dataset.loaded = 'pending';
    try {
      const { event } = await getEvent(row.dataset.preview);
      if (!signal.aborted && row.isConnected && event?.data?.length) {
        drawThumbnail(row.querySelector('canvas'), event); row.dataset.loaded = 'true';
      } else { delete row.dataset.loaded; }
    } catch { delete row.dataset.loaded; }
  }

  root.addEventListener('focusin', e => preview(e.target), { signal });
  root.addEventListener('pointerover', e => preview(e.target), { signal });
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-refresh')) {
      if (syncing) return;
      syncing = true; b.disabled = true; b.textContent = '刷新中…';
      try {
        const fresh = await ctx.refreshFleet(); if (signal.aborted) return;
        const previousNodes = JSON.stringify(fleet.devices);
        const previousSelection = JSON.stringify([device(), events()]);
        fleet = fresh;
        if (!shownDevices().some(d => d.iccid === selected)) selected = shownDevices()[0]?.iccid;
        renderStats();
        if (previousNodes !== JSON.stringify(fleet.devices)) renderNodes();
        if (previousSelection !== JSON.stringify([device(), events()])) renderSelection();
      } catch { if (!signal.aborted) b.textContent = '重试刷新 ↻'; }
      finally {
        syncing = false;
        if (!signal.aborted) { b.disabled = false; if (b.textContent === '刷新中…') b.textContent = '刷新数据 ↻'; }
      }
    } else if (b.dataset.report) { ctx.report(b.dataset.report); }
    else if (b.dataset.dismiss) { closedAlert = b.dataset.dismiss; renderStats(); }
    else if (b.dataset.view) { setView(b.dataset.view); }
    else if (b.dataset.filter) {
      filter = b.dataset.filter;
      if (!shownDevices().some(d => d.iccid === selected)) { selected = shownDevices()[0]?.iccid; renderSelection(); }
      renderNodes();
    } else if (b.dataset.node) {
      selected = b.dataset.node; renderNodes(); renderSelection(); setView('telemetry');
      const onMobile = window.matchMedia('(max-width: 960px)').matches;
      const focusTarget = onMobile ? $('[data-view="telemetry"]') : Array.from(root.querySelectorAll('[data-node]')).find(n => n.dataset.node === selected);
      focusTarget?.focus({ preventScroll: true });
    } else if (b.dataset.mode) {
      mode = b.dataset.mode;
      root.querySelectorAll('[data-mode]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode)));
      if (wave) { $('[data-wave]').setAttribute('aria-label', { time: '六通道实时模拟波形', freq: '三轴加速度频谱', angle: '三轴姿态角变化' }[mode]); updateWave(); }
    } else if (b.hasAttribute('data-pause')) {
      paused = !paused; b.setAttribute('aria-pressed', String(paused)); b.textContent = paused ? '继续采样' : '暂停采样';
    }
  }, { signal });

  setView(view); renderStats(); renderNodes(); renderSelection();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intervalMs = reduced.matches ? 1000 : 250;
  const step = window.setInterval(() => {
    if (!wave || paused || document.hidden || !$('[data-wave]')?.offsetWidth) return;
    const n = intervalMs / 50;
    samples = samples.slice(n).concat(Array.from({ length: n }, nextFrame)); updateWave();
  }, intervalMs);
  const refresh = window.setInterval(() => { if (!document.hidden && !syncing) $('[data-refresh]')?.click(); }, 60000);
  signal.addEventListener('abort', () => {
    clearInterval(step); clearInterval(refresh); wave?.dispose(); gauge?.dispose();
  }, { once: true });
}

function healthTrend(device, events) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(today); date.setDate(date.getDate() - 29 + i); return date;
  });
  const bins = days.map(() => []);
  for (const e of events) {
    const index = days.findIndex(d => d.toDateString() === new Date(e.ts * 1000).toDateString());
    if (index >= 0) bins[index].push(e);
  }
  const base = Number(device.health) || 0;
  const seed = [...String(device.iccid)].reduce((x, c) => x + c.charCodeAt(0), 0);
  const score = i => Math.sin(i * .51 + seed) * 1.6 + Math.cos(i * .22 + seed) * 2.2;
  const scores = days.map((_, i) => Math.min(100, Math.max(0, Math.round(base + score(i) - score(29)
    + (29 - i) / 29 * (device.status === 'alert' ? 12 : 1) - (i === 29 ? 0 : bins[i].length * .6)))));
  const labels = days.map(d => `${d.getMonth() + 1}/${d.getDate()}`);
  const dots = bins.flatMap((bin, i) => bin.length ? [{ value: [labels[i], scores[i], bin.length], symbolSize: 8 + Math.min(bin.length, 5) * 1.5 }] : []);
  return {
    animation: false, color: ['#73e1c1', '#ffc77c'], grid: { left: 33, right: 16, top: 18, bottom: 28 },
    tooltip: { trigger: 'axis', renderMode: 'richText', formatter: items => {
      const point = items[0]; if (!point) return '';
      return `${point.axisValue}\n模拟健康分   ${scores[point.dataIndex]}\n记录事件   ${bins[point.dataIndex].length} 起`;
    } },
    xAxis: { type: 'category', data: labels, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: '#363941' } }, axisLabel: { color: '#a8acb4', fontSize: 10, hideOverlap: true, interval: 5 } },
    yAxis: { type: 'value', min: Math.max(0, Math.floor((Math.min(...scores) - 6) / 10) * 10), max: 100, splitNumber: 3, axisLabel: { color: '#a8acb4', fontSize: 10 }, splitLine: { lineStyle: { color: '#2b3037' } } },
    series: [{ type: 'line', name: '模拟健康分', data: scores, symbol: 'none', smooth: .2, lineStyle: { width: 2 }, areaStyle: { color: 'rgba(94,234,191,.09)' } },
      { type: 'scatter', name: '事件日期', data: dots, z: 5 }]
  };
}

function configArchive(device, esc) {
  const cfg = device.config;
  const fields = [
    ['ICCID', device.iccid], ['区域', device.region], ['frequency', fixed(cfg.frequency) + ' Hz'],
    ['gain', cfg.gain.join(' / ')], ['offset', cfg.offset.join(' / ')], ['threshold', cfg.threshold.join(' / ')],
    ['isTrigger', cfg.isTrigger.map(Number).join(' / ')], ['beforeTime', fixed(cfg.beforeTime) + ' s'],
    ['afterTime', fixed(cfg.afterTime) + ' s'], ['accRange', '±' + fixed(cfg.accRange) + ' g'], ['intervalTime', fixed(cfg.intervalTime) + ' s']
  ];
  return fields.map(([key, value]) => `<div><dt>${key}</dt><dd>${esc(value ?? '—')}</dd></div>`).join('');
}

function thresholdMarkup(cfg, event) {
  const axis = ['X', 'Y', 'Z'].indexOf(event?.axis);
  const triggered = axis < 0 ? -1 : (event.etype === 'tilt' ? axis : axis + 3);
  return channels.map((label, i) => {
    const value = Number(cfg.threshold[i]), values = cfg.threshold.slice(i < 3 ? 0 : 3, i < 3 ? 3 : 6).map(Math.abs);
    const width = Math.max(0, Math.min(100, 100 * Math.abs(value) / (Math.max(...values) || 1)));
    return `<div class="op-threshold ${i === triggered ? 'is-triggered' : ''} ${cfg.isTrigger[i] ? '' : 'is-disabled'}">
      <span>${label}</span><div class="op-track"><i style="width:${width}%"></i></div><b>${fixed(value, Number.isInteger(value) ? 0 : 2)} ${i < 3 ? '°' : 'mg'}</b><small>${cfg.isTrigger[i] ? '已启用' : '已关闭'}${i === triggered ? ' · 最近触发' : ''}</small></div>`;
  }).join('');
}

function configForm(cfg, esc) {
  const fields = [
    ['frequency', '采样频率', 'Hz', 'min="0" max="200" step="any"'],
    ['beforeTime', '触发前录制', 's', 'min="0" max="4294967295" step="1"'],
    ['afterTime', '触发后录制', 's', 'min="0" max="4294967295" step="1"'],
    ['accRange', '加速度量程', 'g', 'min="1" max="4294967295" step="1"']
  ];
  return `<div class="op-form-grid">${fields.map(([key, title, unit, attrs]) => `<label><span>${title} · ${unit}</span><small>${key}</small>
    <input type="number" required ${attrs} name="${key}" value="${esc(cfg[key])}"></label>`).join('')}</div>
    <div class="op-table-scroll"><table class="op-form-table"><thead><tr><th>通道</th><th>增益<small>gain</small></th><th>零偏<small>offset</small></th><th>阈值<small>threshold</small></th><th>启用<small>isTrigger</small></th></tr></thead>
    <tbody>${channels.map((label, i) => `<tr><th scope="row">${label}<small>${i < 3 ? '°' : 'mg'}</small></th>${['gain', 'offset', 'threshold'].map(key => `<td><input type="number" required step="any" name="${key}-${i}" value="${esc(cfg[key][i])}" aria-label="${label} ${key}"></td>`).join('')}
    <td><input type="checkbox" name="isTrigger-${i}" aria-label="${label} isTrigger" ${cfg.isTrigger[i] ? 'checked' : ''}></td></tr>`).join('')}</tbody></table></div>`;
}

export async function devicePage(ctx, iccid) {
  const { root, esc, signal, fleet, chart, typeLabel, formatTime } = ctx;
  root.innerHTML = '<div class="ops"><p class="op-empty" role="status">正在读取设备档案…</p></div>';
  const { device, events: deviceEvents, demo } = await loadDevice(iccid, fleet);
  if (signal.aborted) return;
  if (!device) {
    root.innerHTML = '<div class="ops"><p class="op-kicker">NODE PROFILE</p><h1>未找到设备</h1><a class="op-link" href="#/console">返回集群控制台 →</a></div>'; return;
  }
  const list = byNewest(deviceEvents), cfg = device.config, $ = selector => root.querySelector(selector);
  const replayFleet = { ...fleet, events: list, devices: [device] };
  const getEvent = bindEventLoading(() => replayFleet);
  let selectedType = 'all', expanded = null, replayChart, replayTimer, activeData, frame = 0, generation = 0;
  root.innerHTML = `<div class="ops op-detail">
    <a class="op-back op-link" href="#/console">← 集群控制台</a>
    <header class="op-title"><div><p class="op-kicker">NODE PROFILE</p><div class="op-node-title"><h1>${esc(device.name)}</h1>${statusBadge(device.status)}</div>
    <p class="op-detail-location">${esc(device.region || '区域未知')}</p></div><div class="op-title-actions">${demo && !fleet.demo ? sourceTag(true) : ''}
    <button type="button" class="op-button op-primary" data-config>下发配置 <span aria-hidden="true">↗</span></button></div></header>
    <p class="op-feedback" data-feedback role="status"></p>
    <div class="op-detail-grid"><section class="op-panel op-profile"><div class="op-section-head"><h2>设备档案</h2><span class="op-code">FIRMWARE</span></div>
    <dl class="op-archive">${configArchive(device, esc)}</dl></section>
    <div class="op-detail-right"><section class="op-panel op-trend"><div class="op-section-head"><h2>健康趋势</h2><span class="op-code">近 30 天</span></div>
    <div class="op-trend-value"><b>${fixed(device.health)}</b><span>/ 100</span></div><div data-trend class="op-trend-chart" role="img" aria-label="最近 30 天模拟健康分趋势及历史事件日期"></div>
    <div class="op-chart-legend"><span><i></i>模拟健康分</span><span><i></i>事件日期</span></div></section>
    <section class="op-panel op-trigger-box"><div class="op-section-head"><h2>触发阈值</h2><span class="op-code">6 CHANNELS</span></div><div class="op-thresholds">${thresholdMarkup(cfg, list[0])}</div></section></div></div>
    <section class="op-panel op-history"><div class="op-section-head"><h2>历史事件</h2><label class="op-select">事件类型 <select data-type><option value="all">全部类型</option>${types.map(t => `<option value="${t}">${esc(typeLabel(t))}</option>`).join('')}</select></label></div>
    <div data-history></div></section>
    <dialog class="op-dialog" aria-labelledby="op-dialog-title"><div class="op-dialog-top"><p class="op-kicker">MQTT CONFIGURATION</p><button class="op-close" type="button" data-cancel aria-label="关闭配置面板">×</button></div>
    <h2 id="op-dialog-title">下发配置演示</h2><p class="op-dialog-device">${esc(device.name)} · ${esc(device.iccid)}</p>
    <form data-form>${configForm(cfg, esc)}<div class="op-dialog-actions"><button class="op-button" type="button" data-cancel>取消</button><button class="op-button op-primary" type="submit">保存配置</button></div></form>
    <div data-confirm hidden><h3>配置将经 MQTT 下发，设备重启后生效</h3><p>本次为模拟确认，仅预览配置命令。</p><pre data-payload></pre>
    <div class="op-dialog-actions"><button class="op-button" type="button" data-edit>返回编辑</button><button class="op-button op-primary" type="button" data-complete>确认演示</button></div></div></dialog>
    </div>`;
  const trendChart = chart($('[data-trend]'), healthTrend(device, list));
  const dialog = $('.op-dialog'), form = $('[data-form]'), confirm = $('[data-confirm]');
  function stopPlayback() {
    clearInterval(replayTimer); replayTimer = null;
    const btn = $('[data-play]');
    if (btn) { btn.textContent = '播放回放'; btn.setAttribute('aria-pressed', 'false'); }
  }

  function stopReplay() {
    generation++; stopPlayback(); replayChart?.dispose(); replayChart = null; activeData = null; frame = 0;
  }

  function renderHistory() {
    const rows = list.filter(e => selectedType === 'all' || e.etype === selectedType);
    $('[data-history]').innerHTML = rows.length ? rows.map(e => `<div class="op-hist-row"><button type="button" class="op-hist-toggle" data-expand="${esc(e.id)}" aria-expanded="false">
      <span class="op-hist-time">${esc(formatTime(e.ts))}</span><b>${esc(typeLabel(e.etype))}</b><span class="op-hist-metric">${esc(e.axis)} 轴 · ${fixed(e.peak, 1)} mg</span>
      <span class="op-event-state ${e.severity === 'alert' ? 'op-flag' : ''}">${e.severity === 'alert' ? '待复核' : '已判读'}</span><span class="op-expand-arrow" aria-hidden="true">⌄</span></button><div class="op-replay" hidden></div></div>`).join('') : '<p class="op-empty">该类型暂无事件。</p>';
  }

  function setFrame(value) {
    if (!activeData) return;
    frame = Math.min(activeData.length - 1, Math.max(0, Number(value) || 0));
    const seconds = frame / 20 - 3, readout = $('[data-readout]');
    $('[data-seek]').value = frame;
    $('[data-cursor]').style.left = (frame / Math.max(1, activeData.length - 1) * 100) + '%';
    readout.textContent = (seconds > 0 ? '+' : '') + seconds.toFixed(2) + ' s';
    $('[data-seek]').setAttribute('aria-valuetext', readout.textContent);
  }

  async function openReplay(button) {
    const id = button.dataset.expand, wasOpen = expanded === id;
    stopReplay();
    const prior = root.querySelector('.op-hist-toggle[aria-expanded="true"]');
    if (prior) { prior.setAttribute('aria-expanded', 'false'); prior.nextElementSibling.hidden = true; prior.nextElementSibling.replaceChildren(); }
    expanded = wasOpen ? null : id;
    if (wasOpen) return;
    const version = generation, panel = button.nextElementSibling;
    button.setAttribute('aria-expanded', 'true'); panel.hidden = false;
    panel.innerHTML = '<p class="op-empty" role="status">正在读取波形…</p>';
    try {
      const detail = await getEvent(id);
      if (signal.aborted || version !== generation) return;
      activeData = detail.event?.data;
      if (!activeData?.length) { panel.innerHTML = '<p class="op-empty">暂无波形记录。</p>'; return; }
      panel.innerHTML = `<div class="op-record-head"><div><h3>触发波形回放</h3><small>触发前 3 s · 触发后 7 s · ${activeData.length} 点 @ 20 Hz</small></div>
      <button type="button" class="op-link" data-report="${esc(id)}">诊断报告 ↗</button></div>
      <div class="op-replay-stage"><div data-replay-chart role="img" aria-label="完整的事件六通道录制，0 秒为触发时刻"></div><div data-overlay><i data-cursor></i></div></div>
      <div class="op-replay-control"><button type="button" class="op-button" data-play aria-pressed="false">播放回放</button>
      <input type="range" data-seek min="0" max="${activeData.length - 1}" value="0" aria-label="回放时间"><output data-readout>-3.00 s</output></div>${detail.demo && !demo ? sourceTag(true) : ''}`;
      const option = ctx.waveOption(activeData, { mode: 'time', start: -3, trigger: true });
      option.grid = { ...option.grid, containLabel: false, left: 48, right: 46, bottom: 26 };
      replayChart = chart($('[data-replay-chart]'), option);
      const plot = Array.isArray(option.grid) ? option.grid[0] : option.grid;
      const overlay = $('[data-overlay]');
      for (const edge of ['left', 'right', 'top', 'bottom']) {
        if (plot?.[edge] != null) overlay.style[edge] = typeof plot[edge] === 'number' ? plot[edge] + 'px' : plot[edge];
      }
      setFrame(0);
    } catch {
      if (!signal.aborted && version === generation) panel.innerHTML = '<p class="op-empty">读取失败，收起后可重新打开。</p>';
    }
  }

  function togglePlay() {
    if (!activeData) return;
    if (replayTimer) { stopPlayback(); return; }
    if (frame >= activeData.length - 1) setFrame(0);
    const play = $('[data-play]'); play.textContent = '暂停回放'; play.setAttribute('aria-pressed', 'true');
    const start = performance.now() - frame * 50;
    replayTimer = window.setInterval(() => {
      setFrame(Math.floor((performance.now() - start) / 50));
      if (frame >= activeData.length - 1) stopPlayback();
    }, 50);
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.expand) openReplay(b);
    else if (b.dataset.report) ctx.report(b.dataset.report);
    else if (b.hasAttribute('data-play')) togglePlay();
    else if (b.hasAttribute('data-config')) {
      form.hidden = false; confirm.hidden = true; dialog.showModal();
    } else if (b.hasAttribute('data-cancel')) dialog.close();
    else if (b.hasAttribute('data-edit')) { confirm.hidden = true; form.hidden = false; form.querySelector('input').focus(); }
    else if (b.hasAttribute('data-complete')) {
      dialog.close(); $('[data-feedback]').textContent = '模拟配置已确认。'; $('[data-feedback]').classList.add('is-visible');
    }
  }, { signal });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (form.elements.frequency.valueAsNumber <= 0) {
      form.elements.frequency.setCustomValidity('采样频率必须大于 0 Hz。');
      form.elements.frequency.reportValidity();
      return;
    }
    const fields = new FormData(form), payload = {};
    for (const key of ['frequency', 'beforeTime', 'afterTime', 'accRange']) payload[key] = Number(fields.get(key));
    for (const key of ['gain', 'offset', 'threshold']) payload[key] = channels.map((_, i) => Number(fields.get(`${key}-${i}`)));
    payload.isTrigger = channels.map((_, i) => Number(fields.has(`isTrigger-${i}`)));
    $('[data-payload]').textContent = JSON.stringify(payload, null, 1);
    form.hidden = true; confirm.hidden = false; $('[data-complete]').focus();
  }, { signal });
  $('[data-type]').addEventListener('change', e => { stopReplay(); expanded = null; selectedType = e.target.value; renderHistory(); }, { signal });
  form.elements.frequency.addEventListener('input', e => e.target.setCustomValidity(''), { signal });
  root.addEventListener('input', e => { if (e.target.hasAttribute('data-seek')) { stopPlayback(); setFrame(e.target.value); } }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopPlayback(); }, { signal });
  signal.addEventListener('abort', () => { stopReplay(); trendChart.dispose(); if (dialog.open) dialog.close(); }, { once: true });
  renderHistory();
}
