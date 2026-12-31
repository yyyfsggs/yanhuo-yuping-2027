import { RNG } from './rng.js?v=20261231-yuping';

// 只在尺寸变化时绘制一次，海面在合成着色器里对这张岸景做折射采样。
export function coast(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const c=canvas.getContext('2d'), rng=new RNG(2027);
  const rand=()=>rng.next(), H=720, W=w*H/h, sea=H*.66;
  c.scale(h/H,h/H);
  const sky=c.createLinearGradient(0,0,0,sea);
  ['#030618','#0a1232','#192650','#47447a','#d78289'].forEach((color,i)=>
    sky.addColorStop([0,.4,.72,.9,1][i],color));
  c.fillStyle=sky;
  c.fillRect(0,0,W,H);
  function haze(x,y,r,color,flatten=1){
    c.save();
    c.translate(x,y);
    c.scale(1,flatten);
    const g=c.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,color);
    g.addColorStop(1,'transparent');
    c.fillStyle=g;
    c.fillRect(-r,-r,r*2,r*2);
    c.restore();
  }
  function line(x,y,u,v,color,size=1){
    c.strokeStyle=color;
    c.lineWidth=size;
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function lamp(x,y,r,color='#ffbf70'){
    haze(x,y,r*6,color+'66');
    c.fillStyle=color;
    c.fillRect(x-r/2,y-r/2,r,r);
  }
  haze(W*.58,sea,W*.48,'#fd887673',.15);
  for(let i=0;i<120;i++){
    haze(rand()*W,sea-100*rand(),40+rand()*190,'#18173718',.05+rand()*.05);
  }
  for(let i=0;i<W*.94;i++){
    const x=rand()*W,y=rand()*sea*.92,r=rand()**5*1.35+.38;
    c.globalAlpha=.13+.6*rand();
    lamp(x,y,r,rand()<.65?'#c2dbff':'#fff2d5');
    if(r>1.68){
      line(x-4,y,x+4,y,'#fff9',.5);
      line(x,y-5,x,y+5,'#fff9',.5);
    }
  }
  c.globalAlpha=1;
  for(let k=0;k<3;k++){
    let rough=0;
    c.fillStyle=['#34345a','#1d2547','#0d1633'][k];
    for(let x=0;x<W;x++){
      rough=.96*rough+rng.jitter(.85);
      const edge=Math.abs(x/W-.5)*2;
      const y=(14+edge**2*53)*(1-.28*k)*(.78+.23*Math.sin(x*.032+k*4)+.15*Math.sin(x*.081))+rough;
      c.fillRect(x,sea-y,1.2,y+2);
    }
  }
  const scale=Math.min(1,W/640);
  // 沿岸高楼与窗灯
  for(let k=0;k<2;k++){
    for(let x=0;x<W;){
      const u=x/W,b=(4+rand()*16)*scale;
      const peak=Math.exp(-((u-.094)**2)/.004)+Math.exp(-((u-.88)**2)/.005);
      const a=(5+rand()*14+peak*(12+rand()**2*85))*scale*(1-k*.4);
      const y=sea-a;
      c.fillStyle=k?'#050b1e':'#101631';
      c.fillRect(x,y,b,a+1);
      c.fillStyle='#969bd166';c.fillRect(x,y,b,.8);
      if(a>48){
        line(x+b/2,y,x+b/2,y-9,'#151831');
        lamp(x+b/2,y-9,1.3,'#ff7366');
      }
      for(let j=x+2;j<x+b-1;j+=3)for(let z=y+3;z<sea;z+=4){
        if(rand()<.26){
          c.fillStyle=rng.pick(['#ffad6188','#ffdb9299','#738cc677','#b4dfff99']);
          c.fillRect(j,z,1.3,1.6);
        }
      }
      x+=b+rand()*3;
    }
  }
  c.save();
  c.translate(W*.222,sea-42*scale);
  c.scale(scale,scale);
  haze(0,0,64,'#ff986039');
  for(const r of [34,37,39]){
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);
    c.lineWidth=.7;c.strokeStyle='#ffd298cc';c.stroke();
  }
  for(let i=0;i<36;i++){
    c.rotate(Math.PI/18);
    line(0,0,0,-37,'#ffbf8466',.55);
    lamp(0,-38,2.1,'#ffdb99');
  }
  for(const x of [-17,17])line(0,0,x,44,'#ffd296',1.3);
  lamp(0,0,4);
  c.restore();
  for(let i=0;i<W*.68;i++){
    const x=rand()*W;
    if(Math.abs(x/W-.51)<.18 && rand()<.94)continue;
    lamp(x,sea-1-rand()**3*9,.5+rand()**4*2.2,rng.pick(['#ff934c','#ffe3a7','#ffb55d','#b9e4ff']));
  }
  return canvas;
}
