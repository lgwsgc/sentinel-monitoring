import {loadEvent} from './data.js';
import {chartFactory,waveOption,spectrumOption} from './charts.js';

const actions = {
  impact:'核对触发时间对应的装卸或外力记录，并复查该轴的后续峰值。',
  tilt:'对照触发前后倾角均值，复核安装方向和固定点。',
  drop:'核对搬运与交接记录，检查包装、固定件及设备外观。',
  vibration:'对照相同工况的历史频谱，复核振源和安装点。'
};

export function reportOpener(ctx) {
  const dialog=document.querySelector('#report');
  const body=dialog.querySelector('#report-body');
  let session=null;
  function release() {
    session?.abort();
    session=null;
    document.body.classList.remove('modal-open');
  }
  ctx.signal.addEventListener('abort',()=>{
    if(dialog.open) dialog.close();
    release();
  },{once:true});
  dialog.addEventListener('close',release,{signal:ctx.signal});
  dialog.querySelector('.close-report').addEventListener('click',()=>dialog.close(),{signal:ctx.signal});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog) return;
    const bounds=dialog.getBoundingClientRect();
    if(e.clientX<bounds.left || e.clientX>bounds.right || e.clientY<bounds.top || e.clientY>bounds.bottom) dialog.close();
  },{signal:ctx.signal});
  return async id=>{
    if(ctx.signal.aborted) return;
    session?.abort();
    const current=new AbortController();
    session=current;
    const {esc}=ctx;
    body.innerHTML='<h2 id="report-title">读取诊断报告…</h2>';
    if(!dialog.open) dialog.showModal();
    document.body.classList.add('modal-open');
    try {
      const {event:e,demo}=await loadEvent(id,ctx.fleet);
      if(current.signal.aborted) return;
      if(!e) {body.innerHTML='<h2 id="report-title">找不到该事件</h2>';return;}
      const device=ctx.fleet.devices.find(d=>d.iccid===e.iccid);
      const data=e.data||[], hz=Number(e.frequency)||20, pre=Number(e.beforeTime??3);
      const triggerIndex=Math.min(data.length,Math.round(pre*hz));
      const angle=Math.max(0,['X','Y','Z'].indexOf(e.axis));
      const mean=rows=>rows.length?rows.reduce((n,r)=>n+r[angle],0)/rows.length:0;
      const delta=mean(data.slice(triggerIndex))-mean(data.slice(0,triggerIndex));
      body.innerHTML=`<div class="report-meta"><span class="event-status ${e.severity==='alert'?'alarm':''}">${e.severity==='alert'?'告警事件':'常规事件'}</span><span class="num">#${esc(e.id)}</span>${demo?'<span class="data-chip">DEMO DATA</span>':''}</div>
      <h2 id="report-title">${esc(ctx.typeLabel(e.etype))}诊断报告</h2>
      <p class="muted">${esc(device?.name||e.iccid)} · ${esc(ctx.formatTime(e.ts))}</p>
      <dl class="report-facts"><div><dt>触发轴</dt><dd>${esc(e.axis)}</dd></div><div><dt>记录峰值</dt><dd>${Number(e.peak).toFixed(1)} <small>mg</small></dd></div><div><dt>AI 置信度</dt><dd>${Math.round(e.confidence*100)}<small>%</small></dd></div></dl>
      <section><h3>六通道触发记录</h3><p class="muted">${e.simulated?'模拟波形。':''}触发前 ${pre} 秒至触发后 ${Number(e.afterTime??7)} 秒，共 ${data.length} 个采样点。</p><div class="report-plot" id="report-wave" role="img" aria-label="触发时域波形，标记为触发时刻"></div></section>
      <section><h3>加速度频谱</h3><div class="report-plot" id="report-spectrum" role="img" aria-label="三轴加速度 FFT 幅值谱"></div></section>
      <section class="report-note"><h3>判读与复核建议</h3><p>记录分类为${esc(ctx.typeLabel(e.etype))}。触发前后，${esc(e.axis)} 轴平均倾角变化 ${delta>=0?'+':''}${delta.toFixed(3)}°。</p><p>${esc(actions[e.etype]||'请结合现场工况复核该记录。')}</p></section>
      <a class="text-button" href="#/device/${encodeURIComponent(e.iccid)}">打开设备档案 ↗</a>`;
      body.querySelector('a').addEventListener('click',()=>dialog.close(),{signal:current.signal});
      const chart=chartFactory(current.signal);
      chart(body.querySelector('#report-wave'),waveOption(data,{start:-pre,trigger:true,frequency:hz}));
      chart(body.querySelector('#report-spectrum'),spectrumOption(data,hz));
    } catch {
      if(!current.signal.aborted) body.innerHTML='<h2 id="report-title">报告读取失败</h2><p>请关闭报告后重新打开。</p>';
    }
  };
}
