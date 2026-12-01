const colors = ['#5eead4', '#9aaaff', '#fbd15b', '#fb859a', '#c3a8ff', '#57b5ef'];
const axes = ['X', 'Y', 'Z'];
export const getEcharts = () => import('./vendor/charts.min.js');

export function chartFactory(signal) {
  const pending = new Map();
  const handles = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) pending.get(target)?.();
    }
  });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    for (const handle of handles) handle.dispose();
  }, {once:true});

  return (element, initial) => {
    let option = initial, plot, disposed = false, started = false;
    const size = new ResizeObserver(() => {
      if (!element.clientWidth || !element.clientHeight) return;
      if (plot) plot.resize();
      else if (started) mount();
    });
    function paint() {
      if (!plot || !option) return;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const settings = {
        color: colors, textStyle: {color:'#b8bdcb',fontFamily:'system-ui, sans-serif'},
        animationDuration:300, animationDurationUpdate:250,
        ...option
      };
      if (settings.tooltip) settings.tooltip = {...settings.tooltip, confine:true};
      if (reduced) {
        settings.animation = false;
        settings.series = (settings.series || []).map(s => ({
          ...s, animation:false, ...(s.type === 'lines' ? {effect:{show:false}} : {}),
          ...(s.type === 'effectScatter' ? {type:'scatter'} : {})
        }));
      }
      plot.setOption(settings, {notMerge:true, lazyUpdate:false});
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change', paint);
    async function mount() {
      started = true;
      if (plot || disposed || !element.clientWidth || !element.clientHeight) return;
      try {
        const echarts = await getEcharts();
        if (plot || disposed || !element.isConnected || !element.clientWidth || !element.clientHeight) return;
        plot = echarts.init(element, null, {renderer:'canvas', devicePixelRatio:Math.min(devicePixelRatio,2)});
        observer.unobserve(element);
        pending.delete(element);
        paint();
      } catch (error) {
        if (!disposed) {
          element.textContent = '图表暂时无法显示';
          console.warn('Chart unavailable', error);
        }
      }
    }
    const handle = {
      update(next) { option = next; paint(); },
      dispose() {
        if (disposed) return;
        disposed = true;
        observer.unobserve(element);
        size.disconnect();
        motion.removeEventListener('change',paint);
        pending.delete(element);
        handles.delete(handle);
        plot?.dispose();
      }
    };
    if (signal.aborted) return handle;
    handles.add(handle);
    pending.set(element, mount);
    observer.observe(element);
    size.observe(element);
    return handle;
  };
}

const splitLine = {lineStyle:{color:'#282c37', type:'dashed'}};
const axisLabel = {color:'#a5abba',fontSize:10,hideOverlap:true};
const baseAxis = {type:'value',axisLabel,axisLine:{lineStyle:{color:'#444858'}},splitLine};
const legend = {top:0,textStyle:{color:'#c7cdd8',fontSize:10},itemWidth:12,itemHeight:3};
export function waveOption(data,{mode='time',start=0,trigger=false,frequency=20}={}) {
  const count = mode === 'angle' ? 3 : 6;
  const times = data.map((_,i) => +(start+i/frequency).toFixed(3));
  const series = Array.from({length:count},(_,c) => ({
    type:'line', name:axes[c%3]+(c<3?' 倾角':' 加速度'), yAxisIndex:c<3?0:1,
    showSymbol:false,lineStyle:{width:1.5},data:data.map((row,i)=>[times[i],row[c]]),
    ...(trigger && c===0 ? {
      markLine:{symbol:'none',label:{formatter:'触发',color:'#ffcd78',position:'insideEndBottom'},lineStyle:{color:'#ffcd78'},data:[{xAxis:0}]},
      markArea:{silent:true,itemStyle:{color:'rgba(251,191,36,.06)'},data:[[{xAxis:0},{xAxis:Math.max(0,...times)}]]}
    }:{})
  }));
  return {animation:false,legend,tooltip:{trigger:'axis',renderMode:'richText'},
    grid:{left:10,right:12,top:54,bottom:12,containLabel:true},
    xAxis:{...baseAxis,name:'s',nameGap:4,min:times[0],max:times.at(-1),splitLine:{show:false}},
    yAxis:[{...baseAxis,name:'°',scale:true},...(count===6?[{...baseAxis,name:'mg',splitLine:{show:false}}]:[])],series};
}

// Hann-windowed radix-2 FFT. Zero padding preserves every sample in a trigger recording.
function magnitudes(samples, frequency) {
  if (samples.length < 3) return [];
  const n = 2 ** Math.ceil(Math.log2(samples.length));
  const re = new Float64Array(n), im = new Float64Array(n);
  const mean = samples.reduce((a,b)=>a+b,0)/samples.length;
  let weight = 0;
  samples.forEach((v,i) => {
    const w = (1-Math.cos(2*Math.PI*i/(samples.length-1)))/2;
    re[i]=(v-mean)*w;
    weight+=w;
  });
  for (let i=1,j=0;i<n;i++) {
    let bit=n>>1;
    for (;j & bit;bit>>=1) j ^= bit;
    j ^= bit;
    if (i<j) [re[i],re[j]]=[re[j],re[i]];
  }
  for (let span=2;span<=n;span*=2) {
    for (let k=0;k<span/2;k++) {
      const angle=-2*Math.PI*k/span;
      const wr=Math.cos(angle), wi=Math.sin(angle);
      for (let a=k;a<n;a+=span) {
        const b=a+span/2, tr=wr*re[b]-wi*im[b], ti=wr*im[b]+wi*re[b];
        re[b]=re[a]-tr; im[b]=im[a]-ti; re[a]+=tr; im[a]+=ti;
      }
    }
  }
  return Array.from({length:n/2+1},(_,i)=>[+(i*frequency/n).toFixed(3),
    +(Math.hypot(re[i],im[i])*(i===0||i===n/2?1:2)/weight).toFixed(2)]);
}

export function spectrumOption(data,frequency=20) {
  return {animation:false,legend,tooltip:{trigger:'axis',renderMode:'richText'},
    grid:{left:12,right:24,top:52,bottom:12,containLabel:true},
    xAxis:{...baseAxis,name:'Hz',min:0,max:frequency/2},
    yAxis:{...baseAxis,name:'mg'},
    series:axes.map((axis,i)=>({name:axis+' 加速度',type:'line',showSymbol:false,lineStyle:{width:1.8},
      data:magnitudes(data.map(row=>row[i+3]),frequency)}))};
}
