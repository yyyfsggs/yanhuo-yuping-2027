// 烟花效果：爆炸形状（球壳牡丹、圆环、垂柳）、白热闪光、金粉。
// 坐标为世界空间：y ∈ [-1, 1]，x ∈ [-aspect, aspect]（aspect = 宽/高）。

export const PALETTES = {
  gold:[[1,.37,.052],[1,.61,.17],[1,.24,.024]],
  ruby:[[1,.025,.115],[1,.11,.24],[1,.025,.31]],
  ice:[[.07,.48,1],[.12,.92,.92],[.26,.28,1]],
  magenta: [
    [1.0, 0.18, 0.62],
    [1.0, 0.32, 0.8],
    [0.95, 0.12, 0.55],
    [1.0, 0.45, 0.85],
  ],
  violet: [
    [0.72, 0.32, 1.0],
    [0.55, 0.25, 0.95],
    [0.85, 0.45, 1.0],
    [0.62, 0.35, 0.98],
  ],
  purple: [
    [0.62, 0.22, 0.9],
    [0.45, 0.18, 0.8],
    [0.78, 0.34, 0.95],
    [0.55, 0.28, 0.92],
  ],
  pink: [
    [1.0, 0.42, 0.72],
    [1.0, 0.55, 0.82],
    [0.98, 0.3, 0.65],
    [1.0, 0.65, 0.88],
  ],
  indigo: [
    [0.35, 0.3, 1.0],
    [0.28, 0.25, 0.92],
    [0.5, 0.38, 1.0],
    [0.4, 0.32, 0.96],
  ],
  blue: [
    [0.25, 0.55, 1.0],
    [0.35, 0.65, 1.0],
    [0.2, 0.45, 0.98],
    [0.45, 0.72, 1.0],
  ],
  rose: [
    [1.0, 0.28, 0.45],
    [1.0, 0.4, 0.55],
    [0.98, 0.2, 0.4],
    [1.0, 0.5, 0.65],
  ],
  silver: [
    [0.85, 0.88, 1.0],
    [0.95, 0.95, 1.0],
    [0.75, 0.8, 1.0],
    [1.0, 0.95, 0.9],
  ],
};

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 黄金角 ~2.39996

export function colorFor(rng, pal, variation = 0.12) {
  const c = pal[(rng.next() * pal.length) | 0] || pal[0];
  const j = 1 + (rng.next() * 2 - 1) * variation;
  return [
    Math.min(1.2, Math.max(0, c[0] * j)),
    Math.min(1.2, Math.max(0, c[1] * j)),
    Math.min(1.2, Math.max(0, c[2] * j)),
  ];
}

// 白热闪光：3 个不同寿命和大小的光斑叠加
export function emitFlash(sys, rng, x, y, pal) {
  const c = pal[0];
  for (let i = 0; i < 3; i++) {
    sys.spawn({
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.12 + i * 0.05,
      size: 0.047 + i * 0.039,
      r: 1,
      g: 0.86 + 0.14 * c[1],
      b: 0.9 + 0.1 * c[2],
      gravity: 0,
      drag: 0,
      flicker: 0,
      white: 1,
    });
  }
}

