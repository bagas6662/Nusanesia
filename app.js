function hasLocalSession(){try{return !!JSON.parse(localStorage.getItem('nusa.pz.v1'))?.player;}catch{return false;}}
const scriptsLoaded=new Set();
async function loadArea(){
  for(const name of ['braga.js','district.js','three.min.js','arena/core/rng.js','arena/core/geom.js','arena/core/collide.js','arena/core/grid.js','arena/core/actions.js','arena/core/inventory.js','arena/core/recipes.js','arena/core/loot.js','arena/core/missions.js','arena/core/stats.js','arena/core/infected.js','arena/core/save.js','arena/core/spatial.js','arena/world/layout.js','arena/world/houses.js','arena/world/world.js','arena/render/uv.js','arena/render/tiles.js','arena/render/actors.js','arena/render/scene.js','arena/core/fxtiming.js','arena/render/vfx.js','arena/render/hud.js','arena/input.js','arena/game.js']){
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
  const region=regions.find(r=>r.code===province.value);
  options(city,region.cities.map(c=>[c,c]));
  if(region.code==='32')city.value='Kota Bandung';
  paintMap();
  updatePanel();
}
function updatePanel(){
  const ready=province.value==='32'&&city.value==='Kota Bandung',resume=ready&&(typeof gameWorld!=='undefined' ? gameWorld.hasSave() : hasLocalSession());
  el('spawnLabel').hidden=!ready||resume;el('enter').disabled=!ready;
  el('info').textContent=ready?'Braga · Jalan mengikuti peta kawasan, rumah dibangun ulang untuk arena.':'Kawasan ini tercatat di atlas. Area bermain sedang dikembangkan.';
  el('enter').textContent=ready?(resume?'Lanjutkan di Braga →':'Masuk kawasan →'):'Belum dapat dimainkan';
}
province.onchange=()=>{selectProvince();focusRegion();};city.onchange=()=>{updatePanel();focusCity();};province.value='32';selectProvince();
const localTime=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'});
function clock(){el('clock').textContent='Bandung · '+localTime.format(new Date())+' WIB';el('watch').textContent=localTime.format(new Date())+' WIB';}clock();setInterval(clock,10000);
let weatherTimer;
async function updateWeather(){
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const night=hour<6||hour>=18;
  try{
    const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude=-6.918&longitude=107.609&current=temperature_2m,weather_code,is_day&timezone=Asia%2FJakarta',{signal:AbortSignal.timeout(9000)});
    if(!res.ok)throw Error();
    const c=(await res.json()).current,code=c.weather_code,rain=code>=51&&code!==77;
    if(!Number.isFinite(c.temperature_2m)||!Number.isFinite(code)||!c.time)throw Error();
    const desc=code>=95?'Badai petir':rain?'Hujan':code>=45?'Kabut':code>0?'Berawan':'Cerah';
    el('weather').textContent=desc+' · '+c.temperature_2m+' °C';el('weather').title='Open-Meteo · '+c.time.replace('T',' ')+' WIB';
    gameWorld.weather(rain,!c.is_day);
  }catch{el('weather').textContent='Data cuaca Braga sedang tidak tersedia.';gameWorld.weather(false,night);}
}
el('enter').onclick=async()=>{el('enter').disabled=true;try{await loadArea();}catch{el('info').textContent='Gagal memuat kawasan. Coba kembali.';el('enter').disabled=false;return;}el('atlas').hidden=true;el('game').hidden=false;window.nusaAudio&&window.nusaAudio.setScene('city');gameWorld.start(el('spawn').value);el('board').focus();updateWeather();weatherTimer=setInterval(updateWeather,15*60*1000);};
el('back').onclick=()=>{clearInterval(weatherTimer);gameWorld.stop();window.nusaAudio&&window.nusaAudio.setScene('menu');el('game').hidden=true;el('atlas').hidden=false;worldMap.invalidateSize();updatePanel();el('enter').focus();};

