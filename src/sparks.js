import {RNG} from './rng.js?v=20261231-yuping';

// 字形只用于采样，屏幕上的每颗火星均由粒子管线渲染。
const masks=new Map();
function sample(text){
  if(masks.has(text))return masks.get(text);
  const canvas=document.createElement('canvas');
  canvas.width=600;
  canvas.height=240;
  const c=canvas.getContext('2d');
  c.textAlign='center';
  c.font='bold 220px Arial';
  c.fillText(text,300,199);
  const data=c.getImageData(0,0,600,240).data,points=[];
  const rng=new RNG(701+Number(text));
  for(let y=0;y<240;y+=3)for(let x=0;x<600;x+=3){
    if(data[4*(600*y+x)+3]<90)continue;
    const dust=rng.next()<.24?14:2;
    points.push([(x-300+rng.jitter(dust))/160,(119-y+rng.jitter(dust))/160,
      rng.next(),rng.jitter(1),rng.jitter(1)]);
  }
  masks.set(text,points);
  return points;
}

export function addSparks(sys,n,aspect){
  if(!sys.glyph)return n;
  const {text,time}=sys.glyph;
  const year=text==='2027', age=year?time*.43:time;
  const size=year?Math.min(.29,aspect*.37):Math.min(.58,aspect*.95);
  const expand=1-Math.pow(1-Math.min(1,age*4.5),3);
  const scatter=year?0:Math.max(0,(age-.76)*4)**2;
  const out=sys.render;
  const points=sample(text);
  // 大量烟花同时绽放时优先保留完整字形。
  n=Math.min(n,Math.max(0,sys.capacity-points.length));
  for(const [x,y,a,b,d] of points){
    if(n>=sys.capacity)break;
    const i=n++*7;
    const shimmer=.5+.5*Math.sin(45*b+time*(9+a*17));
    const spread=scatter*.26+.006*Math.sin(time*5+b*9);
    out[i]=size*(x*expand+b*spread);
    out[i+1]=(year?.44:.21)+size*(y*expand+d*spread-.16*scatter);
    out[i+2]=(.004+a**4*.014)*Math.min(1,aspect+.32);
    out[i+3]=1;
    out[i+4]=.26+a*.39;
    out[i+5]=.035+a**4*.29;
    out[i+6]=(.14+shimmer**3*.83)*(1-scatter)*(.1+.9*expand);
  }
  return n;
}
