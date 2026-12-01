import { loadEvent } from './data.js';

const symbols = {
  arrow: 'M4 12h15m-6-6 6 6-6 6', down: 'M12 4v15m-6-6 6 6 6-6', external: 'M6 18 18 6M6 6h12v12',
  wave: 'M2 12h4l2-7 4 14 3-11 2 4h5',
  channels: 'M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3M11 3v6M6 9v6m8 0v6',
  clock: 'M12 7v5l3 2M9 2h6m-3 0v2M5 6l-2-2M4 14a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  classify: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  tower: 'M3 20h18M7 20l4-17h2l4 17M6 9h12M4 13h16M9 13l6 5m0-5-6 5',
  port: 'M2 20h20M4 17V5l3-2 11 1v3H7v10M15 7v6m0 0h4v3h-4z',
  bridge: 'M2 17h20M6 21V5m12 16V5M2 15l4-8c3 7 9 7 12 0l4 8M9 12v5m6-5v5',
  factory: 'M3 21V10l6 3V9l6 3V5h4l2 16zM6 17h2m3 0h2m3 0h2',
  truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0m12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  edge: 'M6 6h12v12H6zM9 2v4m6-4v4m-6 12v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4',
  relay: 'M12 17v5M9 14a4 4 0 1 1 6 0M6 17a8 8 0 1 1 12 0M12 10v2',
  cloud: 'M7 18a5 5 0 1 1 0-10 6 6 0 0 1 11-1 5.5 5.5 0 1 1 0 11z',
};
function icon(name, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[name]}"/></svg>`;
}
const statusLabels = { online:'在线', alert:'告警', offline:'离线' };
const colors = { online:'#5eead4', alert:'#ff8581', offline:'#a9afbd' };
const positions = [
  ['上海',121.47,31.23], ['苏州',120.58,31.30], ['深圳',114.06,22.55],
  ['广州',113.26,23.13], ['天津',117.20,39.08], ['北京',116.40,39.90],
  ['成都',104.07,30.57], ['重庆',106.55,29.56], ['武汉',114.31,30.60]
];
const sceneData = [
  ['bridge','桥梁与结构健康','跟踪桥塔姿态、基础沉降与共振传导，保留载荷变化时的振动记录。'],
  ['truck','运输冲击监测','复盘变压器、精密设备装卸与运输过程中的碰撞，核对交接记录。'],
  ['tower','电力资产','在无固定供电的杆塔与站点监测倾斜，追踪 GIS 设备的振动异常。'],
  ['factory','工业预测维护','观察旋转机械、储罐与管线的振动趋势，辅助安排检修。']
];
const roadmap = [
  ['完成','硬件 MVP','STM32 与六轴采集终端完成触发录制、循环缓存与休眠唤醒。'],
  ['完成','MQTT 协议定型','统一触发与心跳报文，定义采样、增益、零偏、阈值等远程配置字段。'],
  ['演示中','集群演示站','用与设备协议一致的数据串联集群、事件回放和诊断；下一步接入 MQTT 桥接服务。'],
  ['规划中','边缘深度学习模型','在终端部署分类模型，并与云端时频分析结果联合验证。'],
  ['规划中','集群趋势预测','建立跨节点的健康基线，评估区域沉降与共振传导的相关性。'],
  ['规划中','多租户 SaaS','为独立项目提供隔离的设备空间、资产管理和分级告警。']
];
function sectionTitle(en, cn, other = '') {
  return `<div class="hm-heading"><div><p class="hm-eyebrow">${en}</p><h2>${cn}</h2></div>${other}</div>`;
}
function deviceName(ctx, e) {
  return ctx.fleet.devices.find(d => d.iccid === e.iccid)?.name || e.iccid;
}
function nodeRow(ctx, d) {
  const {esc} = ctx;
  const status = Object.hasOwn(statusLabels,d.status) ? d.status : 'offline';
  return `<a class="hm-node" href="#/device/${encodeURIComponent(d.iccid)}"><i class="hm-dot hm-${status}"></i><span><b>${esc(d.name || d.iccid)}</b><small>${esc(d.region || '区域待录入')}</small></span><span class="hm-node-vital"><b>${Number.isFinite(+d.health) ? +d.health : '—'}</b><small>健康分</small></span>${icon('external',13)}</a>`;
}
function mapOption(devices) {
  const markers = devices.flatMap(d => {
    const city = positions.find(([name]) => String(d.region).includes(name));
    return city ? [{name:d.name || d.iccid, value:[city[1],city[2],d.health], status:d.status, region:d.region, battery:d.bat_vol, events:d.events_24h}] : [];
  });
  const routes = new Map();
  for (const node of markers.filter(n => n.status !== 'offline')) {
    const coords = node.value.slice(0,2);
    if (coords[0] !== positions[0][1]) routes.set(coords.join(','), {coords:[coords,positions[0].slice(1)]});
  }
  return {
    geo:{map:'sentinel-cn', roam:false, silent:true, aspectScale:.83, layoutCenter:['50%','54%'], layoutSize:'99%',
      itemStyle:{areaColor:'#17282d',borderColor:'#46605e',borderWidth:.7},emphasis:{disabled:true}},
    tooltip:{trigger:'item',renderMode:'richText',formatter:p=>{
      const d=p.data;
      return d?.value ? [d.name,`${statusLabels[d.status] || '未知'} · ${d.region}`,`健康分 ${d.value[2]} · 电池 ${Number(d.battery).toFixed(2)} V`,`24h 事件 ${d.events ?? '—'}`].join('\n') : '';
    }},
    series:[{type:'lines',coordinateSystem:'geo',silent:true,zlevel:1, data:[...routes.values()],
      lineStyle:{color:'#5eead4',width:1,curveness:.23,opacity:.48},
      effect:{show:true,period:5,trailLength:.17,symbol:'circle',symbolSize:3,color:'#affff0'}},
      ...Object.entries(colors).map(([key,color])=>({
        type:key === 'online' ? 'scatter':'effectScatter',name:statusLabels[key],coordinateSystem:'geo',zlevel:2,
        data:markers.filter(n=>n.status===key),symbolSize:key==='alert' ? 9:6,
        itemStyle:{color,shadowBlur:key==='offline'?2:8,shadowColor:color},
        rippleEffect:{period:key==='offline'?5:3.3,scale:key==='offline'?2.3:3.4,brushType:'stroke'}
      }))]
  };
}
function onApproach(element, signal, run) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(e=>e.isIntersecting)) { observer.disconnect(); if(!signal.aborted) run(); }
  },{rootMargin:'180px'});
  observer.observe(element);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
}
async function mountMap(ctx, element) {
  try {
    const mapName='sentinel-cn';
    const charts=await ctx.getEcharts();
    if(ctx.signal.aborted) return;
    if (!charts.getMap(mapName)) {
      const response=await fetch(new URL('./china.json',import.meta.url),{signal:ctx.signal});
      if(!response.ok) throw Error('map');
      const data=await response.json();
      if(ctx.signal.aborted) return;
      charts.registerMap(mapName,data);
    }
    ctx.chart(element,mapOption(ctx.fleet.devices));
  } catch {
    if(!ctx.signal.aborted) element.textContent='地图暂时无法显示，可在节点列表中查看部署位置。';
  }
}
function motionField(hero, signal) {
  const canvas=hero.querySelector('canvas');
  const context=canvas.getContext('2d');
  if(!context) return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let width=0,height=0,frame=0,visible=false,phase=0,previous=0,scroll=0;
  const points=Array.from({length:68},(_,i)=>({x:i/67,seed:Math.sin(i*1.7),size:i%7===0?1.55:.9}));
  function draw(now) {
    frame=0;
    if(signal.aborted || !visible || document.hidden) return;
    const movement=!reduced.matches;
    if(movement && previous) phase+=Math.min(now-previous,40)*.001;
    previous=now;
    context.clearRect(0,0,width,height);
    const base=height*.83;
    points.forEach(p=>{
      const y=base+Math.sin(p.x*19-phase*.95)*height*.03+Math.sin(p.x*32+phase*.52)*height*.012+p.seed*2;
      context.beginPath();
      context.fillStyle=`rgba(130,250,219,${.12+.22*p.x})`;
      context.arc(p.x*width,y,p.size,0,Math.PI*2); context.fill();
    });
    const offset=movement?Math.min(26,Math.max(0,scroll)*.10):0;
    hero.style.setProperty('--hm-parallax',offset+'px');
    if(movement) frame=requestAnimationFrame(draw);
  }
  function resume() {
    cancelAnimationFrame(frame); previous=0;
    if(visible && !document.hidden && !signal.aborted) frame=requestAnimationFrame(draw);
  }
  const resize=new ResizeObserver(()=>{
    width=hero.clientWidth; height=hero.clientHeight;
    const dpr=Math.min(devicePixelRatio,1.5);
    canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
    context.setTransform(dpr,0,0,dpr,0,0); resume();
  });
  const viewport=new IntersectionObserver(([e])=>{visible=e.isIntersecting;resume()});
  resize.observe(hero); viewport.observe(hero);
  window.addEventListener('scroll',()=>{if(visible)scroll=window.scrollY},{passive:true,signal});
  reduced.addEventListener('change',resume,{signal});
  document.addEventListener('visibilitychange',resume,{signal});
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);resize.disconnect();viewport.disconnect()},{once:true});
}
function heroMarkup() {
  const metrics = [
    ['wave','采样频率上限',200,'Hz'],['channels','角度与加速度同步采集',6,'通道'],
    ['clock','完整触发录制窗口',10,'s'],['classify','AI 事件判读类型',4,'类']
  ];
  return `<section class="hm-hero" aria-labelledby="home-title">
    <picture><source media="(max-width: 640px)" srcset="./assets/bridge-field-mobile.webp"><img class="hm-landscape" src="./assets/bridge-field.webp" alt="" width="1942" height="809" fetchpriority="high"></picture>
    <div class="hm-shade"></div><canvas aria-hidden="true"></canvas>
    <div class="hm-hero-inner hm-wrap"><div class="hm-hero-copy">
      <p class="hm-eyebrow hm-hero-kicker"><i></i> STRUCTURAL INTELLIGENCE</p>
      <h1 id="home-title">让结构开口说话，<br><em>让风险提前可见。</em></h1>
      <p class="hm-hero-desc">端云协同 AI 振动倾角监测系统。六通道同步感知，捕捉每一次冲击、倾斜与异常振动。</p>
      <div class="hm-actions"><a class="hm-primary" href="#/console">进入控制台 ${icon('arrow',17)}</a><button class="hm-secondary" type="button" data-scroll="cluster">查看集群总览 ${icon('down',15)}</button></div>
    </div></div>
    <div class="hm-probe" aria-hidden="true"><i></i><span>桥塔监测点<small>STRUCTURAL NODE</small></span></div>
    <div class="hm-field-caption" aria-hidden="true"><span></span> 桥梁与结构健康监测</div>
  </section><div class="hm-metrics"><div class="hm-wrap">${metrics.map(([symbol,label,num,unit])=>`<div class="hm-metric"><span class="hm-metric-mark">${icon(symbol,20)}</span><div><b><span data-count="${num}">${num}</span><small>${unit}</small></b><p>${label}</p></div></div>`).join('')}</div></div>`;
}
function clusterMarkup(ctx) {
  const {fleet}=ctx;
  const stats=fleet.stats || {};
  return `<section id="cluster" class="hm-section hm-wrap">
  ${sectionTitle('FLEET OVERVIEW','集群部署态势',`<a class="hm-link" href="#/console">打开控制台 ${icon('external',14)}</a>`)}
  <div class="hm-cluster"><div class="hm-map-card"><div class="hm-card-head"><h3><i></i> 全国监测网络</h3><span class="hm-micro">CHINA NETWORK</span></div><div class="hm-map-grid"><div class="hm-map" role="img" aria-label="中国集群地图，节点列表列出各设备和部署位置"></div></div>
  <div class="hm-map-key">${Object.entries(statusLabels).map(([key,label])=>`<span><i class="hm-dot hm-${key}"></i>${label}</span>`).join('')}<span class="hm-caption">流向示意 · 上海汇聚点</span></div></div>
  <aside class="hm-roster"><div class="hm-card-head"><h3>集群节点</h3><span class="hm-micro">${fleet.devices.length} NODES</span></div><div class="hm-roster-stats">
  ${[['在线',stats.online],['告警',stats.alert],['离线',stats.offline]].map(([s,v])=>`<div><b>${Number(v)||0}</b><small>${s}</small></div>`).join('')}</div>
  <div class="hm-nodes" tabindex="0" role="region" aria-label="可滚动的设备列表">${fleet.devices.map(d=>nodeRow(ctx,d)).join('') || '<p>当前没有设备</p>'}</div></aside></div></section>`;
}
function partnerMarkup() {
  return `<section class="hm-partners hm-wrap" aria-label="试点合作方示意"><span>试点合作方<small>示意名称</small></span>
    ${[['tower','XX 电力'],['port','XX 港口集团'],['bridge','XX 路桥'],['factory','XX 工业集团']].map(([sym,name])=>`<b>${icon(sym,24)}${name}</b>`).join('')}</section>`;
}
function storyMarkup() {
  return `<section id="ai" class="hm-wrap hm-section">
  ${sectionTitle('FROM SIGNAL TO ACTION','从波形到维护决策')}
  <article class="hm-story" data-reveal><div class="hm-story-copy"><p class="hm-eyebrow">问题 / FIELD CHALLENGE</p><h3>冲击只在一瞬间。</h3><p>一次碰撞可能发生在交接班之间。定期巡检留下一个峰值，却难以还原设备受力前后的姿态。</p></div><div class="hm-story-photo hm-bridge-photo"><picture><source media="(max-width: 640px)" srcset="./assets/bridge-field-mobile.webp"><img src="./assets/bridge-field.webp" width="1942" height="809" alt="" loading="lazy" decoding="async"></picture><span>桥梁结构 · 现场示意</span></div></article>
  <article class="hm-story hm-story-reverse" data-reveal><div class="hm-story-copy"><p class="hm-eyebrow">方案 / EDGE CAPTURE</p><h3>连同前因后果，一起记录。</h3><p>STM32 终端同步采集三轴倾角与三轴加速度。任一使能通道越过独立阈值，终端立即保存前 3 秒和后 7 秒的完整波形。</p></div><div class="hm-story-photo hm-hardware-photo"><img src="./assets/edge-terminal.webp" alt="" width="960" height="640" loading="lazy" decoding="async"><span>六轴采集终端 · 概念示意</span></div></article>
  <article class="hm-story" data-reveal><div class="hm-story-copy"><p class="hm-eyebrow">结果 / EVENT DIAGNOSIS</p><h3>从异常信号，追到具体事件。</h3><p>在同一份报告里对照 FFT 频谱、冲击峰值和姿态变化，区分冲击、倾斜、跌落与持续振动，确定需要复核的节点。</p><a class="hm-link" href="#/analysis">查看事件分析 ${icon('arrow',16)}</a></div><div class="hm-window-art"><span class="hm-micro">触发录制窗口</span><strong>3<span>s</span> <i>+</i> 7<span>s</span></strong><div class="hm-window-track"><i></i></div><div class="hm-window-label"><span>触发前回溯</span><span>触发后跟踪</span></div></div></article></section>`;
}
function diagnosticMarkup(ctx, events) {
  const {esc,typeLabel}=ctx;
  if(!events.length) return `<section class="hm-wrap hm-section">${sectionTitle('EVENT DIAGNOSTICS','事件诊断')}<p>暂无触发事件。</p></section>`;
  const selected=events[0];
  return `<section id="diag" class="hm-wrap hm-section">
  ${sectionTitle('EVENT DIAGNOSTICS','单事件 AI 诊断',`<a class="hm-link" href="#/analysis">全部事件 ${icon('external',14)}</a>`)}
  <div class="hm-diagnostics"><div class="hm-diag-chart"><div class="hm-card-head"><h3>${esc(deviceName(ctx,selected))} · 触发回放</h3><span class="hm-micro">10 S</span></div>
  <div class="hm-diag-tabs" role="group" aria-label="波形图类型"><button data-view="time" aria-pressed="true">时域波形</button><button data-view="frequency" aria-pressed="false">FFT 频谱</button></div>
  <div class="hm-wave" role="img" aria-label="触发窗口波形"></div></div>
  <div class="hm-verdict"><p class="hm-eyebrow">AI 事件判读</p><h3>${esc(typeLabel(selected.etype))}</h3><dl>${[['设备',deviceName(ctx,selected)],['峰值',Number(selected.peak).toFixed(1)+' mg · '+selected.axis+' 轴'],['置信度',(Number(selected.confidence)*100).toFixed(1)+'%'],['触发时间',ctx.formatTime(selected.ts)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><button type="button" class="hm-link" data-report="${esc(selected.id)}">打开完整诊断报告 ${icon('arrow',16)}</button></div></div>
  <h3 class="hm-feed-title">近期触发事件</h3><div class="hm-feed">${events.slice(0,4).map(e=>`<button type="button" data-report="${esc(e.id)}"><i class="hm-dot hm-${e.severity==='alert'?'alert':'online'}"></i><span>${esc(deviceName(ctx,e))}</span><span>${esc(typeLabel(e.etype))}</span><time>${esc(ctx.formatTime(e.ts))}</time>${icon('external',13)}</button>`).join('')}</div></section>`;
}
function capabilitiesMarkup() {
  const rows=[['同步采集','仅角度','仅振动','六通道角度与加速度'],['触发与录制','—','通常需人工触发','前 3 s 与后 7 s 自动录制'],['无人值守','可电池供电','依赖现场供电','电池供电、休眠唤醒'],['事件判读','—','人工分析','端云协同 AI 分类'],['集群趋势','—','—','跨节点基线对比（规划）'],['参数配置','依型号而定','现场配置','MQTT 远程配置']];
  const architecture=[['edge','EDGE / 端','智能感知终端','STM32 六轴采集、RAM 循环缓存、本地存储与独立阈值触发。'],['relay','NETWORK / 管','MQTT 数据通道','4G/Cat.1 无线回传，使用标准 MQTT 传递 JSON 触发报文和设备心跳。'],['cloud','CLOUD / 云','AI 诊断平台','对照时域与 FFT 频域、姿态变化和历史事件，输出复核依据与维护建议。']];
  return `<section id="scenes" class="hm-wrap hm-section">${sectionTitle('APPLICATIONS','四大行业场景')}
  <div class="hm-scenes">${sceneData.map(([sym,title,body])=>`<article data-reveal>${icon(sym,30)}<h3>${title}</h3><p>${body}</p></article>`).join('')}</div></section>
  <section class="hm-wrap hm-section">${sectionTitle('CAPABILITY COMPARISON','与传统方案的区别')}<div class="hm-table-scroll" tabindex="0" role="region" aria-label="方案对比表，可横向滚动"><table class="hm-table"><thead><tr><th scope="col">能力</th><th scope="col">传统倾角仪</th><th scope="col">实验室振动分析仪</th><th scope="col">SENTINEL</th></tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${row[0]}</th>${row.slice(1).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
  <section id="tech" class="hm-wrap hm-section">${sectionTitle('SYSTEM ARCHITECTURE','端 · 管 · 云技术架构')}<div class="hm-architecture">${architecture.map(([sym,label,title,body])=>`<article data-reveal><div>${icon(sym,28)}<span class="hm-micro">${label}</span></div><h3>${title}</h3><p>${body}</p></article>`).join('')}</div></section>`;
}
export function homePage(ctx) {
  const {root,signal}=ctx;
  const events=[...ctx.fleet.events].sort((a,b)=>b.ts-a.ts);
  root.innerHTML=`<div class="hm-page">${heroMarkup()}${clusterMarkup(ctx)}${partnerMarkup()}${storyMarkup()}${diagnosticMarkup(ctx,events)}${capabilitiesMarkup()}</div>`;
  motionField(root.querySelector('.hm-hero'),signal);
  const map=root.querySelector('.hm-map');
  onApproach(map,signal,()=>mountMap(ctx,map));
  let mode='time',record,plot,frequency=20,before=3;
  const wave=root.querySelector('.hm-wave');
  function paintWave() {
    if(!record?.length) return;
    const opt=mode==='time' ? ctx.waveOption(record,{start:-before,trigger:true,frequency}) : ctx.spectrumOption(record,frequency);
    if(plot) plot.update(opt); else plot=ctx.chart(wave,opt);
  }
  if(wave) onApproach(wave,signal,async()=>{
    try {
      const detail=await loadEvent(events[0].id,ctx.fleet);
      if(signal.aborted) return;
      const e=detail.event || detail;
      record=e.data;
      const device=ctx.fleet.devices.find(d=>d.iccid===e.iccid);
      frequency=Number(e.frequency || device?.frequency || device?.freq) || 20;
      before=Number(e.beforeTime ?? device?.beforeTime ?? device?.before_time ?? 3);
      if(record?.length) paintWave(); else wave.textContent='暂无波形记录';
    } catch { if(!signal.aborted) wave.textContent='波形暂时无法读取'; }
  });
  root.addEventListener('click',e=>{
    const control=e.target.closest('button');
    if(!control) return;
    if(control.dataset.report) ctx.report(control.dataset.report);
    if(control.dataset.scroll) {
      const section=root.querySelector('#cluster');
      section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
      const title=section.querySelector('h2'); title.tabIndex=-1; title.focus({preventScroll:true});
    }
    if(control.dataset.view) {
      mode=control.dataset.view;
      for(const b of root.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed',String(b===control));
      wave.setAttribute('aria-label',mode==='time'?'触发窗口波形':'三轴加速度频谱'); paintWave();
    }
  },{signal});
}
export function aboutPage(ctx) {
  ctx.root.innerHTML=`<div class="hm-about hm-wrap"><section class="hm-about-lead"><div><p class="hm-eyebrow">ABOUT SENTINEL</p><h1>让设备的每一次<br><em>异常都有迹可循。</em></h1><p>我们是「智感」项目背后的初创团队，专注工程结构与工业设备的振动、倾角监测与诊断。</p></div><figure><img src="./assets/edge-terminal.webp" alt="六轴边缘采集终端的概念设计" width="960" height="640"><figcaption>六轴边缘采集终端 · 概念示意</figcaption></figure></section>
  <section class="hm-about-story" data-reveal><div><p class="hm-eyebrow">OUR STORY</p><h2>始于一次工程提问</h2></div><div><p>在创新创业大赛中，我们围绕一个问题组建了团队：现场设备经历异常时，维护人员能看到什么？一次峰值或巡检记录，很难讲清冲击之前与之后发生了什么。</p><p>参赛项目《智感——基于端云协同 AI 的工程结构与工业设备振动倾角智能监测与诊断平台》由此起步。从六轴同步采集，到事件前后的完整录制，我们希望让维护团队能从现场信号追溯风险，做出有依据的判断。</p></div></section>
  <section class="hm-about-route">${sectionTitle('TECHNOLOGY ROADMAP','技术路线')}<ol>${roadmap.map(([state,title,body],i)=>`<li class="hm-road-${i<3?'active':'future'}" data-reveal><i></i><span>${state}</span><div><h3>${title}</h3><p>${body}</p></div></li>`).join('')}</ol></section>
  <section class="hm-contact"><div><p class="hm-eyebrow">CONTACT</p><h2>联系团队</h2></div><div><small>联系邮箱 · 占位</small><b>sentinel@example.com</b></div><div><small>微信公众号 · 占位</small><b>SENTINEL 智感团队</b></div></section></div>`;
}
