// 入口：2027 跨年倒计时 + WebGL 粒子烟花
// 阶段：wait（距零点 >3s，显示天/时/分/秒）→ final（最后 3 秒：大数字 3→1 + 每秒一发烟花）
//       → celebrate（0 点后：显示「2027 / 新年快乐 / 新年快乐」，并播放完整烟花秀）
// URL 参数（预览/调试用）：
//   ?preview=2.5    以“距零点 2.5 秒”开始倒计时（可为负数，表示零点之后）
//   ?preview=93785  以“1 天 2 时 3 分 5 秒”开始
//   ?paused=1       冻结倒计时与烟花（单帧渲染，用于截图）
//   ?showT=6.5      背景烟花秀时间线快进到 6.5 秒
//   ?hud=0          隐藏顶部标题与全屏按钮
import { greetings } from './wishes.js?v=20261231-yuping';
import { createPlaylist } from './playlist.js?v=20261231-yuping';
import { ParticleSystem } from './particles.js?v=20261231-yuping';
import { FireworkDirector, SHOW_DURATION } from './show.js?v=20261231-yuping';
import { FireworksRenderer } from './renderer.js?v=20261231-yuping';
import {
  TARGET_MS,
  FINAL_COUNTDOWN_SECONDS,
  FINAL_COUNTDOWN_MS,
  splitRemaining,
  bigCountdownNumber,
  pad2,
} from './countdown.js?v=20261231-yuping';

const canvas = document.getElementById('gl');
const errorBox = document.getElementById('error');
const errorDetail = document.getElementById('errorDetail');

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function showError(message) {
  const msg = String(message || '未知错误');
  if (errorBox) errorBox.hidden = false;
  if (errorDetail) errorDetail.textContent = msg;
  document.documentElement.dataset.error = msg;
  console.error('[countdown]', msg);
}

// ---------- URL 参数 ----------
const params = new URLSearchParams(location.search);
const demo=params.has('demo');
const previewRaw = demo ? FINAL_COUNTDOWN_SECONDS : parseFloat(params.get('preview'));
const hasPreview = Number.isFinite(previewRaw);
const preview = document.getElementById('preview');
if (hasPreview) {
  preview.href = location.href.split('?')[0];
  preview.lastChild.textContent = '返回实时倒计时';
}
const frozen = params.get('paused') === '1';
const showTParam = parseFloat(params.get('showT'));
const hasShowT = Number.isFinite(showTParam);
const warmParam = parseFloat(params.get('warm'));
if (params.get('hud') === '0') document.body.classList.add('nohud');

// 加载时的“剩余毫秒”：真实模式取系统时钟，预览模式取 ?preview=N（秒）
const startRemaining = hasPreview ? previewRaw * 1000 : TARGET_MS - Date.now();
let previewPerfStart = performance.now();
let inlineDemo = false;
let demoBeforeMidnight = Date.now() < TARGET_MS;

function computeRemaining() {
  if (inlineDemo) return FINAL_COUNTDOWN_MS - (performance.now() - previewPerfStart);
  if (frozen) return startRemaining;
  if (hasPreview) return startRemaining - (performance.now() - previewPerfStart);
  return TARGET_MS - Date.now();
}

function phaseFor(remaining) {
  if (remaining > FINAL_COUNTDOWN_MS) return 'wait';
  if (remaining > 0) return 'final';
  return 'celebrate';
}