// 球壳牡丹，可叠加花蕊、金粉与闪烁（crackle）
export function emitPeony(sys, rng, def, x, y, pal) {
  const count = def.count || 1200;
  const speed = def.speed ?? 1.12;
  const rot = rng.next() * TAU;
  const jitterAngle = def.jitter ?? 0.035;
  const lifeMin = def.lifeMin ?? 1.5;
  const lifeMax = def.lifeMax ?? 2.6;
  const gravity = def.gravity ?? 0.55;
  const drag = def.drag ?? 1.55;
  const flickerRate = def.flicker ?? 0;
  const white = def.white ?? 0.45;
  const sizeMin = def.sizeMin ?? 0.011;
  const sizeMax = def.sizeMax ?? 0.021;
  const fill = def.fill ?? 0;
  const sizeScale = def.sizeScale ?? 1;
  const crackle = !!def.crackle;

  emitFlash(sys, rng, x, y, pal);

  for (let i = 0; i < count; i++) {
    const yy = 1 - 2 * ((i + 0.5) / count);
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * GOLDEN + rot;
    let dx = Math.cos(th) * rr + rng.jitter(jitterAngle);
    let dy = yy + rng.jitter(jitterAngle);
    let dz = Math.sin(th) * rr + rng.jitter(jitterAngle);
    const inv = 1 / (Math.hypot(dx, dy, dz) || 1);
    dx *= inv;
    dy *= inv;
    dz *= inv;

    const radial =
      fill > 0 && rng.next() < fill ? Math.sqrt(rng.next()) : 0.86 + 0.14 * rng.next();
    const v = speed * radial;
    const c = colorFor(rng, pal);
    const life = rng.range(lifeMin, lifeMax) * (0.82 + 0.18 * radial);

    let fl = 0;
    if (crackle && rng.next() < 0.55) fl = rng.range(0.55, 0.95);
    else if (flickerRate) fl = flickerRate * rng.next();

    sys.spawn({
      x,
      y,
      z: 0,
      vx: dx * v,
      vy: dy * v,
      vz: dz * v,
      life,
      size: rng.range(sizeMin, sizeMax) * sizeScale,
      r: c[0],
      g: c[1],
      b: c[2],
      gravity,
      drag,
      flicker: fl,
      flickFreq: rng.range(26, 48),
      phase: rng.range(0, TAU),
      white,
    });
  }

  // 花蕊：速度较低、偏白
  if (def.core !== false) {
    const cc = Math.floor(count * 0.12);
    const corePal = def.corePal ? PALETTES[def.corePal] || pal : pal;
    const coreScale = def.coreScale ?? 1;
    for (let i = 0; i < cc; i++) {
      const yy = 1 - 2 * ((i + 0.5) / cc);
      const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
      const th = i * GOLDEN + rot * 1.7;
      const v = speed * (0.28 + 0.28 * rng.next());
      const c = colorFor(rng, corePal, 0.05);
      sys.spawn({
        x,
        y,
        z: 0,
        vx: Math.cos(th) * rr * v + rng.jitter(0.03),
        vy: yy * v + rng.jitter(0.03),
        vz: Math.sin(th) * rr * v,
        life: rng.range(0.8, 1.4),
        size: rng.range(0.016, 0.03) * sizeScale * coreScale,
        r: c[0] * 1.1,
        g: c[1] * 1.1,
        b: c[2] * 1.1,
        gravity: gravity * 0.7,
        drag: drag * 1.25,
        flicker: 0,
        white: 0.85,
      });
    }
  }

  // 细腻闪烁金粉
  if (def.dust) {
    const dc = def.dust;
    for (let i = 0; i < dc; i++) {
      const th = rng.next() * TAU;
      const yy = rng.range(-1, 1);
      const rr = Math.sqrt(1 - yy * yy);
      const rad = Math.sqrt(rng.next());
      const v = speed * rad;
      const c = colorFor(rng, pal, 0.2);
      sys.spawn({
        x,
        y,
        z: 0,
        vx: Math.cos(th) * rr * v,
        vy: yy * v,
        vz: Math.sin(th) * rr * v,
        life: rng.range(1.6, 3.0),
        size: rng.range(0.008, 0.014),
        r: c[0],
        g: c[1],
        b: c[2],
        gravity: gravity * 0.5,
        drag: drag * 1.1,
        flicker: rng.range(0.5, 0.95),
        flickFreq: rng.range(30, 55),
        phase: rng.range(0, TAU),
        white: 0.5,
      });
    }
  }
}

