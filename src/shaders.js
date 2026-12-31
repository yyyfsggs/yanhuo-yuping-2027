// GLSL ES 3.00 着色器源码
// 渲染管线：粒子(加法混合) -> 拖尾 FBO(指数衰减) -> 亮部提取 & 模糊 -> ACES 合成

export const QUAD_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const PARTICLE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec3 aColor;
layout(location = 3) in float aAlpha;
uniform float uAspect;
uniform float uPixelScale;
uniform float uMaxPointSize;
out vec3 vColor;
out float vAlpha;
void main() {
  gl_Position = vec4(aPos.x / uAspect, aPos.y, 0.0, 1.0);
  float size = aSize * uPixelScale;
  gl_PointSize = clamp(size, 1.0, uMaxPointSize);
  vColor = aColor;
  vAlpha = aAlpha;
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
out vec4 outColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(p, p);
  if (d2 > 1.0) discard;
  float glow = exp(-d2 * 3.2) * 0.55;
  float core = exp(-d2 * 14.0);
  float edge = 1.0 - smoothstep(0.72, 1.0, d2);
  float a = (core + glow) * edge * vAlpha;
  outColor = vec4(vColor * a, a);
}`;

export const TRAIL_FS = `#version 300 es
precision highp float;
uniform sampler2D uPrev;
uniform float uFade;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uPrev, vUv).rgb;
  outColor = vec4(c * uFade, 1.0);
}`;

export const BRIGHT_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform float uThreshold;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - uThreshold, 0.0) / max(l, 1e-4);
  outColor = vec4(c * k, 1.0);
}`;

export const BLUR_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  sum += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(sum, 1.0);
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom, uCoast;
uniform float uBloomStrength;
uniform float uExposure;
uniform vec2 uResolution;
uniform float uTime;
in vec2 vUv;
out vec4 outColor;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float sandNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main() {
  float depth = max(0., (.34-vUv.y)/.23);
  vec2 uv=vUv;
  float wave=1.;
  if(depth>0.){
    // 远岸到近岸逐渐拉宽波纹。
    vec2 p=vec2(vUv.x*uResolution.x/uResolution.y*49.,sqrt(depth)*265.);
    float t=uTime*1.5;
    float k=hash(vec2(floor(p.y),0.))*6.28;
    float ripple=sin(p.x*1.7+k+t)+.55*sin(4.*p.x-2.*t+k*3.)+.42*sin(p.y*4.+t);
    uv.x+=ripple*(.001+depth*.013);
    uv.y=min(.998,.34+depth*(.49+.19*ripple)+.009*ripple);
    wave=(.3+.68*smoothstep(-.4,1.6,ripple))*(1.-.56*depth);
  }
  vec3 base=texture(uCoast,vec2(uv.x,1.-uv.y)).rgb;
  vec3 scene=texture(uScene,uv).rgb;
  vec3 bloom=texture(uBloom,uv).rgb;
  vec3 fire=pow(aces((scene+bloom*uBloomStrength)*uExposure),vec3(.455));
  vec3 col=base+fire;
  if(depth>0.){
    float shore=.34+abs(uv.y-.34)*.087;
    vec3 lights=texture(uCoast,vec2(uv.x,1.-shore)).rgb;
    col=vec3(.009,.024,.065)+wave*(base*.44+fire*.84+lights*.87);
    if(vUv.y<.23){
      float x=vUv.x*uResolution.x/uResolution.y;
      float t=uTime;
      float arc=.071+.082*pow(vUv.x,1.7)+.009*sin(7.*x+.4);
      float phase=t*1.12+2.9*x+1.6*sandNoise(vec2(4.*x,.2*t));
      float tide=.022*sin(phase)+.006*sin(phase*2.+.8);
      float scallop=sandNoise(vec2(14.*x,.31*t))-.5;
      float edge=arc+tide+.025*scallop+.007*(sandNoise(vec2(56.*x,.5*t))-.5);
      float d=vUv.y-edge;
      vec2 q=vec2(x,vUv.y*2.6);
      float grit=hash(floor(vUv*uResolution));
      float ridges=sandNoise(q*vec2(50.,112.)+sandNoise(q*11.)*3.);
      float wet=smoothstep(-.056,-.013,vUv.y-arc-.018*(sandNoise(q*13.)-.5));
      vec3 sand=mix(vec3(.265,.213,.205),vec3(.07,.065,.096),wet);
      sand*=.7+.27*ridges+.45*(grit-.5)+.25*sandNoise(q*16.);
      float fleck=smoothstep(.76,.91,sandNoise(q*148.));
      sand+=fleck*(grit-.72)*.19;
      // 退浪后薄水层形成平滑的镜面，远灯在湿沙上拉成长条。
      float reflectedX=vUv.x+.003*(ridges-.5)+.001*grit;
      vec3 lamps=texture(uCoast,vec2(reflectedX,.658)).rgb;
      vec2 mirror=vec2(reflectedX,.78-vUv.y*2.+.02*ridges);
      vec3 glow=texture(uBloom,mirror).rgb;
      sand+=wet*(lamps*.29+vec3(.043,.061,.112)+.36*pow(aces(glow),vec3(.48)));
      col=mix(sand,col,smoothstep(-.001,.022,d));
      vec2 flow=vec2(x*48.+.33*sin(phase),d*143.+t*.42);
      float lace=sandNoise(flow+2.*sandNoise(flow*.49));
      float froth=.45*lace+.31*sandNoise(flow*3.7)+.15*grit+.09*sandNoise(flow*9.);
      float front=d+.005*(froth-.5);
      float foam=exp(-abs(front)*545.)*(.45+.53*lace)
        +smoothstep(.39,.68,froth)*exp(-abs(front-.006)*87.);
      float breaker=vUv.y-arc-.048+.012*sin(phase+.7)+.016*scallop+.01*(froth-.5);
      foam+=exp(-abs(breaker)*225.)*smoothstep(.27,.7,lace)*(.5+.44*cos(phase));
      col*=1.-.42*exp(-abs(front+.002)*480.);
      col=mix(col,vec3(.67,.74,.87)+.11*fire,clamp(foam*(.47+.63*froth),0.,.91));
    }
  }
  col*=1.-.22*smoothstep(.35,.72,length(vUv-.5));
  float g = (hash(vUv * uResolution + fract(uTime) * 37.0) - 0.5) * 0.012;
  col = clamp(col + g, 0.0, 1.0);
  outColor = vec4(col, 1.0);
}`;
