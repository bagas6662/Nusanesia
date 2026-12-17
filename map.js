const worldMap=L.map('map',{zoomControl:false,minZoom:3,maxZoom:18,zoomSnap:.25,worldCopyJump:false,maxBounds:[[-30,65],[30,168]]});
const imagery=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Imagery © Esri, Maxar, Earthstar Geographics',maxZoom:18}).addTo(worldMap);
worldMap.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL)');
const borders=new Map();
function nationalView(){worldMap.fitBounds([[-11,94],[6,141]],{padding:[14,12]});}
nationalView();L.control.scale({imperial:false}).addTo(worldMap);
for(const [code,d] of shapes){
 const rings=d.split('M').filter(Boolean).map(r=>r.replace('Z','').split('L').map(s=>{const [x,y]=s.split(',').map(Number);return [7-y/20,94+x/20];})).filter(r=>r.length>=3);
 const region=regions.find(r=>r.code===code);
 const poly=L.polygon(rings.map(r=>[r]),{color:'#ebe0ae',weight:1,fillColor:'#77927b',fillOpacity:.36}).addTo(worldMap);
 poly.on('click',()=>{province.value=code;selectProvince();focusRegion();}).bindTooltip(region.name,{sticky:true});borders.set(code,poly);
}
const bandung=L.marker([-6.9179,107.6094],{icon:L.divIcon({className:'pin',iconSize:[15,15]}),title:'Mulai di Braga'}).addTo(worldMap);
bandung.bindTooltip('BANDUNG',{permanent:true,className:'nametag',direction:'right'}).on('click',()=>{province.value='32';selectProvince();focusCity();});
let otherPin;
function focusRegion(){const bounds=borders.get(province.value).getBounds();worldMap.fitBounds(bounds,{padding:[44,48],maxZoom:9});}
const cityPins=new Map(); // every kota the arena can enter, by name
const LABEL_ZOOM=8; // names show from this zoom, so the national view keeps only the dots
function focusCity(){const name=city.value;if(otherPin)otherPin.remove();otherPin=null;
 if(name==='Kota Bandung'){worldMap.setView(bandung.getLatLng(),15);return;}
 if(cityPins.has(name)){worldMap.setView(cityPins.get(name).getLatLng(),10);return;}
 const key=name.toLowerCase();const point=places[key]||places[key.replace(/^kabupaten /,'')];if(!point){focusRegion();return;}
 otherPin=L.marker(point,{icon:L.divIcon({className:'town',iconSize:[12,12]})}).bindTooltip(name,{permanent:true,className:'nametag'}).addTo(worldMap);
 worldMap.setView(point,10);}
function addCityPins(list){
 for(const k of list){
  if(k.name==='Kota Bandung')continue;
  const pin=L.marker([k.lat,k.lon],{icon:L.divIcon({className:'town',iconSize:[12,12]})}).bindTooltip(k.name,{permanent:true,className:'nametag'}).addTo(worldMap);
  pin.on('click',()=>pickCity(k.province,k.name));
  cityPins.set(k.name,pin);
 }
 showCityLabels();
}
function showCityLabels(){const on=worldMap.getZoom()>=LABEL_ZOOM;for(const pin of cityPins.values())on?pin.openTooltip():pin.closeTooltip();}
function paintMap(){for(const [code,p] of borders)p.setStyle({fillOpacity:worldMap.getZoom()>9?0:code===province.value?.44:.24,weight:code===province.value?2:1,color:code===province.value?'#ffc773':'#bdcfbe'});}
worldMap.on('zoomend',()=>{paintMap();showCityLabels();});
document.querySelector('#plus').onclick=()=>worldMap.zoomIn();document.querySelector('#minus').onclick=()=>worldMap.zoomOut();
document.querySelector('#home').onclick=nationalView;document.querySelector('#locate').onclick=focusCity;
const results=document.querySelector('#results'),search=document.querySelector('#search');
function lookup(){const q=search.value.toLowerCase().trim();results.replaceChildren();if(!q)return;
 const found=regions.flatMap(r=>[...(r.name.toLowerCase().includes(q)?[{r,name:r.name,region:true}]:[]),...r.cities.filter(c=>c.toLowerCase().includes(q)).map(c=>({r,name:c}))]).slice(0,9);
 if(!found.length){results.textContent='Wilayah tidak ditemukan';return;}
 for(const f of found){const b=document.createElement('button');b.textContent=f.name+(f.region?'':' · '+f.r.name);b.onclick=()=>{province.value=f.r.code;selectProvince();if(f.region)focusRegion();else{city.value=f.name;updatePanel();focusCity();}search.value='';results.replaceChildren();};results.append(b);}}
search.oninput=lookup;search.onkeydown=e=>{if(e.key==='Escape'){search.value='';lookup();}if(e.key==='Enter')results.querySelector('button')?.click();};
