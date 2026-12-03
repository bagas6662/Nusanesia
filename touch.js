function streetTouch(canvas, api){
  let waypoints=[],goal=null,command=null,pressed=null;
  const marker=document.querySelector('#walkMarker');
  function cancel(){waypoints=[];goal=null;command=null;marker.hidden=true;}
  function choose(x,y){
    cancel();
    if(!api.canWalk())return;
    let hit=null,best=Infinity;
    for(const obj of api.objects()){
      const foot=api.screen(obj.point,0),top=api.screen(obj.point,obj.height);
      const dx=x-foot.x,dy=y-Math.max(Math.min(y,Math.max(foot.y,top.y)),Math.min(foot.y,top.y));
      const distance=Math.hypot(dx,dy);
      if(distance<18&&distance<best){best=distance;hit=obj;}
    }
    const point=hit?hit.point:api.ground(x,y);
    if(!hit&&!api.valid(point)){api.status('Titik ini terhalang. Ketuk jalan atau pintu masuk.');return;}
    const path=streetRoute(api.player(),point,api.clear,hit?hit.reach:.22);
    if(!path){api.status('Jalur tertutup. Pilih titik lain atau buka pintu terlebih dahulu.');return;}
    command=hit;goal=path.at(-1)||point;waypoints=path;
    if(hit)api.status(hit.label);
    marker.hidden=false;api.interrupt();
  }
  canvas.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0){pressed={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener('pointercancel',()=>{pressed=null;});
  canvas.addEventListener('pointerup',e=>{
    if(!pressed||pressed.id!==e.pointerId)return;
    const p=pressed;pressed=null;if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>12)return;
    const rect=canvas.getBoundingClientRect();choose(e.clientX-rect.left,e.clientY-rect.top);canvas.focus({preventScroll:true});
  });
  function step(speed){
    if(!goal)return false;
    const player=api.player();let remaining=speed;
    while(waypoints.length&&remaining>0){
      const next=waypoints[0],dx=next.x-player.x,dy=next.y-player.y,d=Math.hypot(dx,dy);
      if(d<.06){waypoints.shift();continue;}
      const amount=Math.min(remaining,d),x=player.x,y=player.y;
      api.move(dx/d*amount,dy/d*amount);
      if(Math.hypot(player.x-x,player.y-y)<amount*.45){cancel();api.status('Jalur berubah. Ketuk tujuan kembali.');return false;}
      remaining-=amount;if(amount>=d)waypoints.shift();
    }
    if(!waypoints.length){const obj=command;cancel();if(obj){if(Math.hypot(player.x-obj.point.x,player.y-obj.point.y)<=obj.reach+.2)obj.use();else api.status('Sasaran sudah berpindah.');}}
    return true;
  }
  function paint(){if(!goal)return;const p=api.screen(goal,.04);marker.style.transform='translate('+p.x+'px,'+p.y+'px)';}
  return {cancel,step,paint,walking:()=>!!goal};
}