// 倾斜圆环
export function emitRing(sys, rng, def, x, y, pal) {
  const count = def.count || 900;
  const speed = def.speed ?? 1.0;
  const tiltX = def.tiltX ?? rng.range(0.9, 1.35);
  const yaw = def.yaw ?? rng.range(-0.6, 0.6);
  const thickness = def.thickness ?? 0.05;
  const rot = rng.next() * TAU;
  const lifeMin = def.lifeMin ?? 1.5;
  const lifeMax = def.lifeMax ?? 2.5;
  const gravity = def.gravity ?? 0.5;
  const drag = def.drag ?? 1.5;
  const white = def.white ?? 0.45;

  const cx = Math.cos(tiltX);
  const sx = Math.sin(tiltX);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  emitFlash(sys, rng, x, y, pal);

  for (let i = 0; i < count; i++) {
    const th = ((i + 0.5) / count) * TAU + rot;
    const lx = Math.cos(th);
    const ly = Math.sin(th);
    const lz = rng.jitter(thickness);

    // 绕 X 轴再绕 Y 轴旋转
    const y1 = ly * cx - lz * sx;
    const z1 = ly * sx + lz * cx;
    const x2 = lx * cy + z1 * sy;
    const z2 = -lx * sy + z1 * cy;

    const v = speed * (0.92 + 0.08 * rng.next());
    const c = colorFor(rng, pal);
    sys.spawn({
      x,
      y,
      z: 0,
      vx: x2 * v,
      vy: y1 * v,
      vz: z2 * v,
      life: rng.range(lifeMin, lifeMax),
      size: rng.range(0.011, 0.02),
      r: c[0],
      g: c[1],
      b: c[2],
      gravity,
      drag,
      flicker: rng.next() < 0.2 ? rng.range(0.2, 0.5) : 0,
      flickFreq: rng.range(26, 48),
      phase: rng.range(0, TAU),
      white,
    });
  }

  // 环心小簇
  const cc = Math.floor(count * 0.18);
  for (let i = 0; i < cc; i++) {
    const yy = 1 - 2 * ((i + 0.5) / cc);
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * GOLDEN + rot;
    const v = speed * (0.16 + 0.2 * rng.next());
    const c = colorFor(rng, pal, 0.08);
    sys.spawn({
      x,
      y,
      z: 0,
      vx: Math.cos(th) * rr * v,
      vy: yy * v,
      vz: Math.sin(th) * rr * v,
      life: rng.range(0.9, 1.5),
      size: rng.range(0.016, 0.03),
      r: c[0] * 1.1,
      g: c[1] * 1.1,
      b: c[2] * 1.1,
      gravity: gravity * 0.7,
      drag: drag * 1.3,
      flicker: 0,
      white: 0.85,
    });
  }
}

// 垂柳：低阻尼、较高重力，粒子下垂并闪烁
export function emitWillow(sys, rng, def, x, y, pal) {
  const count = def.count || 700;
  const speed = def.speed ?? 0.95;
  const rot = rng.next() * TAU;
  const lifeMin = def.lifeMin ?? 2.4;
  const lifeMax = def.lifeMax ?? 3.6;

  emitFlash(sys, rng, x, y, pal);

  for (let i = 0; i < count; i++) {
    const yy = 1 - 2 * ((i + 0.5) / count);
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * GOLDEN + rot;
    let dx = Math.cos(th) * rr + rng.jitter(0.05);
    let dy = yy + rng.jitter(0.05);
    let dz = Math.sin(th) * rr + rng.jitter(0.05);
    const inv = 1 / (Math.hypot(dx, dy, dz) || 1);
    dx *= inv;
    dy *= inv;
    dz *= inv;

    const v = speed * (0.55 + 0.45 * rng.next());
    const c = colorFor(rng, pal);
    sys.spawn({
      x,
      y,
      z: 0,
      vx: dx * v,
      vy: dy * v,
      vz: dz * v,
      life: rng.range(lifeMin, lifeMax),
      size: rng.range(0.01, 0.018),
      r: c[0],
      g: c[1],
      b: c[2],
      gravity: 1.05,
      drag: 0.9,
      flicker: rng.range(0.15, 0.4),
      flickFreq: rng.range(26, 48),
      phase: rng.range(0, TAU),
      white: 0.3,
    });
  }

  // 花蕊
  const cc = Math.floor(count * 0.15);
  for (let i = 0; i < cc; i++) {
    const yy = 1 - 2 * ((i + 0.5) / cc);
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * GOLDEN + rot * 1.7;
    const v = speed * (0.3 + 0.3 * rng.next());
    const c = colorFor(rng, pal, 0.05);
    sys.spawn({
      x,
      y,
      z: 0,
      vx: Math.cos(th) * rr * v,
      vy: yy * v,
      vz: Math.sin(th) * rr * v,
      life: rng.range(1.0, 1.6),
      size: rng.range(0.016, 0.028),
      r: c[0] * 1.1,
      g: c[1] * 1.1,
      b: c[2] * 1.1,
      gravity: 0.75,
      drag: 1.2,
      flicker: 0,
      white: 0.85,
    });
  }
}

