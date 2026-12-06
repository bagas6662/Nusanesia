// Type 0 is the survivor and paints the saved look. Zombies (types 1 and 2) keep their own palette.
function streetActor(T,scene,type,look){
  const infected=type!==0, root=new T.Group(), materials=new Map();
  scene.add(root);
  const survivor=type===0?look:null;
  // Female build: narrower shoulders and head, wider hips, as in the menu avatar.
  const female=Boolean(survivor&&survivor.gender==='female');
  const shoulderX=female?.19:.228, hipX=female?.116:.105;
  const fabric=survivor?survivor.jacket:type===1?'#8a8072':'#636e7d', denim=type===0?'#3e4850':type===1?'#514638':'#514c48',skin=survivor?survivor.skin:type===1?'#98947c':'#ada28b';
  const hairColour=survivor?survivor.hairColor:type===2?'#746456':'#342e28', hairStyle=survivor?survivor.hair:'short';
  function joint(parent,x,y,z){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;}
  function part(parent,geo,color,x,y,z){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.96,flatShading:true}));
    const m=new T.Mesh(geo,materials.get(color));m.castShadow=true;m.receiveShadow=true;m.position.set(x,y,z);parent.add(m);return m;
  }
  function plate(parent,color,x,y,z,w,h,d){return part(parent,new T.BoxGeometry(w,h,d),color,x,y,z);}
  function form(parent,color,levels,x=0,y=0,z=0){
    const verts=[],indices=[],sides=10;
    for(const [h,rx,rz,offset=0] of levels)for(let j=0;j<sides;j++){const a=j/sides*Math.PI*2;verts.push(rx*Math.sin(a),h,offset+rz*Math.cos(a));}
    for(let k=1;k<levels.length;k++)for(let j=0;j<sides;j++){const a=(k-1)*sides+j,b=(k-1)*sides+(j+1)%sides;indices.push(a,b,a+sides,b,b+sides,a+sides);}
    for(let j=1;j<sides-1;j++){indices.push(0,j+1,j);const top=(levels.length-1)*sides;indices.push(top,top+j,top+j+1);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();return part(parent,geo,color,x,y,z);
  }
  const hips=joint(root,0,.96,0),chest=joint(hips,0,.04,0);
  const pelvis=form(hips,denim,[[-.16,.177,.122],[.02,.196,.14],[.1,.17,.125]]);
  const torso=form(chest,fabric,[[0,.168,.127],[.12,.182,.139],[.32,.233,.157],[.424,.222,.13],[.48,.102,.088]]);
  if(female){pelvis.scale.x=1.14;torso.scale.x=.8;}
  form(chest,skin,[[.44,.075,.075],[.55,.062,.065]]);
  const head=joint(chest,0,.53,.008);
  if(female)head.scale.setScalar(.94);
  form(head,skin,[[0,.072,.075,.035],[.046,.105,.10,.025],[.125,.127,.116],[.217,.116,.108],[.25,.073,.075]]);
  if(hairStyle!=='bald')form(head,hairColour,[[.167,.128,.112,-.014],[.23,.117,.115,-.01],[.266,.077,.078,-.008]]);
  if(hairStyle==='tied')form(head,hairColour,[[.255,.03,.03,-.07],[.285,.042,.04,-.075],[.31,.024,.026,-.07]]);
  if(hairStyle==='long')form(head,hairColour,[[.2,.115,.085,-.05],[.1,.125,.09,-.065],[0,.12,.085,-.065],[-.05,.105,.08,-.06]]);
  plate(head,skin,0,.103,.112,.045,.061,.043);
  if(infected){
    for(let step=-3;step<=3;step++){
      const x=step*.027,y=step*.021;
      const depth=.132-.031*Math.abs(step)/3;
      plate(head,'#742e32',x,.128+y,depth,.035,.032,.017);
      plate(head,'#973e3c',x,.128-y,depth+.002,.033,.031,.017);
    }
    plate(head,'#b76150',0,.129,.15,.028,.024,.012);
  }
  for(const side of [-1,1]){plate(head,infected?'#564b40':'#47392d',side*.052,.146,.105,.041,.016,.014);plate(head,skin,side*.12,.105,-.008,.025,.052,.038);}
  // Same colours as the cap and mask in ui/profile.js.
  if(survivor&&survivor.accessory==='cap'){form(head,'#3b3a33',[[.165,.135,.127,-.012],[.21,.132,.13,-.01],[.245,.117,.116,-.01],[.27,.085,.085,-.01],[.285,.035,.035,-.008]]);plate(head,'#3b3a33',0,.178,.17,.25,.014,.11);}
  if(survivor&&survivor.accessory==='mask')plate(head,'#c9bfa6',0,.08,.118,.14,.075,.03);
  const legs=[],arms=[];
  for(const side of [-1,1]){
    const hip=joint(hips,side*hipX,-.076,0),knee=joint(hip,0,-.43,.012),foot=joint(knee,0,-.36,0);
    form(hip,denim,[[-.45,.076,.084],[-.26,.095,.107],[-.07,.107,.121],[0,.094,.10]]);
    form(knee,denim,[[-.35,.066,.073],[-.17,.085,.089],[-.03,.079,.083]]);
    form(foot,'#40392e',[[-.071,.08,.15,.046],[-.022,.087,.148,.043],[.052,.072,.08,-.008]]);
    plate(foot,'#282824',0,-.065,.053,.16,.025,.263);
    const shoulder=joint(chest,side*shoulderX,.368,0),elbow=joint(shoulder,side*.018,-.272,.013);
    form(shoulder,fabric,[[-.254,.067,.071],[-.12,.083,.093],[.024,.074,.074]]);
    form(elbow,type===2?fabric:skin,[[-.238,.040,.046],[-.095,.063,.063],[.018,.063,.064]]);
    form(elbow,skin,[[-.317,.038,.038,.013],[-.266,.049,.047,.016],[-.222,.037,.037]]);
    legs.push({hip,knee,foot});arms.push({shoulder,elbow});
    if(!infected){plate(chest,'#433e32',side*.131,.237,.133,.042,.36,.027);plate(chest,'#697462',side*.105,.265,.148,.10,.082,.024);}
  }
  if(!infected){form(chest,'#655d42',[[.018,.116,.066],[.07,.164,.10],[.33,.171,.112],[.40,.133,.085]],0,0,-.168);
    plate(chest,'#898066',0,.19,-.272,.23,.15,.044);plate(hips,'#514434',0,.035,.122,.32,.049,.025);}
  else{plate(chest,'#5c4840',-.075,.22,.144,.067,.096,.013);plate(chest,'#65584a',.07,.08,.126,.12,.037,.016);}
  return {root,hips,chest,head,legs,arms,type,phase:type*1.72,angle:type===0?2.1:-.64,speed:0,last:null};
}
function animateStreetActor(h,p,ms,t,shove,work){
  const dt=Math.max(.001,Math.min(.1,ms/1000)),inf=h.type!==0;
  const dx=h.last?p.x-h.last.x:0,dz=h.last?p.y-h.last.y:0,dist=Math.hypot(dx,dz);
  h.last={x:p.x,y:p.y};const speed=dist>1?0:dist/dt;
  h.speed+=(Math.min(5,speed)-h.speed)*(1-Math.exp(-dt*13));
  if(dist>.0001&&dist<1){const aim=Math.atan2(dx,dz);h.angle+=Math.atan2(Math.sin(aim-h.angle),Math.cos(aim-h.angle))*(1-Math.exp(-dt*16));}
  const crouch=!inf&&p.sneaking,run=!inf&&h.speed>3,activity=Math.min(1,h.speed/(inf?.55:1.2));
  h.phase+=Math.min(dist,.3)*(inf?(h.type===1?5.4:4.15):crouch?6:run?4.0:4.8);
  const cycle=Math.sin(h.phase),idle=Math.sin(t*.0018+h.type),stunned=inf&&p.stun>0;
  const reach=inf&&p.target&&p.memory>0?1:0;
  h.root.position.set(p.x,.10,p.y);h.root.rotation.y=h.angle;
  h.hips.position.y=.96-(crouch?.245:inf?.055:0)+Math.abs(cycle)*activity*.035;
  h.hips.rotation.y=cycle*.087*activity;h.chest.rotation.y=-cycle*.15*activity;
  h.chest.rotation.x=stunned?-.36:crouch?.41:inf?.21:run?.19:.045+idle*.015;
  h.chest.rotation.z=inf?(h.type===1?.108:-.083)+cycle*.045*activity:cycle*.025*activity;
  h.head.rotation.x=inf?.19+idle*.035:-h.chest.rotation.x*.54;
  h.head.rotation.z=inf?(h.type===1?.15:-.13):0;
  h.legs.forEach(({hip,knee,foot},i)=>{
    const wave=Math.sin(h.phase+i*Math.PI),lift=Math.max(0,Math.cos(h.phase+i*Math.PI));
    const stride=inf?(i===h.type%2?.32:.56):run?.91:.59;
    hip.rotation.x=(crouch?-.66:inf?-.14:-.08)-wave*activity*stride;
    knee.rotation.x=(crouch?1.27:inf?.28:.13)+lift*activity*(run?1.14:.53);foot.rotation.x=-(hip.rotation.x+knee.rotation.x)*.61;
    const {shoulder,elbow}=h.arms[i];
    shoulder.rotation.x=shove?-1.28:work?-.72+Math.sin(t*.012+i)*.23:inf?-.25-reach*(i?.73:.49)+wave*.19*activity:(crouch?-.35:0)+wave*activity*(run?.81:.54);
    shoulder.rotation.z=(i?1:-1)*(inf?.105:.066);elbow.rotation.x=shove?-.17:work?-.86:inf?-.36+idle*.08:run?-1.2:-.4;
  });
}

if (typeof module === "object" && module.exports) module.exports = { streetActor, animateStreetActor };
