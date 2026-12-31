import {addSparks} from './sparks.js?v=20261231-yuping';
import { coast } from './coast.js?v=20261231-yuping';
// 渲染管线：
//   1) 拖尾反馈：把上一帧场景乘以衰减系数写入当前 FBO
//   2) 粒子加法混合绘制（gl.POINTS）
//   3) 亮部提取 -> 半分辨率高斯模糊 ping-pong
//   4) 合成：场景 + Bloom -> ACES 色调映射 -> 暗角 -> Gamma -> 轻微噪点
import { createProgram, createTarget, deleteTarget, createQuad } from './gl.js?v=20261231-yuping';
import { QUAD_VS, PARTICLE_VS, PARTICLE_FS, TRAIL_FS, BRIGHT_FS, BLUR_FS, COMPOSITE_FS } from './shaders.js?v=20261231-yuping';

const PARTICLE_STRIDE_BYTES = 7 * 4;

export class FireworksRenderer {
  constructor(gl, canvas, sys) {
    this.gl = gl;
    this.canvas = canvas;
    this.sys = sys;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DITHER);

    const sizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    this.maxPointSize = Math.min(sizeRange && sizeRange[1] ? sizeRange[1] : 64, 1024);

    // HDR 目标：优先 RGBA16F，不支持则退回 RGBA8
    const floatExt =
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.hdr = !!floatExt;
    this.texel = this.hdr
      ? { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.LINEAR }
      : { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, filter: gl.LINEAR };

    this.trailProg = createProgram(gl, QUAD_VS, TRAIL_FS);
    this.particleProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
    this.brightProg = createProgram(gl, QUAD_VS, BRIGHT_FS);
    this.blurProg = createProgram(gl, QUAD_VS, BLUR_FS);
    this.compositeProg = createProgram(gl, QUAD_VS, COMPOSITE_FS);

    this.quad = createQuad(gl);

    // 粒子 VAO / VBO：容量固定，逐帧 bufferSubData
    this.particleVao = gl.createVertexArray();
    this.particleVbo = gl.createBuffer();
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, sys.capacity * PARTICLE_STRIDE_BYTES, gl.DYNAMIC_DRAW);

    const stride = PARTICLE_STRIDE_BYTES;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.sky = gl.createTexture();
    this.width = 0;
    this.height = 0;
    this.bloomWidth = 0;
    this.bloomHeight = 0;
    this.targets = [];
    this.trailA = null;
    this.trailB = null;
    this.bloomA = null;
    this.bloomB = null;
  }

  resize(w, h) {
    const gl = this.gl;
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));

    for (const t of this.targets) deleteTarget(gl, t);
    this.targets = [];

    
    this._bindTex(2,this.sky);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,coast(w,h));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    this.width = w;
    this.height = h;
    this.bloomWidth = Math.max(1, w >> 1);
    this.bloomHeight = Math.max(1, h >> 1);

    this.trailA = createTarget(gl, w, h, this.texel);
    this.trailB = createTarget(gl, w, h, this.texel);
    this.bloomA = createTarget(gl, this.bloomWidth, this.bloomHeight, this.texel);
    this.bloomB = createTarget(gl, this.bloomWidth, this.bloomHeight, this.texel);
    this.targets.push(this.trailA, this.trailB, this.bloomA, this.bloomB);

    this.clearTrails();
  }

  clearTrails() {
    const gl = this.gl;
    const prevTarget = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevColor = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    for (const t of this.targets) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.width, t.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevTarget);
    gl.clearColor(prevColor[0], prevColor[1], prevColor[2], prevColor[3]);
  }

  _drawQuad() {
    const gl = this.gl;
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _bindTex(unit, texture) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  render(dt, time) {
    const gl = this.gl;
    if (!this.trailA) return;
    const w = this.width;
    const h = this.height;
    const bw = this.bloomWidth;
    const bh = this.bloomHeight;

    const fade = Math.exp(-(this.sys.glyph ? 16 : 8) * Math.max(0, dt));
    const prev = this.trailA;
    const cur = this.trailB;

    // ---- 1. 拖尾衰减：prev -> cur ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.trailProg.program);
    this._bindTex(0, prev.texture);
    gl.uniform1i(this.trailProg.uniforms.uPrev, 0);
    gl.uniform1f(this.trailProg.uniforms.uFade, fade);
    this._drawQuad();

    // ---- 2. 粒子加法混合 ----
    const count=this.sys.writeRender();
    // 窄屏时保留中央文字的对比度，数字粒子不参与衰减。
    if (count) {
      const data=this.sys.render;
      for(let i=0;i<count*7;i+=7){
        const x=Math.abs(data[i]*h/w), y=data[i+1];
        const edge=w<h || (this.sys.glyph?.text==='2027' && w/h<1.55)
          ? Math.max(x/1.06, Math.abs(y-.22)/.42)
          : Math.max(x/.46, Math.abs(y-.22)/.42);
        if(edge<1) data[i+6]*=.006+.994*edge**10;
      }
    }
    const n = addSparks(this.sys,count,w/h);
    if (n > 0) {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.particleProg.program);
      gl.uniform1f(this.particleProg.uniforms.uAspect, w / h);
      gl.uniform1f(this.particleProg.uniforms.uPixelScale, h * 0.5);
      gl.uniform1f(this.particleProg.uniforms.uMaxPointSize, this.maxPointSize);

      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sys.render.subarray(0, n * 7));
      gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.disable(gl.BLEND);

    // ---- 3. 亮部提取（半分辨率） ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, bw, bh);
    gl.useProgram(this.brightProg.program);
    this._bindTex(0, cur.texture);
    gl.uniform1i(this.brightProg.uniforms.uScene, 0);
    gl.uniform1f(this.brightProg.uniforms.uThreshold, this.hdr ? 0.55 : 0.32);
    this._drawQuad();

    // ---- 4. 高斯模糊 ping-pong ----
    gl.useProgram(this.blurProg.program);
    gl.uniform1i(this.blurProg.uniforms.uTex, 0);
    const tap = (src, dst, dx, dy, scale) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, bw, bh);
      this._bindTex(0, src.texture);
      gl.uniform2f(this.blurProg.uniforms.uDir, (dx * scale) / bw, (dy * scale) / bh);
      this._drawQuad();
    };
    tap(this.bloomA, this.bloomB, 1, 0, 1);
    tap(this.bloomB, this.bloomA, 0, 1, 1);
    tap(this.bloomA, this.bloomB, 1, 0, 2);
    tap(this.bloomB, this.bloomA, 0, 1, 2);

    // ---- 5. 合成到屏幕 ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.compositeProg.program);
    this._bindTex(0, cur.texture);
    gl.uniform1i(this.compositeProg.uniforms.uScene, 0);
    this._bindTex(1, this.bloomA.texture);
    gl.uniform1i(this.compositeProg.uniforms.uBloom, 1);
    gl.uniform1f(this.compositeProg.uniforms.uBloomStrength, this.hdr ? 0.85 : 0.7);
    gl.uniform1f(this.compositeProg.uniforms.uExposure, 0.64);
    gl.uniform2f(this.compositeProg.uniforms.uResolution, w, h);
    this._bindTex(2,this.sky);
    gl.uniform1i(this.compositeProg.uniforms.uCoast,2);
    gl.uniform1f(this.compositeProg.uniforms.uTime, time);
    this._drawQuad();

    // 清理纹理单元绑定，避免下一帧 blur 阶段出现 feedback loop
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);

    // 交换拖尾目标
    this.trailA = cur;
    this.trailB = prev;
  }
}
