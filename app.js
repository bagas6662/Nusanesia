const LOCK_FALLBACK={province:'32',city:'Kota Bandung'};
// The kota the arena can enter, read from data/kota. Empty when those maps are not served.
let kotaList=[];
const isBraga=(p,c)=>p==='32'&&c==='Kota Bandung';
const playable=(p,c)=>isBraga(p,c)||kotaList.some(k=>k.province===p&&k.name===c);
// The point the weather is read for: Braga's street, or the kota's own centre.
const coordsOf=(p,c)=>isBraga(p,c)?{lat:-6.918,lon:107.609}:kotaList.find(k=>k.province===p&&k.name===c);
// A pin on the atlas starts that kota. A living survivor keeps its city.
function pickCity(p,c){if(living)return;province.value=p;selectProvince();city.value=c;updatePanel();focusCity();}
fetch('data/kota/index.json').then(r=>r.ok?r.json():[]).catch(()=>[]).then(list=>{kotaList=list;addCityPins(list);updatePanel();});
let living=null;
// The city of a living survivor, read from the arena save. Null when no survivor is alive.
function livingRegion(){const r=ArenaSave.parseSave(localStorage.getItem(ArenaSave.SAVE_KEY));if(!r.ok||r.state.stats.dead)return null;return {province:r.state.province||LOCK_FALLBACK.province,city:r.state.city||LOCK_FALLBACK.city};}
// A living survivor keeps the atlas on its city. The choice opens again only after a death.
function refreshLock(){living=livingRegion();for(const node of [province,city,el('search')])node.disabled=Boolean(living);if(living&&(province.value!==living.province||city.value!==living.city)){province.value=living.province;selectProvince();}}
const scriptsLoaded=new Set();
async function loadArea(){
  for(const name of ['braga.js','district.js','three.min.js','arena/core/rng.js','arena/core/geom.js','arena/core/collide.js','arena/core/grid.js','arena/core/actions.js','arena/core/inventory.js','arena/core/recipes.js','arena/core/loot.js','arena/core/missions.js','arena/core/stats.js','arena/core/infected.js','arena/core/spatial.js','arena/world/layout.js','arena/world/houses.js','arena/world/world.js','arena/render/uv.js','arena/render/tiles.js','arena/render/actors.js','arena/render/scene.js','arena/core/fxtiming.js','arena/render/vfx.js','arena/render/hud.js','arena/input.js','arena/core/citybin.js','arena/world/citymap.js','arena/game.js']){
    if(scriptsLoaded.has(name))continue;
    await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=name;s.onload=resolve;s.onerror=reject;document.body.append(s);});
    scriptsLoaded.add(name);
  }
}
const el=id=>document.getElementById(id);
const province=el('province'),city=el('city');
const options=(select,items)=>select.replaceChildren(...items.map(([value,name])=>new Option(name,value)));
options(province,regions.map(r=>[r.code,r.name]));
function selectProvince(){
  if(living)province.value=living.province;
  const region=regions.find(r=>r.code===province.value);
  options(city,region.cities.map(c=>[c,c]));
  if(living)city.value=living.city;
  else if(region.code==='32')city.value='Kota Bandung';
  paintMap();
  updatePanel();
}
function updatePanel(){
  if(living){province.value=living.province;city.value=living.city;}
  const ready=playable(province.value,city.value),resume=ready&&Boolean(living);
  el('enter').disabled=!ready;
  const bags=[...new Set(ArenaDrops.parseDrops(localStorage.getItem(ArenaDrops.DROP_KEY)).map(p=>p.city))];
  el('info').textContent=living?`Kamu masih hidup di ${living.city}. Wilayah lain bisa dipilih setelah kamu tidak selamat.`:ready?(isBraga(province.value,city.value)?'Braga · Jalan mengikuti peta kawasan, rumah dibangun ulang untuk arena.':'Arena 500 m di bagian terpadat kota. Jalan dan rumah dari OpenStreetMap.'):'Kawasan ini tercatat di atlas. Area bermain sedang dikembangkan.';
  if(!living&&bags.length)el('info').textContent+=` Tas penyintas tertinggal di ${bags.join(', ')}.`;
  el('enter').textContent=ready?(resume?`Lanjutkan di ${city.value} →`:'Masuk kawasan →'):'Belum dapat dimainkan';
}
province.onchange=()=>{selectProvince();focusRegion();};city.onchange=()=>{updatePanel();focusCity();};province.value='32';refreshLock();selectProvince();
const localTime=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'});
function clock(){el('clock').textContent='Bandung · '+localTime.format(new Date())+' WIB';el('watch').textContent=localTime.format(new Date())+' WIB';}clock();setInterval(clock,10000);
let weatherTimer;
async function updateWeather(at){
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const night=hour<6||hour>=18;
  try{
    const res=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,weather_code,is_day&timezone=Asia%2FJakarta`,{signal:AbortSignal.timeout(9000)});
    if(!res.ok)throw Error();
    const c=(await res.json()).current,code=c.weather_code,rain=code>=51&&code!==77;
    if(!Number.isFinite(c.temperature_2m)||!Number.isFinite(code)||!c.time)throw Error();
    const desc=code>=95?'Badai petir':rain?'Hujan':code>=45?'Kabut':code>0?'Berawan':'Cerah';
    el('weather').textContent=desc+' · '+c.temperature_2m+' °C';el('weather').title='Open-Meteo · '+c.time.replace('T',' ')+' WIB';
    gameWorld.weather(rain,!c.is_day);
  }catch{el('weather').textContent='Data cuaca tidak tersedia.';gameWorld.weather(false,night);}
}
el('enter').onclick=async()=>{el('enter').disabled=true;try{await loadArea();}catch{el('info').textContent='Gagal memuat kawasan. Coba kembali.';el('enter').disabled=false;return;}el('atlas').hidden=true;el('game').hidden=false;window.nusaAudio&&window.nusaAudio.setScene('city');const at=coordsOf(province.value,city.value);gameWorld.start({province:province.value,city:city.value});el('board').focus();updateWeather(at);weatherTimer=setInterval(()=>updateWeather(at),15*60*1000);};
el('back').onclick=()=>{clearInterval(weatherTimer);gameWorld.stop();window.nusaAudio&&window.nusaAudio.setScene('menu');el('game').hidden=true;el('atlas').hidden=false;worldMap.invalidateSize();refreshLock();updatePanel();el('enter').focus();};