function init(gl) {
  const sys = new ParticleSystem(80000);
  const director = new FireworkDirector(sys);
  const renderer = new FireworksRenderer(gl, canvas, sys);

  const ui = {
    fsBtn: document.getElementById('btnFullscreen'),
    phases: {
      wait: document.getElementById('phaseWait'),
      final: document.getElementById('phaseFinal'),
      celebrate: document.getElementById('phaseCelebrate'),
    },
    days: document.getElementById('cdDays'),
    hours: document.getElementById('cdHours'),
    minutes: document.getElementById('cdMinutes'),
    seconds: document.getElementById('cdSeconds'),
    finalNumber: document.getElementById('finalNumber'),
  };

  let aspect = 16 / 9;
  let last = performance.now();
  let frameCount = 0;
  let phase = 'init';
  let lastTickNumber = null;
  let needsRender = true;

  const center = greetings.find(g=>g.id===34);
  ui.phases.celebrate.querySelectorAll('p').forEach((el,i)=>el.textContent=center.lines[i]);
  const wishLife=4.55, gap=1.56;
  const shots=greetings.filter(g=>g!==center).map(({id,lines},i)=>{
    const el=document.createElement('span');
    el.className='wish';
    el.dataset.plan=id;
    el.textContent=lines.join('\n');
    el.hidden=true;
    ui.phases.celebrate.before(el);
    return {el,start:3.6+i*gap,chars:Math.max(...lines.map(l=>l.length)),
      color:[[1,.62,.24],[.44,.76,1],[1,.38,.48]][i%3]};
  });
  const wishEnd=shots.at(-1).start+wishLife;
  function placeWishes(){
    const recent=[];
    const flip=Math.random()<.5;
    shots.forEach((shot,i)=>{
      const options=[0,1,2,3].filter(k=>!recent.includes(k));
      shot.zone=options[Math.floor(Math.random()*options.length)];
      recent.push(shot.zone);
      if(recent.length>2) recent.shift();
      shot.mobile=(flip?2-i%3:i%3);
      shot.u=Math.random();
      shot.v=Math.random();
      shot.spin=Math.random()*Math.PI;
      shot.petals=Math.floor(Math.random()*5)+4;
    });
  }
  placeWishes();
  function layoutWishes(){
    const compact=aspect<1.55;
    for(const shot of shots){
      const {el,chars,u,v,zone,mobile}=shot;
      const limit=zone<2 ? .31 : .48-Math.min(.218, .334/aspect);
      const em=Math.min(innerHeight*.025,innerWidth*(compact?.04:.016),
        innerWidth*(compact?.86:limit-.03)/chars);
      const margin=em*chars*.5/innerWidth+.014;
      const x=compact ? margin+(1-margin*2)*u
        : (zone%2 ? 1 : 0)+(zone%2 ? -1:1)*(margin+(limit-2*margin)*u);
      const y=compact ? [.104,.647,.788][mobile]+(v-.5)*.022
        : (zone<2?.212:.51)+(v-.5)*.16;
      shot.x=x; shot.y=y;
      el.style.cssText='left:'+x*100+'%;top:'+y*100+'%;font-size:'+em+'px';
    }
  }
  const burstLayer=document.createElement('canvas');
  burstLayer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  shots[0].el.before(burstLayer);
  const ctx=burstLayer.getContext('2d');
  function updateWishes(seconds){
    if(seconds<3.6 || seconds>wishEnd){
      if(!burstLayer.hidden){
        burstLayer.hidden=true;
        for(const shot of shots) shot.el.hidden=true;
      }
      return;
    }
    burstLayer.hidden=false;
    if(burstLayer.width!==canvas.width || burstLayer.height!==canvas.height){
      burstLayer.width=canvas.width;
      burstLayer.height=canvas.height;
    }
    const w=burstLayer.width,h=burstLayer.height;
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation='lighter';
    for(const shot of shots){
      const age=seconds-shot.start;
      const {el}=shot;
      const visible=age>=0 && age<wishLife;
      if(el.hidden===visible) el.hidden=!visible;
      if(!visible) continue;
      const open=1-Math.pow(1-clamp(age/.55,0,1),3);
      const fade=clamp((age-wishLife+.77)/.77,0,1);
      el.style.opacity=clamp((age-.12)*4,0,1)*(1-fade);
      el.style.transform='translate(-50%,-50%) translateY('+fade*9+'px) scale('
        +(.12+.88*open+.08*fade)+')';
      const size=Math.min(w*.25,h*.21);
      ctx.save();
      ctx.translate(shot.x*w,shot.y*h);
      ctx.strokeStyle='rgb('+shot.color.map(c=>Math.round(c*255)).join(',')+')';
      ctx.lineCap='round';
      for(let i=0;i<112;i++){
        const angle=i*2.39996+shot.spin;
        const speed=.32+.68*Math.sin(i*78.1+shot.spin)**2;
        const radius=.84+.16*Math.cos(angle*shot.petals);
        const dx=size*radius*speed*Math.cos(angle),dy=size*radius*speed*Math.sin(angle)*.72;
        const r=1-Math.exp(-age*2.9), tail=Math.max(0,r-.085*Math.exp(-age*1.8));
        const drop=size*.114*age*age;
        ctx.globalAlpha=Math.max(0,1-age/(1.3+speed*1.5))*(.62+.37*Math.cos(17*age+i));
        ctx.lineWidth=Math.max(1,size*.014*speed);
        ctx.beginPath();
        ctx.moveTo(dx*tail,dy*tail+drop*.94);
        ctx.lineTo(dx*r,dy*r+drop);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function resize() {
    const cw = Math.max(1, canvas.clientWidth || window.innerWidth || 1);
    const ch = Math.max(1, canvas.clientHeight || window.innerHeight || 1);

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = 4e6; // 约 400 万像素上限，移动端/4K 屏自动降采样
    if (cw * ch * dpr * dpr > budget) {
      dpr = Math.sqrt(budget / (cw * ch));
    }

    const w = Math.max(1, Math.round(cw * dpr));
    const h = Math.max(1, Math.round(ch * dpr));

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      renderer.resize(w, h);
    }
    aspect = w / h;
    layoutWishes();
    director.setAspect(aspect);

    if (frozen) needsRender = true;
  }

  window.addEventListener('resize', resize);
  resize();

  // 用固定步长把烟花秀时间线推进 seconds 秒（用于加载时的状态对齐 / 预览）
  function advanceShow(seconds) {
    if (!(seconds > 0)) return;
    const step = 1 / 60;
    let left = seconds;
    while (left > 1e-6) {
      const d = Math.min(step, left);
      director.update(d, aspect);
      sys.update(d);
      left -= d;
    }
  }

  // 阶段切换
  function setPhase(next) {
    if (phase === next) return;
    phase = next;

    for (const name of Object.keys(ui.phases)) {
      const el = ui.phases[name];
      if (el) el.classList.toggle('is-active', name === next);
    }

    if (next === 'final') {
      // 停止烟花秀时间线（只保留已有粒子继续飞散），改由每秒滴答触发
      director.clearTimeline();
      renderer.clearTrails();
      lastTickNumber = null;
    } else if (next === 'celebrate') {
      // 零点：立刻放一发大礼花，然后从 0s 开始完整烟花秀
      director.reset();
      director.setAspect(aspect);
      renderer.clearTrails();
      placeWishes();
      layoutWishes();
      director.salute();
    }

    const realtime = !hasPreview && !inlineDemo;
    preview.hidden = realtime && (next === 'final' || (next === 'wait' && computeRemaining()<FINAL_COUNTDOWN_MS+2000));
    preview.lastChild.textContent = !realtime ? '返回实时倒计时'
      : next === 'celebrate' ? '重播倒计时' : '开始倒数';
    document.documentElement.dataset.phase = next;
  }

  // ---------- 倒计时 UI ----------
  const textCache = { d: '', h: '', m: '', s: '' };
  function setNum(el, key, value) {
    if (el && textCache[key] !== value) {
      textCache[key] = value;
      el.textContent = value;
    }
  }

  function updateWaitUI(remaining) {
    const p = splitRemaining(remaining);
    setNum(ui.days, 'd', pad2(p.days));
    setNum(ui.hours, 'h', pad2(p.hours));
    setNum(ui.minutes, 'm', pad2(p.minutes));
    setNum(ui.seconds, 's', pad2(p.seconds));
  }

  function updateFinalUI(remaining) {
    const n = bigCountdownNumber(remaining);
    if (n === lastTickNumber) return;
    lastTickNumber = n;

    if (ui.finalNumber) {
      ui.finalNumber.textContent = String(n);
    }

    director.tick();
  }

  // ---------- 全屏 ----------
  let toggleFullscreen = null;
  function setupFullscreen() {
    const btn = ui.fsBtn;
    if (!btn) return;
    const rootEl = document.documentElement;
    if (typeof rootEl.requestFullscreen !== 'function') {
      btn.hidden = true;
      return;
    }
    const sync = () => {
      btn.title = btn.ariaLabel = document.fullscreenElement ? '退出全屏' : '全屏';
    };
    toggleFullscreen = () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        rootEl.requestFullscreen().catch(() => {});
      }
    };
    btn.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', sync);
    sync();
  }
  setupFullscreen();
  const sound = document.getElementById('sound');
  let context, track, playing, loading, playlist, enabled=false, mutedByUser=false;
  function prepareTrack(){
    return loading ??= fetch('./seaside.mp3').then(r=>r.arrayBuffer())
      .then(buf=>new OfflineAudioContext(2,1,48000).decodeAudioData(buf));
  }
  if (!frozen) prepareTrack().then(buffer=>{ track=buffer; }).catch(()=>{ loading=null; });
  function stopTrack(){
    if(playing) playing.stop();
    playing=null;
  }
  function syncTrack(remaining){
    if(!enabled || frozen || context.state!=='running') return;
    if(!starting) playlist.sync(remaining/1000);
    if(!track) return;
    // 跨年配乐固定以零点为基准：前奏从零点前 16 秒开始，画面倒数只控制最后的大数字。
    const elapsed=10-remaining/1000;
    const duration=Math.min(30,track.duration);
    if(elapsed < -6 || elapsed >= duration){
      if(playing) stopTrack();
      return;
    }
    if(playing && Math.abs(context.currentTime-playing.origin-elapsed)<.22) return;
    stopTrack();
    const src=context.createBufferSource();
    src.buffer=track;
    src.origin=context.currentTime-elapsed;
    const tail=context.createGain();
    src.connect(tail).connect(context.destination);
    const end=src.origin+duration;
    tail.gain.setValueAtTime(Math.min(1,(end-context.currentTime)/.4),Math.max(context.currentTime,end-.4));
    tail.gain.linearRampToValueAtTime(0,end);
    const offset=Math.max(0,elapsed);
    src.start(Math.max(context.currentTime,src.origin),offset,duration-offset);
    playing=src;
  }
  async function setSound(on){
    enabled=on;
    sound.textContent=on?'声音已开':'开启声音';
    sound.setAttribute('aria-pressed',String(on));
    if(!on){ stopTrack(); playlist?.pause(); return; }
    try{
      context ??= new AudioContext();
      playlist ??= createPlaylist(context,()=>{
        setSound(false);
        sound.textContent='重试声音';
      });
      const resume=context.resume();
      [track]=await Promise.all([prepareTrack(),resume]);
      syncTrack(computeRemaining());
    }catch{
      loading=null;
      setSound(false);
      sound.textContent='重试声音';
    }
  }
  sound.addEventListener('click',()=>{
    mutedByUser=enabled;
    setSound(!enabled);
  });
  document.addEventListener('visibilitychange',()=>syncTrack(computeRemaining()));
  setInterval(()=>{ if(document.hidden) syncTrack(computeRemaining()); },250);

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'f' || ev.key === 'F') {
      if (toggleFullscreen) toggleFullscreen();
    }
  });

  // ---------- HUD 自动淡出（4 秒无操作） ----------
  let idleTimer = 0;
  function pokeIdle() {
    document.body.classList.remove('idle');
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      document.body.classList.add('idle');
    }, 4000);
  }
  ['pointermove', 'pointerdown', 'touchstart', 'keydown'].forEach((name) => {
    window.addEventListener(name, pokeIdle, { passive: true });
  });
  pokeIdle();

  // ---------- WebGL 上下文丢失 ----------
  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    showError('WebGL 上下文丢失，请刷新页面重试。');
  });

  // ---------- 加载时根据当前剩余时间对齐阶段与烟花状态 ----------
  const initialRemaining = computeRemaining();
  const initialPhase = phaseFor(initialRemaining);
  setPhase(initialPhase);

  if (initialPhase === 'wait') {
    if (!hasShowT) advanceShow(1.86);
    if (hasShowT) {
      const t = ((showTParam % SHOW_DURATION) + SHOW_DURATION) % SHOW_DURATION;
      advanceShow(t);
    }
  } else if (initialPhase === 'celebrate') {
    // 零点之后才打开页面：直接快进到“自零点起”的烟花秀对应时刻
    const elapsed = -initialRemaining / 1000;
    advanceShow(elapsed % SHOW_DURATION);
  }

  // 预览用：让已有粒子额外演化 warm 秒（便于截到烟花绽放中的瞬间）
  if (Number.isFinite(warmParam) && warmParam > 0) {
    const step = 1 / 60;
    let left = Math.min(warmParam, 10);
    while (left > 1e-6) {
      const d = Math.min(step, left);
      sys.update(d);
      left -= d;
    }
  }

  previewPerfStart = performance.now();
  // 在同一页面中预演，保留全屏和 WebGL 上下文。
  function switchDemo(enabled) {
    stopTrack();
    inlineDemo = enabled;
    sys.reset();
    director.reset();
    renderer.clearTrails();
    phase = 'init';
    const real = TARGET_MS - Date.now();
    demoBeforeMidnight = real > 0;
    setPhase(enabled ? 'final' : phaseFor(real));
    if (phase === 'wait') advanceShow(1.86);
    if (phase === 'celebrate') advanceShow((-real / 1000) % SHOW_DURATION);
    previewPerfStart = performance.now();
    last = previewPerfStart;
    pokeIdle();
  }
  let starting=false;
  if (!hasPreview && !frozen) preview.addEventListener('click', async ev => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    if(starting) return;
    const real = TARGET_MS - Date.now();
    if (!inlineDemo && real > 0 && real <= FINAL_COUNTDOWN_MS+2000) return;
    if (!inlineDemo && !mutedByUser) {
      starting=true;
      await Promise.race([setSound(true),new Promise(resolve=>setTimeout(resolve,1500))]);
      starting=false;
      if(real>0 && TARGET_MS-Date.now()<=FINAL_COUNTDOWN_MS+2000) return;
    }
    switchDemo(!inlineDemo);
    syncTrack(computeRemaining());
    if (ev.detail) preview.blur();
  });
  // ---------- 主循环 ----------
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;

    let remaining = computeRemaining();
    const real = TARGET_MS - Date.now();
    const demoEnd = Math.max(wishEnd+1, (track?.duration ?? 30.38)-10) * 1000;
    if ((demo || inlineDemo) && (remaining < -demoEnd || (demoBeforeMidnight && real <= FINAL_COUNTDOWN_MS+1000))) {
      if (demo) {
        location.replace(preview.href);
        return;
      }
      switchDemo(false);
      remaining = computeRemaining();
    }
    const next = phaseFor(remaining);
    syncTrack(remaining);
    if (next !== phase) setPhase(next);
    updateWishes(-remaining/1000);
    if (next === 'wait') {
      if (!hasPreview && remaining<FINAL_COUNTDOWN_MS+2000) preview.hidden=true;
      updateWaitUI(remaining);
    } else if (next === 'final') {
      updateFinalUI(remaining);
    }

    if (next === 'final') {
      const time = lastTickNumber - remaining/1000;
      sys.glyph = {text:String(lastTickNumber), time:frozen && time<.01 ? .5 : time};
    } else if(next === 'celebrate'){
      sys.glyph = {text:'2027', time:frozen ? Math.max(1,-remaining/1000) : -remaining/1000};
    } else sys.glyph = null;

    if (!frozen) {
      if (phase === 'wait' || phase === 'celebrate') {
        director.update(dt, aspect);
        sys.update(dt);
        if (director.time >= SHOW_DURATION) director.loop(); // 软循环
      } else {
        // 最后 3 秒：不再推进烟花秀时间线，仅让粒子继续演化
        sys.update(dt);
      }
      renderer.render(dt, performance.now() / 1000);
      needsRender = false;
    } else if (needsRender) {
      renderer.render(0.0001, director.time);
      needsRender = false;
    }

    frameCount++;
    const root = document.documentElement;
    root.dataset.ready = '1';
    root.dataset.frames = String(frameCount);
    root.dataset.remaining = String(Math.round(remaining));
    root.dataset.showtime = director.time.toFixed(2);
    if (phase === 'final' && ui.finalNumber) {
      root.dataset.finalNumber = ui.finalNumber.textContent || '';
    } else {
      delete root.dataset.finalNumber;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

const gl = canvas
  ? canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
  : null;

if (!gl) {
  showError('当前浏览器或设备不支持 WebGL2（需要支持 WebGL2 的 Chrome / Edge / Firefox / Safari 15+）。');
} else {
  try {
    init(gl);
  } catch (err) {
    showError(err && err.message ? err.message : err);
  }
}
