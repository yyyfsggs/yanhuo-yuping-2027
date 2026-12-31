import { RNG } from './rng.js?v=20261231-yuping';
import { emitBurst, PALETTES, burstHeight } from './effects.js?v=20261231-yuping';

export const SHOW_DURATION = 15.2;

const TAU_SHOW = Math.PI * 2;

const colors=['gold','ice','rose','violet','silver','ruby','pink','blue'];
const shapes=['peony','willow','ring','flower','star','spiral','peony'];

export class FireworkDirector {
  constructor(sys,seed=Math.floor(Math.random()*4294967296)){
    this.sys=sys;
    this.plan=new RNG(seed);
    this.aspect=16/9;
    this.recent=[];
    this.reset();
  }

  // 按屏幕归一化坐标排布。避开最近两发和中央读字区域。
  pickShot(side=0){
    const r=this.plan;
    let x,y;
    for(let attempt=0;attempt<18;attempt++){
      const high=!side && r.next()<.23;
      x=high?r.range(-.82,.82):(side||r.sign())*r.range(.55,.96);
      y=high?r.range(.73,.92):r.range(.015,.77);
      if(this.recent.every(p=>Math.hypot(x-p.x,y-p.y)>.35))break;
    }
    let type=r.pick(shapes);
    if(type===this.recent.at(-1)?.type) type=r.pick(shapes.filter(t=>t!==type));
    const pal=r.pick(colors.filter(p=>p!==this.recent.at(-1)?.pal));
    this.recent.push({x,y,type,pal});
    if(this.recent.length>2)this.recent.shift();
    const size=r.range(.52,.98)*(y>.72?.76:1);
    return {x,y,type,pal,speed:size,count:Math.floor(180+size*255),
      flight:r.range(.54,.96),gravity:r.range(.18,.36),tiltX:r.range(.15,1.08),
      crackle:r.next()<.32,corePal:r.pick(colors),petals:r.int(5,8)};
  }

  reset(){
    this.rng=new RNG(this.plan.int(1,0x7fffffff));
    this.time=0;
    this.next=0;
    this.rockets=[];
    this.shots=[];
    for(let t=.97;t<SHOW_DURATION-.04;){
      const shot=this.pickShot();
      this.shots.push({...shot,t});
      if(this.plan.next()<.22 && t<SHOW_DURATION-.32){
        this.shots.push({...this.pickShot(-Math.sign(shot.x)),t:t+this.plan.range(.04,.27)});
      }
      t+=this.plan.range(.34,.86);
    }
    this.shots.sort((a,b)=>(a.t-a.flight)-(b.t-b.flight));
  }

  tick(){ this.fireNow(this.pickShot()); }

  salute(){
    for(const side of [-1,1]){
      this.fireNow({...this.pickShot(side),speed:1.05,count:480});
    }
    this.fireNow({...this.pickShot(),x:this.plan.jitter(.24),y:.86,type:'peony',pal:'gold'});
  }

  // 软循环：时间线从头开始，但保留上一轮尚未散尽的粒子
  loop() {
    this.reset();
  }

  setAspect(aspect) {
    if (aspect > 0) this.aspect = aspect;
  }

  // 立即在指定位置按配方放一发（不经过火箭升空），用于最后 3 秒滴答与零点礼花
  fireNow(def) {
    emitBurst(this.sys, this.rng, def, this.aspect);
  }

  // 停止时间线：清空在途火箭并停止后续发射；已有粒子继续由 ParticleSystem 演化
  clearTimeline() {
    this.rockets = [];
    this.next = this.shots.length;
  }

  _startRocket(shot) {
    const aspect = this.aspect;
    const tx = shot.x * aspect * 0.86;
    const ty = burstHeight(shot.y,aspect);
    const flight = shot.flight ?? 0.75;
    const lx = aspect<1 ? Math.sign(tx)*aspect*this.rng.range(.74,.96) : tx * this.rng.range(.65,1.09) + this.rng.jitter(.06);
    const ly = -.32;

    const pal = PALETTES[shot.pal] || PALETTES.magenta;
    const c = pal[0];
    const j = 0.9 + 0.2 * this.rng.next();

    this.rockets.push({
      shot,
      t0: shot.t - flight,
      t1: shot.t,
      lx,
      ly,
      tx,
      ty,
      flight,
      color: [
        Math.min(1, c[0] * j + 0.15),
        Math.min(1, c[1] * j + 0.15),
        Math.min(1, c[2] * j + 0.15),
      ],
      acc: 0,
    });
  }

  update(dt, aspect) {
    if (aspect > 0) this.aspect = aspect;
    this.time += dt;

    const shots = this.shots;
    while (this.next < shots.length) {
      const s = shots[this.next];
      const flight = s.flight ?? 0.75;
      if (s.t - flight > this.time) break;
      this._startRocket(s);
      this.next++;
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      const p = (this.time - r.t0) / (r.t1 - r.t0);
      if (p >= 1) {
        emitBurst(this.sys, this.rng, r.shot, this.aspect);
        this.rockets.splice(i, 1);
      } else if (p >= 0) {
        this._emitTrail(r, p, dt);
      }
    }
  }

  _emitTrail(r, p, dt) {
    const sys = this.sys;
    const rng = this.rng;
    const q = 1 - p;
    const x = r.lx + (r.tx - r.lx) * p;
    const y = r.ly + (r.ty - r.ly) * (1 - q * q);
    const vx = (r.tx - r.lx) / r.flight;
    const vy = ((r.ty - r.ly) * 2 * q) / r.flight;

    r.acc += 150 * dt;
    const mixW = 0.45;
    const cr = r.color[0] + (1 - r.color[0]) * mixW;
    const cg = r.color[1] + (1 - r.color[1]) * mixW;
    const cb = r.color[2] + (1 - r.color[2]) * mixW;

    while (r.acc >= 1) {
      r.acc -= 1;
      sys.spawn({
        x: x + rng.jitter(0.006),
        y: y + rng.jitter(0.006),
        z: rng.jitter(0.02),
        vx: -vx * 0.06 + rng.jitter(0.05),
        vy: -vy * 0.05 + rng.jitter(0.05) - 0.05,
        vz: 0,
        life: rng.range(0.25, 0.6),
        size: rng.range(0.005, 0.012),
        r: cr,
        g: cg,
        b: cb,
        gravity: 0.25,
        drag: 2.6,
        flicker: rng.range(0.2, 0.7),
        flickFreq: rng.range(30, 55),
        phase: rng.range(0, TAU_SHOW),
        white: 0.35,
      });
    }

    // 火箭头
    sys.spawn({
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.08,
      size: rng.range(0.017, 0.025),
      r: 1,
      g: 0.9 + 0.1 * r.color[1],
      b: 0.95,
      gravity: 0,
      drag: 0,
      flicker: 0,
      white: 0.7,
    });
  }
}