// 平面轮廓烟花：星芒、花瓣和三臂螺旋，使用与球形礼花相同的重力和余辉。
function emitPattern(sys,rng,def,x,y,pal){
  emitFlash(sys,rng,x,y,pal);
  const rot=rng.range(0,TAU);
  const accent=PALETTES[def.corePal]||pal;
  for(let i=0;i<def.count;i++){
    const u=i/def.count;
    let angle=u*TAU, radius;
    if(def.type==='spiral'){
      angle=u*TAU*1.32+i%3*TAU/3;
      radius=.09+.96*u;
    }else if(def.type==='star'){
      const k=angle*10/TAU, j=Math.floor(k), f=k-j;
      const a=j*TAU/10, b=a+TAU/10;
      const r=j%2?.46:1;
      const dx=Math.cos(a)*r*(1-f)+Math.cos(b)*(1.46-r)*f;
      const dy=Math.sin(a)*r*(1-f)+Math.sin(b)*(1.46-r)*f;
      radius=Math.hypot(dx,dy);
      angle=Math.atan2(dy,dx);
    }else{
      radius=.68+.3*Math.cos(angle*def.petals);
      if(i%4===0)radius*=.49;
    }
    angle+=rot+rng.jitter(.012);
    const speed=def.speed*(radius+rng.jitter(.025));
    const c=colorFor(rng,radius<.42?accent:pal);
    sys.spawn({x,y,z:0,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,vz:rng.jitter(.04),
      life:rng.range(1.12,2.04),size:rng.range(.009,.017),r:c[0],g:c[1],b:c[2],
      gravity:def.gravity*.76,drag:1.42,flicker:rng.range(.12,.52),
      flickFreq:rng.range(15,38),phase:rng.range(0,TAU),white:.16});
  }
}

// 统一入口：把规范化坐标（x,y ∈ [-1,1]）换算到世界空间后分发。
export function burstHeight(y,aspect) {
  return aspect<1 ? (y>.29 ? .61+(y-.29)*.42 : -.18+y*.44) : y*.86;
}

export function emitBurst(sys, rng, def, aspect) {
  def = {...def,speed:def.speed*Math.min(1,aspect*.82),sizeScale:.74,white:.18};
  const x = def.x * aspect * 0.86;
  const y = burstHeight(def.y,aspect);
  const pal = PALETTES[def.pal] || PALETTES.magenta;

  switch (def.type) {
    case 'star': case 'flower': case 'spiral':
      return emitPattern(sys,rng,def,x,y,pal);
    case 'ring':
      return emitRing(sys, rng, def, x, y, pal);
    case 'willow':
      return emitWillow(sys, rng, def, x, y, pal);
    default:
      return emitPeony(sys, rng, def, x, y, pal);
  }
}
