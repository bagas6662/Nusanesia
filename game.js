const gameWorld = (() => {
  let canvas=document.querySelector('#board'),ctx,renderStreet;
  const keys = new Set(), groups = new Map();
  const water = {x:226,y:111}, shelter = {x:212,y:71};
  const spawnPoints = {north:{x:214,y:79},south:{x:247,y:185},asia:{x:208,y:497},sunia:{x:117,y:-69}};
  const key = 'nusa.braga.v1';
  try{renderStreet=createStreet(canvas,braga,water,shelter);}catch(err){console.warn('Mode gambar ringan',err);const fresh=canvas.cloneNode();canvas.replaceWith(fresh);canvas=fresh;ctx=canvas.getContext('2d');}
  let second={x:218,y:91},nearEnemy;let pushCooldown=0,actionKind='',actionDuration=0,thinkIn=0,callCooldown=0;
  function bag(){
    document.querySelector('#supplies').textContent=(player.carKey?'Kunci sedan · ':'')+(player.hammer?'Palu · ':'')+'Papan × '+player.planks+' · Paku × '+player.nails;
    document.querySelector('#build').disabled=player.hp<=0;
    document.querySelector('#unbuild').disabled=player.hp<=0||!player.boards||!player.hammer;document.querySelector('#contents').textContent='Bekal × '+player.food+'   ·   Air × '+player.drinks+'   ·   Perban × '+player.bandages+'   ·   '+(player.bleeding?'Luka terbuka':'Luka stabil');document.querySelector('#eat').disabled=!player.food||player.hp<=0;document.querySelector('#drink').disabled=!player.drinks||player.hp<=0;document.querySelector('#dress').disabled=!player.bandages||!player.bleeding||player.hp<=0;}
  function timed(kind,seconds,text){if(action||player.hp<=0)return;touch.cancel();action=seconds;actionDuration=seconds;actionKind=kind;status(text);}
  document.querySelector('#eat').onclick=()=>{if(player.food)timed('eat',1.4,'Makan bekal…');};document.querySelector('#drink').onclick=()=>{if(player.drinks)timed('drink',1,'Sedang minum…');};
  document.querySelector('#dress').onclick=()=>{if(player.bandages&&player.bleeding)timed('dress',2.3,'Membalut luka…');};
  function backpack(){const panel=document.querySelector('#bag');panel.hidden=!panel.hidden;bag();}
  document.querySelector('#pack').onclick=backpack;
  document.querySelector('#journal').onclick=e=>{const note=document.querySelector('.task');note.hidden=!note.hidden;e.currentTarget.setAttribute('aria-expanded',String(!note.hidden));};
  function push(){if(!active||player.driving||player.hp<=0||action||pushCooldown||player.energy<8)return;player.energy-=8;pushCooldown=.9;const foe=nearEnemy;if(!foe){status('Dorongan tidak mengenai sasaran.');return;}const d=Math.hypot(foe.x-player.x,foe.y-player.y);if(d<2.4){move(foe,(foe.x-player.x)/(d||1)*1.2,(foe.y-player.y)/(d||1)*1.2);foe.stun=2;status('Terinfeksi terhuyung. Menjauh sekarang.');}else status('Dorongan tidak mengenai sasaran.');}
  document.querySelector('#push').onclick=push;
  function finish(){let report='';
    if(actionKind==='workbench'&&!player.workbenchLooted){
      player.workbenchLooted=true;player.carKey=true;player.hammer=true;player.planks+=4;player.nails+=8;
      report='Perkakas dan kunci sedan masuk ransel. Di dekat pintu, buka Ransel untuk memasang papan.';
    }
    if(actionKind==='build')report=refuge.install(player)?'Papan terpasang. Barikade '+player.boards+'/4.':'Pemasangan gagal. Bahan tetap di ransel.';
    if(actionKind==='unbuild'&&refuge.nearDoor(player)&&player.boards>0){
      player.boards--;player.planks++;player.boardWear=0;report='Satu papan kembali ke ransel.';
    }
    if(actionKind==='rest'){player.energy=Math.min(100,player.energy+28);report='Napas kembali teratur.';}
    if(actionKind==='eat'){player.food--;player.hunger=Math.max(0,player.hunger-35);}if(actionKind==='loot'){player.food+=2;player.bandages++;player.looted=true;}if(actionKind==='water'){player.bottle=true;player.drinks=Math.min(3,player.drinks+2);}if(actionKind==='deliver'){player.won=true;player.bandages++;}if(actionKind==='drink'){player.drinks--;player.thirst=Math.max(0,player.thirst-35);}if(actionKind==='dress'){player.bandages--;player.bleeding=false;}actionKind='';bag();status(report||hint());save();}
  let animation=0, player, enemy, active=false, last=0, saved=0, sprint=false, action=0, rainy=false, dark=false, storageOK=true;
  const status = msg => document.querySelector('#message').textContent=msg;
  function cells(x1,y1,x2,y2) {
    const result=[];
    for(let x=Math.floor(x1/40);x<=Math.floor(x2/40);x++)
      for(let y=Math.floor(y1/40);y<=Math.floor(y2/40);y++) result.push(x+','+y);
    return result;
  }
  for(const f of [...braga,...district]) {
    const xs=f.points.map(p=>p[0]), ys=f.points.map(p=>p[1]);
    for(const id of cells(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys))){
      if(!groups.has(id)) groups.set(id,[]);
      groups.get(id).push(f);
    }
  }
  function roadDistance(x,y,points){
    let nearest=Infinity;
    for(let i=1;i<points.length;i++){const [a,b]=points[i-1],[c,d]=points[i],dx=c-a,dy=d-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
      nearest=Math.min(nearest,Math.hypot(x-a-t*dx,y-b-t*dy));}
    return nearest;
  }
  function walkable(x,y,from,ignoreSedan=false){
    if(x<districtBounds.west||y<districtBounds.north||x>districtBounds.east||y>districtBounds.south)return false;
    if(!ignoreSedan&&sedan.occupies(player.car,x,y))return false;
    for(const [cx,cz] of [[228.2,119],[237,153]]){const dx=x-cx,dz=y-cz;if(Math.abs(dx*.964-dz*.267)<.92&&Math.abs(dx*.267+dz*.964)<2.03)return false;}
    const nearby=groups.get(Math.floor(x/40)+','+Math.floor(y/40))||[];
    if(nearby.some(f=>f.type==='water'&&refuge.contains(f.points,x,y))&&!nearby.some(f=>f.type==='road'&&roadDistance(x,y,f.points)<2.5))return false;
    for(const f of nearby){
      if(f.type!=='building')continue;
      const inside=refuge.contains(f.points,x,y);
      if(f===braga[41]){
        if(inside!==!!from.inside&&(!player.door||player.boards||!refuge.nearDoor({x,y})))return false;
      }else if(inside)return false;
    }
    return true;
  }
  function save(){if(!player)return;try{localStorage.setItem(key,JSON.stringify({player,enemy,second}));}catch{storageOK=false;}}
  function read(){try{const s=JSON.parse(localStorage.getItem(key));return s&&[s.player,s.enemy].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))&&Number.isFinite(s.player.hp)&&Number.isFinite(s.player.thirst)?s:null;}catch{return null;}}
  function hint(){if(player.hp<=0)return 'Penyintas tumbang. Tekan Interaksi untuk memulai kembali.';return player.won?'Pasokan tiba. Bertahanlah di Braga. Isi air di depot dan rawat luka lewat ransel.':player.bottle?'Bawa air ke Pos Braga di utara.':'Ambil air di depot Jalan Braga, lalu kembali ke pos. Cari bekal dan kunci sedan di Toko Braga.';}
  function start(point,resume=true){
    touch.cancel();const s=resume&&read();player=s?s.player:{...spawnPoints[point],hp:100,thirst:20,bottle:false,won:false,point};
    refuge.initialise(player);sedan.initialise(player);const starts=point==='asia'?[{x:228,y:499},{x:185,y:494}]:point==='sunia'?[{x:101,y:-72},{x:157,y:-67}]:[{x:244,y:172},{x:220,y:102}];second=s?.second||starts[1];player.food??=0;player.hunger??=12;player.energy??=100;player.bandages??=1;player.drinks??=1;player.bleeding??=false;thinkIn=0;callCooldown=0;pushCooldown=0;document.querySelector('#bag').hidden=true;bag();enemy=s?s.enemy:starts[0];for(const foe of [enemy,second]){foe.inside=refuge.contains(braga[41].points,foe.x,foe.y);foe.stun=0;}document.querySelector('#quiet').setAttribute('aria-pressed','false');active=true;extra.hidden=true;more.setAttribute('aria-expanded','false');action=0;sprint=false;keys.clear();
    document.querySelector('#run').setAttribute('aria-pressed','false');status(hint());last=performance.now();if(!resume)return;
    animation=requestAnimationFrame(frame);
  }
  function move(p,dx,dy){
    function step(x,y){if(!walkable(x,y,p))return;
     p.inside=refuge.contains(braga[41].points,x,y);p.x=x;p.y=y;
    }step(p.x+dx,p.y);step(p.x,p.y+dy);
  }
  function toggleSeat(){
    touch.cancel();
    if(!active||action||player.hp<=0)return;
    const car=player.car;if(player.driving){
      if(Math.abs(car.speed)>.5){status('Berhenti dulu untuk turun.');return;}
      for(const side of [-1.55,1.55]){const q=sedan.point(car,side,0);if(!walkable(q.x,q.y,player))continue;
        player.driving=false;car.engine=false;car.speed=0;player.x=q.x;player.y=q.y;status('Mesin mati. Sedan terparkir.');save();return;}
      status('Pintu mobil terhalang. Cari tempat parkir lain.');return;
    }
    if(player.inside||refuge.dist(player,car)>3.2){status('Dekati sedan krem di dekat Pos Braga.');return;}
    if(!player.carKey){status('Ambil kunci sedan di rak perkakas Toko Braga.');return;}
    player.driving=true;player.sneaking=false;document.querySelector('#quiet').setAttribute('aria-pressed','false');player.x=car.x;player.y=car.y;
    status('Tekan E untuk menyalakan mesin. Atas / bawah untuk gas atau mundur, kiri / kanan untuk setir.');save();
  }
  document.querySelector('#seat').onclick=toggleSeat;
  function interaction(){
    if(!active)return;
    if(player.hp<=0){start(player.point||'north',false);save();return;}
    if(action)return;
    if(player.driving){if(Math.abs(player.car.speed)>.5){status('Berhenti dulu untuk mematikan mesin.');return;}player.car.engine=!player.car.engine&&player.car.fuel>0;status(player.car.engine?'Mesin hidup. Gunakan tombol arah untuk mengemudi.':'Mesin mati.');return;}
    if(player.inside&&refuge.dist(player,refuge.tools)<3){
      if(player.workbenchLooted&&player.carKey){status('Rak perkakas sudah kosong.');return;}if(player.workbenchLooted){player.carKey=true;bag();status('Kunci sedan ditemukan di rak.');save();return;}
      timed('workbench',2,'Memeriksa rak perkakas…');return;
    }
    if(player.inside&&Math.hypot(player.x-226.6,player.y-73)<3){if(player.looted){status('Peti sudah kosong.');return;}timed('loot',2,'Menggeledah peti toko…');return;}
    if(refuge.nearDoor(player)){if(player.brokenDoor){status('Kusen pintu sudah jebol.');return;}if(player.boards){status('Pintu terhalang '+player.boards+' papan. Buka ransel untuk melepasnya.');return;}player.door=!player.door;status(player.door?'Pintu terbuka. Masuk dan geledah peti di dalam.':'Pintu toko ditutup.');save();return;}
    const target=player.bottle&&!player.won?shelter:water;
    if(Math.hypot(player.x-target.x,player.y-target.y)>5){status(hint()+' Dekati penanda hingga 5 m.');return;}
    const delivery=player.bottle&&!player.won;timed(delivery?'deliver':'water',1.4,delivery?'Menyimpan air di pos…':'Mengisi botol…');
  }
  function noise(radius){
    for(const foe of [enemy,second])if(refuge.dist(foe,player)<=radius){
      foe.target={x:player.x,y:player.y,inside:player.inside};foe.memory=10;
    }
  }
  function shout(){if(!active||player.hp<=0||callCooldown)return;callCooldown=1.5;noise(48);status('Teriakanmu menggema di Jalan Braga.');}
  function crouch(){if(!active||player.driving||player.hp<=0)return;player.sneaking=!player.sneaking;if(player.sneaking)sprint=false;
    document.querySelector('#quiet').setAttribute('aria-pressed',String(player.sneaking));
    document.querySelector('#run').setAttribute('aria-pressed',String(sprint));}
  document.querySelector('#quiet').onclick=crouch;document.querySelector('#call').onclick=shout;
  document.querySelector('#rest').onclick=()=>{if(player.inside)timed('rest',5,'Duduk dan mengatur napas…');else status('Masuk ke toko untuk beristirahat.');};
  document.querySelector('#build').onclick=()=>{if(action||player.hp<=0)return;const reason=refuge.buildReason(player);
    if(reason){status(reason);return;}player.door=false;noise(20);timed('build',3,'Memaku papan pada pintu…');};
  document.querySelector('#unbuild').onclick=()=>{if(!refuge.nearDoor(player)){status('Dekati pintu toko.');return;}
    if(player.boards&&player.hammer)timed('unbuild',2.2,'Melepas papan…');};
  function canSee(foe){
    if(foe.inside!==player.inside)return false;
    const dx=player.x-foe.x,dy=player.y-foe.y,distance=Math.hypot(dx,dy);
    if(distance>(player.sneaking?7:dark?10:16))return false;
    for(let n=1;n<distance;n+=.8)if(!walkable(foe.x+dx*n/distance,foe.y+dy*n/distance,foe))return false;
    return true;
  }
  const roaming=new WeakMap();
  function roam(foe,dt){
    let r=roaming.get(foe);if(!r){r={home:{x:foe.x,y:foe.y},pause:2+Math.random()*4};roaming.set(foe,r);}
    r.pause-=dt;if(r.pause>0)return;
    if(!r.point){const angle=Math.random()*Math.PI*2;r.point={x:r.home.x+Math.cos(angle)*2.5,y:r.home.y+Math.sin(angle)*2.5};}
    const d=refuge.dist(foe,r.point),x=foe.x,y=foe.y;
    if(d>.25)move(foe,(r.point.x-x)/d*.38*dt,(r.point.y-y)/d*.38*dt);
    if(d<=.25||Math.hypot(foe.x-x,foe.y-y)<dt*.10){r.point=null;r.pause=2+Math.random()*5;}
  }
  function pursue(foe,dt){
    foe.stun=Math.max(0,(foe.stun||0)-dt);if(foe.stun)return;
    foe.memory=Math.max(0,(foe.memory||0)-dt);if(!foe.target||!foe.memory){roam(foe,dt);return;}
    let target=foe.target;
    if(target.inside!==foe.inside){
      target=refuge.door;
      if(refuge.dist(foe,target)<2.3){
        if(!player.door||player.boards){foe.memory=Math.max(foe.memory,2);const msg=refuge.thump(player,dt);if(msg){status(msg);bag();save();}return;}
        target=foe.target.inside?{x:224,y:73.5}:{x:220,y:73.5};
      }
    }
    const d=refuge.dist(foe,target);if(d>.6)move(foe,dt*1.05*(target.x-foe.x)/d,dt*1.05*(target.y-foe.y)/d);
  }
  function flatScale(){return Math.max(4,Math.min(8,canvas.clientWidth/85));}
  function screenPoint(p,height=0){
    if(renderStreet)return renderStreet.screen(p,height);
    const k=flatScale();return {x:canvas.clientWidth/2+(p.x-player.x)*k,y:canvas.clientHeight/2+(p.y-player.y)*k*.72-height*k};
  }
  function targets(){
    const make=(point,height,reach,label,use=interaction)=>({point,height,reach,label,use});
    const objs=[make(refuge.door,2.75,1.65,'Menuju pintu Toko Braga.'),make(player.car,1.5,2.35,'Menuju sedan.',toggleSeat)];
    if(player.inside||player.door){objs.push(make(refuge.tools,2.25,1.75,'Menuju rak perkakas.'),make(refuge.crate,1.25,1.65,'Menuju peti bekal.'));}
    if(player.bottle&&!player.won)objs.push(make(shelter,2.5,2,'Menuju Pos Braga.'));
    else objs.push(make(water,1.7,1.5,'Menuju depot air.'));
    for(const foe of [enemy,second])objs.push(make(foe,1.65,1.8,'Mendekati terinfeksi untuk mendorong.',push));
    return objs;
  }
  const touch=streetTouch(canvas,{
    player:()=>player,canWalk:()=>active&&player.hp>0&&!player.driving,screen:screenPoint,
    valid:p=>walkable(p.x,p.y,{inside:refuge.contains(braga[41].points,p.x,p.y)}),
    clear:(a,b)=>walkable(b.x,b.y,{inside:refuge.contains(braga[41].points,a.x,a.y)}),
    ground:(x,y)=>renderStreet?renderStreet.groundPoint(x,y):{x:player.x+(x-canvas.clientWidth/2)/flatScale(),y:player.y+(y-canvas.clientHeight/2)/(flatScale()*.72)},
    move:(dx,dy)=>move(player,dx,dy),objects:targets,status,interrupt:()=>{action=0;}
  });
  for(const [id,factor] of [['nearer',1.22],['farther',1/1.22]]){
    const btn=document.getElementById(id);btn.disabled=!renderStreet;btn.onclick=()=>renderStreet?.zoomBy(factor);
  }
  const extra=document.querySelector('#extraActions'),more=document.querySelector('#more');
  more.onclick=()=>{extra.hidden=!extra.hidden;more.setAttribute('aria-expanded',String(!extra.hidden));};
  document.querySelector('#closeBag').onclick=backpack;
  function frame(t){
    if(!active)return;
    const dt=Math.min(.06,(t-last)/1000);last=t;
    const dx=Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft'));
    const dy=Number(keys.has('s')||keys.has('ArrowDown'))-Number(keys.has('w')||keys.has('ArrowUp'));
    if(dx||dy||player.hp<=0||player.driving)touch.cancel();
    const walking=dx||dy||touch.walking();
    const fast=!player.driving&&(sprint||keys.has('Shift'))&&!player.sneaking&&player.energy>4;callCooldown=Math.max(0,callCooldown-dt);pushCooldown=Math.max(0,pushCooldown-dt);
    if(player.hp>0){
      if(action&&(dx||dy)&&(fast||actionKind!=='drink')){action=0;status('Aksi terhenti karena bergerak.');}
      if(action){action-=dt;if(action<=0){action=0;finish();}}
      const speed=(fast?4.6:player.sneaking?1.25:2.4)*dt/(Math.hypot(dx,dy)||1);
      const wx=renderStreet?(dx+dy)*Math.SQRT1_2:dx,wy=renderStreet?(dy-dx)*Math.SQRT1_2:dy;
      if(player.driving)sedan.drive(player,dx,-dy,dt,(x,y)=>walkable(x,y,player,true)&&!refuge.contains(braga[41].points,x,y));else if(touch.walking())touch.step(speed);else move(player,wx*speed,wy*speed);player.energy=Math.min(100,Math.max(0,player.energy+dt*(fast&&walking?-5:2.8)));
      player.thirst=Math.min(100,player.thirst+dt*(fast&&walking?.09:.035));
      thinkIn-=dt;
      if(thinkIn<=0){
        thinkIn=.24;if(player.driving&&player.car.engine)noise(38);else if(walking)noise(fast?32:player.sneaking?1.8:6);if(action&&actionKind==='build')noise(20);
        for(const foe of [enemy,second])if(canSee(foe)){foe.target={x:player.x,y:player.y,inside:player.inside};foe.memory=8;}
      }
      let len=Infinity;nearEnemy=null;
      for(const foe of [enemy,second]){
        pursue(foe,dt);const d=refuge.dist(player,foe);
        if(!player.driving&&d<len&&!foe.stun&&foe.inside===player.inside&&d<2.5&&canSee(foe)){len=d;nearEnemy=foe;}
      }
      player.hunger=Math.min(100,player.hunger+dt*.012);
      if(len<1.65&&!player.bleeding){player.bleeding=true;bag();status('Luka terbuka. Menjauh lalu gunakan perban di ransel.');}player.hp=Math.max(0,player.hp-dt*((len<1.65?3:0)+(player.thirst>=100?.5:0)+(player.bleeding?.18:0)+(player.hunger>=100?.3:0)));
      if(action&&len<1.65){action=0;status('Aksi terhenti karena serangan.');}if(player.hp===0){action=0;status(hint());save();}
    }
    if(t-saved>1200){save();saved=t;
      let name='Braga',distance=36;for(const f of groups.get(Math.floor(player.x/40)+','+Math.floor(player.y/40))||[]){if(f.type!=='road'||!f.name)continue;const d=roadDistance(player.x,player.y,f.points);if(d<distance){distance=d;name=f.name;}}
      document.querySelector('.gamebar h1').textContent=name;
    }
    const target=player.bottle&&!player.won?shelter:water;
    document.querySelector('#game').classList.toggle('driving',!!player.driving);document.querySelector('#life').value=player.hp;document.querySelector('#breath').value=player.energy;document.querySelector('#lifeN').textContent=Math.ceil(player.hp);document.querySelector('#breathN').textContent=Math.floor(player.energy);
    document.querySelector('#seat').textContent=player.driving?'Turun · V':'Mobil · V';
    document.querySelector('#stats').textContent=player.driving?'Sedan · '+Math.round(Math.abs(player.car.speed)*3.6)+' km/j · Bensin '+Math.ceil(player.car.fuel)+'%':'Haus '+Math.floor(player.thirst)+'%   ·   Lapar '+Math.floor(player.hunger)+'%   ·   Tujuan '+Math.round(Math.hypot(player.x-target.x,player.y-target.y))+' m';
    const progress=document.querySelector('#progress');progress.hidden=!action;if(action)progress.value=1-action/actionDuration;
    let useLabel=player.driving?(player.car.engine?'Matikan mesin':'Nyalakan mesin'):'Interaksi';
    if(player.inside&&refuge.dist(player,refuge.tools)<3)useLabel='Periksa rak';
    else if(player.inside&&refuge.dist(player,refuge.crate)<3)useLabel='Periksa peti';
    else if(refuge.nearDoor(player))useLabel=player.boards?'Periksa barikade':player.door?'Tutup pintu':'Buka pintu';
    document.querySelector('#use').textContent=player.hp<=0?'Main lagi':action?'Berlangsung…':useLabel+' / E';
    if(renderStreet)renderStreet(player,enemy,t,rainy,dark,pushCooldown>.6,second,!!action);else draw(t);touch.paint();animation=requestAnimationFrame(frame);
  }
  function draw(t){
    const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=dark?'#28342d':'#58664c';ctx.fillRect(0,0,w,h);
    const scale=Math.max(4,Math.min(8,w/85)), vertical=scale*.72;
    const project=([x,y],lift=0)=>[(x-player.x)*scale+w/2,(y-player.y)*vertical+h/2-lift];
    function path(points,lift=0){ctx.beginPath();points.forEach((p,i)=>{const [x,y]=project(p,lift);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});}
    const visible=new Set();for(const id of cells(player.x-w/scale/2-7,player.y-h/vertical/2-7,player.x+w/scale/2+7,player.y+h/vertical/2+10))for(const f of groups.get(id)||[])visible.add(f);
    for(const f of visible)if(f.type==='green'||f.type==='water'){path(f.points);ctx.fillStyle=f.type==='green'?'#57644c':'#48696a';ctx.fill();}
    for(const f of visible)if(f.type==='road'){path(f.points);ctx.strokeStyle='#363d37';ctx.lineWidth=(f.name==='Jalan Braga'?8:3.4)*scale;ctx.lineJoin='round';ctx.stroke();if(f.name==='Jalan Braga'){ctx.strokeStyle='#a7a181';ctx.lineWidth=1.3;ctx.setLineDash([9,13]);ctx.stroke();ctx.setLineDash([]);}}
    for(const f of visible)if(f.type==='building'){path(f.points);ctx.fillStyle='#353c31';ctx.fill();path(f.points,7);ctx.fillStyle=dark?'#515449':'#858773';ctx.fill();ctx.strokeStyle='#484f40';ctx.lineWidth=1;ctx.stroke();}
    function mark(p,color,label){const [x,y]=project([p.x,p.y]);ctx.fillStyle='#19251e';ctx.fillRect(x-5,y-7,11,11);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y-7,5,0,Math.PI*2);ctx.fill();if(label){ctx.font='bold 13px Segoe UI';const width=ctx.measureText(label).width;ctx.fillStyle='#1b2822';ctx.fillRect(x-width/2-4,y-31,width+8,18);ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(label,x,y-17);}}
    mark(player.car,'#e2d3ad','Sedan');mark(refuge.tools,'#e9ca93','Rak perkakas');mark(refuge.door,'#d5bb90',player.boards?'Papan × '+player.boards:'Pintu');mark(water,'#96e6e6','Air');mark(shelter,'#ffc392','Pos');function person(p,infected){const [x,y]=project([p.x,p.y]);ctx.fillStyle='#333b33';ctx.fillRect(x-3,y-6,2,7);ctx.fillRect(x+1,y-6,2,7);ctx.fillStyle=infected?'#946c60':'#577565';ctx.fillRect(x-4,y-12,8,8);ctx.fillStyle=infected?'#a6a38d':'#c18e6b';ctx.fillRect(x-2.5,y-17,5,5);ctx.fillStyle='#403b32';ctx.fillRect(x-2.5,y-18,5,2);}
    person(enemy,true);person(second,true);person(player,false);for(const foe of [enemy,second]){const [x,y]=project([foe.x,foe.y]);ctx.fillStyle='#a64c47';for(let i=-2;i<=2;i++){ctx.fillRect(x+i,y-15+i,1,1);ctx.fillRect(x+i,y-15-i,1,1);}}
    if(rainy){ctx.strokeStyle='rgba(200,225,228,.45)';ctx.beginPath();for(let i=0;i<48;i++){const x=(i*73+t*.09)%w,y=(i*117+t*.23)%h;ctx.moveTo(x,y);ctx.lineTo(x-3,y+8);}ctx.stroke();}
  }
  function clear(){keys.clear();touch.cancel();} window.addEventListener('blur',clear);
  window.addEventListener('pagehide',()=>{if(active)save();});
  window.addEventListener('keydown',e=>{if(!active)return;const k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='v'&&!e.repeat)toggleSeat();if(k==='c'&&!e.repeat)crouch();if(k==='q'&&!e.repeat)shout();if(k==='e'&&!e.repeat)interaction();if(k==='i'&&!e.repeat)backpack();if(k===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)push();}if(['w','a','s','d','Shift','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){e.preventDefault();keys.add(k);}});
  window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
  for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);};b.onlostpointercapture=()=>keys.delete(b.dataset.key);}
  document.querySelector('#run').onclick=e=>{sprint=!sprint;if(sprint){player.sneaking=false;document.querySelector('#quiet').setAttribute('aria-pressed','false');}e.target.setAttribute('aria-pressed',String(sprint));};document.querySelector('#use').onclick=interaction;
  return {start,stop(){active=false;cancelAnimationFrame(animation);save();clear();},hasSave:()=>!!read(),weather(r,d){rainy=r;dark=d;},storage:()=>storageOK};
})();

