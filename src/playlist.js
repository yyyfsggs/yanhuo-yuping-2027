// 每首歌保留自己的播放位置。只在换歌时同时播放两首。
export function createPlaylist(context, onError) {
  const songs = [
    ['外面的世界','./music/4.mp3'],
    ['葡萄成熟时','./music/2.mp3'],
    ['人间','./music/1.mp3'],
    ['传奇','./music/3.mp3']
  ];
  const bus=context.createGain();
  bus.gain.value=0;
  bus.connect(context.destination);
  const players=songs.map(([name,url])=>{
    const el=new Audio();
    el.preload='none';
    el.src=url;
    el.title=name;
    const gain=context.createGain();
    gain.gain.value=0;
    context.createMediaElementSource(el).connect(gain).connect(bus);
    return {el,gain};
  });
  let index=0, active=false, cutoff=Infinity, crossing=false;
  function play(player){
    if(player.el.paused) player.el.play().catch(err=>{
      if(active && err.name!=='AbortError') onError();
    });
  }
  function pause(){
    active=false;
    bus.gain.cancelScheduledValues(context.currentTime);
    bus.gain.setValueAtTime(0,context.currentTime);
    for(const {el} of players) if(!el.paused) el.pause();
  }
  function sync(remaining){
    const now=context.currentTime;
    if(remaining<=10 && remaining> -20){
      if(active) pause();
      return;
    }
    const stopAt=remaining>10 ? now+remaining-10 : Infinity;
    if(!active || cutoff!==stopAt && (!isFinite(cutoff) || !isFinite(stopAt) || Math.abs(cutoff-stopAt)>.18)){
      // 使用音频时钟预设淡出，即使切到后台也不会盖住倒数。
      cutoff=stopAt;
      const level=.58;
      const g=bus.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(active ? g.value : 0,now);
      const rise=Math.min(2.4,(stopAt-now)*.2);
      g.linearRampToValueAtTime(level*Math.min(1,(stopAt-now-rise)/5),now+rise);
      if(isFinite(stopAt)){
        if(stopAt-5>now+rise) g.setValueAtTime(level,stopAt-5);
        g.linearRampToValueAtTime(0,stopAt);
      }
      active=true;
    }
    let current=players[index];
    const next=players[(index+1)%players.length];
    const left=current.el.duration-current.el.currentTime;
    if(current.el.ended || left<=.01){
      current.el.pause();
      current.el.currentTime=0;
      current.gain.gain.value=0;
      index=(index+1)%players.length;
      current=next;
      crossing=false;
    }else if(left<3){
      crossing=true;
    }
    play(current);
    if(crossing){
      play(next);
      const angle=Math.max(0,1-left/3)*Math.PI/2;
      current.gain.gain.value=Math.cos(angle);
      next.gain.gain.value=Math.sin(angle);
    }else current.gain.gain.value=1;
  }
  return {sync,pause};
}
