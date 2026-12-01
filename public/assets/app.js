import {loadFleet} from './data.js';
import {getEcharts,chartFactory,waveOption,spectrumOption} from './charts.js';
import {reportOpener} from './report.js';

const main=document.querySelector('#app');
const source=document.querySelector('#source');
const names={impact:'冲击',tilt:'倾斜',drop:'跌落',vibration:'持续振动'};
const time=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeLabel=t=>names[t]||'未分类';
const formatTime=seconds=>Number.isFinite(Number(seconds))?time.format(Number(seconds)*1000):'—';

function revealFactory(signal) {
  const seen=new WeakSet();
  const frames=new Set();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries) {
      if(!isIntersecting) continue;
      observer.unobserve(target);
      target.classList.add('in-view','is-visible');
      if(!target.dataset.count?.trim() || !Number.isFinite(Number(target.dataset.count))) continue;
      const end=Number(target.dataset.count);
      const decimals=String(end).split('.')[1]?.length||0;
      const start=performance.now();
      function animate(now) {
        if(signal.aborted) return;
        const t=motion.matches?1:Math.min(1,Math.max(0,(now-start)/750));
        target.textContent=(end*(1-(1-t)**3)).toFixed(decimals);
        if(t<1) {
          const id=requestAnimationFrame(next=>{frames.delete(id);animate(next);});
          frames.add(id);
        }
      }
      animate(start);
    }
  },{threshold:0.07});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    frames.forEach(cancelAnimationFrame);
  },{once:true});
  return scope=>{
    for(const el of scope.querySelectorAll('[data-reveal],[data-count]')) {
      if(!seen.has(el)) {seen.add(el);observer.observe(el);}
    }
  };
}

let life;
let snapshot;
let loadedAt=0;
async function route() {
  const path=(location.hash.slice(1)||'/').split('?')[0];
  life?.abort();
  life=new AbortController();
  const signal=life.signal;
  const root=document.createElement('div');
  main.replaceChildren(root);
  main.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
  const group=path.startsWith('/device/')?'/console':path;
  document.querySelectorAll('.site-nav a').forEach(a=>{
    if(a.hash==='#'+group) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  try {
    root.innerHTML='<p class="loading" role="status">正在读取监测平台…</p>';
    const routes={
      '/':['SENTINEL · 振动倾角监测',()=>import('./home.js'),'homePage'],
      '/console':['控制台 · SENTINEL',()=>import('./operations.js'),'consolePage'],
      '/analysis':['数据分析 · SENTINEL',()=>import('./analysis.js'),'analysisPage'],
      '/about':['关于我们 · SENTINEL',()=>import('./home.js'),'aboutPage']
    };
    const device=path.match(/^\/device\/([^/]+)$/);
    const entry=device?['设备详情 · SENTINEL',()=>import('./operations.js'),'devicePage']:routes[path];
    if(!entry) {
      document.title='页面未找到 · SENTINEL';
      root.innerHTML='<section class="not-found"><h1>页面未找到</h1><a class="text-button" href="#/">返回首页 ↗</a></section>';
      return;
    }
    document.title=entry[0];
    const refreshFleet=async()=>{
      const fresh=await loadFleet({signal});
      if(!signal.aborted) {
        snapshot=fresh;
        loadedAt=Date.now();
        source.hidden=false;
        source.textContent=fresh.demo?'DEMO DATA':'API 已连接';
        source.classList.toggle('demo',fresh.demo);
      }
      return fresh;
    };
    const [module,fleet]=await Promise.all([entry[1](),snapshot && Date.now()-loadedAt<15000?snapshot:refreshFleet()]);
    if(signal.aborted) return;
    const ctx={root,signal,fleet,refreshFleet,esc,typeLabel,formatTime,getEcharts,chart:chartFactory(signal),waveOption,spectrumOption,reveal:revealFactory(signal)};
    ctx.report=reportOpener(ctx);
    await module[entry[2]](ctx,device?decodeURIComponent(device[1]):undefined);
    if(!signal.aborted) ctx.reveal(root);
  } catch (error) {
    if(signal.aborted) return;
    root.innerHTML='<section class="not-found"><h1>页面加载失败</h1><button class="text-button" type="button">重新加载</button></section>';
    root.querySelector('button').addEventListener('click',route,{once:true});
    console.warn('Page unavailable',error);
  }
}
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault(); main.focus();});
window.addEventListener('hashchange',route);
route();
