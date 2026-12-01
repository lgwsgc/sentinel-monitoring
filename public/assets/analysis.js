const types = ['impact','tilt','drop','vibration'];
const palette = ['#5eead4','#96a5ff','#fb859a','#ffcf73'];
const DAY=86400;
const axisText={color:'#aab1c1',fontSize:10};
const fmtDay = new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit'});
const fmtHour = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
function barOption(labels,values,color) {
  return {tooltip:{trigger:'axis',renderMode:'richText'},grid:{left:12,right:10,top:20,bottom:8,containLabel:true},
    xAxis:{type:'category',data:labels,axisLabel:{...axisText,hideOverlap:true},axisTick:{show:false},axisLine:{lineStyle:{color:'#363947'}}},
    yAxis:{type:'value',minInterval:1,axisLabel:axisText,splitLine:{lineStyle:{color:'#292c36',type:'dashed'}}},
    series:[{name:'事件数',type:'bar',barMaxWidth:32,itemStyle:{color,borderRadius:[3,3,0,0]},data:values}]};
}
function trend(events,period) {
  const now = new Date(), hourly = period==='24h', count=hourly?24:7;
  const end = new Date(now);
  if (hourly) end.setMinutes(0,0,0); else end.setHours(0,0,0,0);
  const starts = Array.from({length:count},(_,i)=>{
    const d=new Date(end);
    if (hourly) d.setTime(end.getTime()-(count-1-i)*3600000);
    else d.setDate(end.getDate()-(count-1-i));
    return d.getTime()/1000;
  });
  const values=starts.map((s,i)=>events.filter(e=>e.ts>=s && e.ts<(starts[i+1]??now.getTime()/1000+1)).length);
  return barOption(starts.map(s=>(hourly?fmtHour:fmtDay).format(s*1000)),values,'#5eead4');
}

