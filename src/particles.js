// 粒子系统：SoA（Structure of Arrays）Float32Array 存储，CPU 端半隐式欧拉积分。
// 每个粒子渲染属性：[x, y, size, r, g, b, alpha]（stride = 7 floats = 28 bytes）

export const RENDER_STRIDE = 7;

export class ParticleSystem {
  constructor(capacity = 80000) {
    this.capacity = capacity;

    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.r = new Float32Array(capacity);
    this.g = new Float32Array(capacity);
    this.b = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.flicker = new Float32Array(capacity);
    this.flickFreq = new Float32Array(capacity);
    this.phase = new Float32Array(capacity);
    this.white = new Float32Array(capacity);

    this.count = 0;
    this.render = new Float32Array(capacity * RENDER_STRIDE);
  }

  reset() {
    this.count = 0;
  }

  spawn(o) {
    const i = this.count;
    if (i >= this.capacity) return -1;
    this.count = i + 1;

    this.px[i] = o.x ?? 0;
    this.py[i] = o.y ?? 0;
    this.pz[i] = o.z ?? 0;
    this.vx[i] = o.vx ?? 0;
    this.vy[i] = o.vy ?? 0;
    this.vz[i] = o.vz ?? 0;
    this.age[i] = o.age ?? 0;
    this.life[i] = o.life ?? 1;
    this.size[i] = o.size ?? 0.015;
    this.r[i] = o.r ?? 1;
    this.g[i] = o.g ?? 1;
    this.b[i] = o.b ?? 1;
    this.gravity[i] = o.gravity ?? 0.55;
    this.drag[i] = o.drag ?? 1.6;
    this.flicker[i] = o.flicker ?? 0;
    this.flickFreq[i] = o.flickFreq ?? 34;
    this.phase[i] = o.phase ?? 0;
    this.white[i] = o.white ?? 0.35;
    return i;
  }

  _swapRemove(i) {
    const last = --this.count;
    if (i === last) return;

    this.px[i] = this.px[last];
    this.py[i] = this.py[last];
    this.pz[i] = this.pz[last];
    this.vx[i] = this.vx[last];
    this.vy[i] = this.vy[last];
    this.vz[i] = this.vz[last];
    this.age[i] = this.age[last];
    this.life[i] = this.life[last];
    this.size[i] = this.size[last];
    this.r[i] = this.r[last];
    this.g[i] = this.g[last];
    this.b[i] = this.b[last];
    this.gravity[i] = this.gravity[last];
    this.drag[i] = this.drag[last];
    this.flicker[i] = this.flicker[last];
    this.flickFreq[i] = this.flickFreq[last];
    this.phase[i] = this.phase[last];
    this.white[i] = this.white[last];
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      const age = this.age[i] + dt;
      if (age >= this.life[i]) {
        this._swapRemove(i);
        continue;
      }
      this.age[i] = age;

      const k = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= k;
      this.vy[i] *= k;
      this.vz[i] *= k;
      this.vy[i] -= this.gravity[i] * dt;

      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;

      // 出界剔除，回收容量
      if (
        this.py[i] < -1.45 ||
        this.py[i] > 1.6 ||
        this.px[i] < -4.6 ||
        this.px[i] > 4.6
      ) {
        this._swapRemove(i);
        continue;
      }
      i++;
    }
  }

  // 把模拟状态写成 GPU 顶点缓冲数据，返回活跃粒子数。
  writeRender() {
    const out = this.render;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const u = Math.min(1, this.age[i] / this.life[i]);
      let alpha = Math.pow(Math.max(0, 1 - u), 1.4);

      const fl = this.flicker[i];
      if (fl > 0) {
        const s = 0.5 + 0.5 * Math.sin(this.phase[i] + this.age[i] * this.flickFreq[i]);
        alpha *= 1 - fl + fl * s;
      }

      // 白热核心：刚诞生时偏白，随后回到本色
      const heat = this.white[i] * Math.max(0, 1 - u * 4);
      let cr = this.r[i];
      let cg = this.g[i];
      let cb = this.b[i];
      cr += (1 - cr) * heat;
      cg += (1 - cg) * heat;
      cb += (1 - cb) * heat;

      // 伪 3D：z 影响大小与亮度
      const depth = 1 / (1 - this.pz[i] * 0.18);
      const size = this.size[i] * (0.82 + 0.18 * (1 - u)) * depth;
      const bright = 1.15 * (0.8 + 0.2 * depth);

      const o = n * RENDER_STRIDE;
      out[o] = this.px[i] * depth;
      out[o + 1] = this.py[i] * depth;
      out[o + 2] = size;
      out[o + 3] = cr * bright;
      out[o + 4] = cg * bright;
      out[o + 5] = cb * bright;
      out[o + 6] = alpha;
      n++;
    }
    return n;
  }
}