export function analysisPage(ctx) {
  const {root,fleet,esc,typeLabel,chart,signal}=ctx;
  const events = fleet.events;
  const devices = new Map(fleet.devices.map(d=>[d.iccid,d.name]));
  root.innerHTML=`<div class="analysis-shell">
    <div class="page-intro"><span class="kicker">EVENT ANALYSIS</span><h1>数据分析</h1><p>对照触发时间、峰值与判读结果，检索设备的历史事件。</p></div>
    <div class="analysis-charts">
      <section class="plot-card"><h2>事件类型分布</h2><div class="analysis-plot" id="types-plot" role="img" aria-label="事件类型分布饼图"></div><div id="type-key" class="type-key"></div></section>
      <section class="plot-card"><div class="row-title"><h2>事件趋势</h2><div class="switch-set" aria-label="趋势范围"><button aria-pressed="true" data-span="24h">24h</button><button aria-pressed="false" data-span="7d">7d</button></div></div><div class="analysis-plot" id="trend-plot" role="img"></div></section>
      <section class="plot-card"><h2>加速度峰值分布</h2><div class="analysis-plot" id="peak-plot" role="img"></div><span class="plot-unit">峰值区间 / mg</span></section>
    </div>
    <section class="log-card"><div class="row-title"><h2>事件检索</h2><span class="table-count" aria-live="polite"></span></div>
    <form class="filters"><label>设备<select name="device"><option value="">全部设备</option>${fleet.devices.map(d=>`<option value="${esc(d.iccid)}">${esc(d.name)}</option>`).join('')}</select></label>
    <label>事件类型<select name="etype"><option value="">所有类型</option>${types.map(t=>`<option value="${t}">${typeLabel(t)}</option>`).join('')}</select></label>
    <label>状态<select name="severity"><option value="">所有状态</option><option value="alert">告警</option><option value="normal">常规</option></select></label>
    <label>时间范围<select name="period"><option value="">全部记录</option><option value="1">近 24 小时</option><option value="7">近 7 天</option></select></label>
    <button type="reset" class="subtle-button">重置筛选</button></form>
    <div class="table-scroll" tabindex="0" role="region" aria-label="可横向滚动的事件表"><table class="events-table"><thead><tr>
    ${[['ts','触发时间'],['iccid','设备'],['etype','类型'],['peak','峰值 / mg'],['confidence','AI 置信度'],['severity','状态']].map(([key,label])=>`<th scope="col"><button type="button" data-sort="${key}">${label} <span aria-hidden="true"></span></button></th>`).join('')}
    <th scope="col">报告</th></tr></thead><tbody></tbody></table></div></section>
    </div>`;
  const counts=types.map(t=>events.filter(e=>e.etype===t).length);
  const typeKey=root.querySelector('#type-key');
  typeKey.innerHTML=types.map((t,i)=>`<span><i style="background:${palette[i]}"></i>${typeLabel(t)} <b>${counts[i]}</b></span>`).join('');
  chart(root.querySelector('#types-plot'),{color:palette,tooltip:{trigger:'item',renderMode:'richText'},series:[{type:'pie',radius:['55%','82%'],stillShowZeroSum:false,label:{show:false},itemStyle:{borderColor:'#101018',borderWidth:3},data:types.map((t,i)=>({name:typeLabel(t),value:counts[i]}))}],
    graphic:[{type:'text',left:'center',top:'center',style:{text:String(events.length),fill:'#eff2fc',font:'bold 24px monospace'}}]});
  const trendEl=root.querySelector('#trend-plot');
  const trends=chart(trendEl,trend(events,'24h'));
  trendEl.setAttribute('aria-label','最近 24 个小时分桶的事件数');
  const bins=[0,500,1000,1500];
  const peaks=bins.map((s,i)=>events.filter(e=>e.peak>=s && e.peak<(bins[i+1]??Infinity)).length);
  const peakEl=root.querySelector('#peak-plot');
  const labels=['<500','500–999','1k–1.5k','≥1.5k'];
  peakEl.setAttribute('aria-label',labels.map((l,i)=>l+' mg 有 '+peaks[i]+' 条').join('，'));
  chart(peakEl,barOption(labels,peaks,'#96a5ff'));
  let sort='ts', direction=-1;
  const form=root.querySelector('form');
  function drawTable() {
    const query=new FormData(form);
    const since=query.get('period') ? Date.now()/1000-Number(query.get('period'))*DAY : -Infinity;
    const rows=events.filter(e=>e.ts>=since && (!query.get('device')||query.get('device')===e.iccid) &&
      (!query.get('etype')||query.get('etype')===e.etype) && (!query.get('severity')||query.get('severity')===e.severity));
    const sortValue=e=>sort==='iccid'?(devices.get(e.iccid)||e.iccid):sort==='etype'?typeLabel(e.etype):e[sort];
    rows.sort((a,b)=>{
      const av=sortValue(a),bv=sortValue(b);
      return direction*(['ts','peak','confidence'].includes(sort)?Number(av)-Number(bv):String(av).localeCompare(String(bv),'zh-CN'));
    });
    for(const btn of root.querySelectorAll('[data-sort]')) {
      const on=btn.dataset.sort===sort;
      btn.parentElement.setAttribute('aria-sort',on?(direction===1?'ascending':'descending'):'none');
      btn.lastElementChild.textContent=on?(direction===1?'↑':'↓'):'↕';
    }
    root.querySelector('.table-count').textContent=`匹配 ${rows.length} / 最近 ${events.length} 条记录`;
    root.querySelector('tbody').innerHTML=rows.map(e=>`<tr data-event="${esc(e.id)}">
      <td class="num">${esc(ctx.formatTime(e.ts))}</td><td>${esc(devices.get(e.iccid)||e.iccid)}</td>
      <td>${esc(typeLabel(e.etype))}</td><td class="num">${Number(e.peak).toFixed(1)}</td><td class="num">${Math.round(e.confidence*100)}%</td>
      <td><span class="event-status ${e.severity==='alert'?'alarm':''}">${e.severity==='alert'?'告警':'常规'}</span></td>
      <td><button type="button" class="text-button" aria-label="查看事件 ${esc(e.id)} 的诊断报告">查看 ↗</button></td></tr>`).join('')||
      '<tr><td colspan="7" class="empty">没有符合筛选条件的事件</td></tr>';
  }
  form.addEventListener('change',drawTable,{signal});
  form.addEventListener('reset',()=>requestAnimationFrame(()=>{if(!signal.aborted) drawTable();}),{signal});
  root.addEventListener('click',e=>{
    const range=e.target.closest('[data-span]');
    if(range) {
      root.querySelectorAll('[data-span]').forEach(b=>b.setAttribute('aria-pressed',String(b===range)));
      trends.update(trend(events,range.dataset.span));
      trendEl.setAttribute('aria-label',range.dataset.span==='24h'?'最近 24 个小时分桶的事件数':'最近 7 个自然日的事件数');
    }
    const header=e.target.closest('[data-sort]');
    if(header) {
      direction=sort===header.dataset.sort?-direction:1;
      sort=header.dataset.sort;
      drawTable();
    }
    const row=e.target.closest('[data-event]');
    if(row) ctx.report(row.dataset.event);
  },{signal});
  drawTable();
}
