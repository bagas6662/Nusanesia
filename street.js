function createStreet(canvas, features, water, shelter){
 const T=THREE, renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
 renderer.setPixelRatio(.82);renderer.setClearColor(0x7c8174);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),cam=new T.OrthographicCamera(), light=new T.DirectionalLight(0xffe6bd,2.4);
 light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:.1,far:125});light.shadow.camera.updateProjectionMatrix();light.shadow.bias=-.0006;scene.add(light.target);light.position.set(-40,100,38);scene.add(light,new T.HemisphereLight(0xfff2d6,0x777c6b,1.65));
 const box=new T.BoxGeometry(), ball=new T.SphereGeometry(1,10,8),matCache=new Map();
 function mat(color){if(!matCache.has(color))matCache.set(color,new T.MeshStandardMaterial({color,roughness:.92}));return matCache.get(color);}
 function mesh(parent,geom,m,x,y,z,a,b,c){const o=new T.Mesh(geom,m);o.position.set(x,y,z);o.scale.set(a,b,c);o.receiveShadow=true;o.castShadow=parent!==scene;parent.add(o);return o;}
 function block(parent,color,x,y,z,a,b,c){return mesh(parent,box,mat(color),x,y,z,a,b,c);}
 let seed=1342;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 const m=name=>nusaTiles.material(T,name);
 const fronts=['ruko','bengkel','rumah','gudang','ruko'].map(m),roofs=['genting','seng','genting','seng'].map(m),road=m('aspal'),ground=m('paving');
 ground.map.repeat.set(350,350);mesh(scene,box,ground,150,-.4,135,1400,.6,1400);
 const batches=new Map(),dummy=new T.Object3D();
 function fixed(color,x,y,z,a,b,c,angle=0,geometry=box){
   const m=typeof color==='string'?mat(color):color;const key=m.uuid+geometry.uuid;
   if(!batches.has(key))batches.set(key,{m,geometry,items:[]});
   dummy.position.set(x,y,z);dummy.scale.set(a,b,c);dummy.rotation.set(0,angle,0);dummy.updateMatrix();batches.get(key).items.push(dummy.matrix.clone());
 }
 function panel(positions,uv,material){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex([0,1,2,2,3,0]);g.computeVertexNormals();const pane=new T.Mesh(g,material);pane.receiveShadow=true;pane.castShadow=true;scene.add(pane);}
 const buildings=[];const updateDistrict=districtRenderer(T,scene,district);
 function paved(x,z,u,v,width,y,m){
   const len=Math.hypot(u-x,v-z),nx=(v-z)/len*width/2,nz=(x-u)/len*width/2;
   const pts=[[x+nx,z+nz],[u+nx,v+nz],[u-nx,v-nz],[x-nx,z-nz]];
   panel(pts.flatMap(([a,b])=>[a,y,b]),pts.flatMap(([a,b])=>[a/6,b/6]),m);
 }
 features.forEach((f,idx)=>{
  const p=f.points;
  if(f.type==='road'){
   for(let i=1;i<p.length;i++){const [x,z]=p[i-1],[u,v]=p[i],len=Math.hypot(u-x,v-z);if(!len)continue;const angle=Math.atan2(u-x,v-z),major=f.name==='Jalan Braga',w=major?7.4:f.name?4.3:2.5;
    fixed('#999381',(x+u)/2,-.025,(z+v)/2,w+1.9,.12,len+.3,angle);paved(x,z,u,v,w,.085,road);
    if(major)for(let s=1;s<len;s+=7)fixed('#bcb198',x+(u-x)*s/len,.091,z+(v-z)*s/len,.085,.018,1.9,angle);
   }return;
  }
  if(p.length<4)return;
  const h=3.8+(idx%4)*.8,shape=new T.Shape();p.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
  const geo=new T.ShapeGeometry(shape);const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/5,uv.getY(i)/4);
  const roof=new T.Mesh(geo,roofs[idx%4]);roof.rotation.x=-Math.PI/2;roof.position.y=h;roof.castShadow=true;roof.receiveShadow=true;scene.add(roof);
  const parts=[roof];let minx=Infinity,minz=Infinity,maxx=-Infinity,maxz=-Infinity;
  for(let i=1;i<p.length;i++){const [x,z]=p[i-1],[u,v]=p[i];minx=Math.min(minx,x);maxx=Math.max(maxx,x);minz=Math.min(minz,z);maxz=Math.max(maxz,z);const len=Math.hypot(u-x,v-z);
    if(!len)continue;
    const wall=(start,end,bottom,top)=>{
      const x0=x+(u-x)*start,z0=z+(v-z)*start,x1=x+(u-x)*end,z1=z+(v-z)*end;
      panel([x0,bottom,z0,x1,bottom,z1,x1,top,z1,x0,top,z0],[start*len/13,bottom/h,end*len/13,bottom/h,end*len/13,top/h,start*len/13,top/h],fronts[idx%5]);
      parts.push(scene.children.at(-1));
    };
    const doorT=((222-x)*(u-x)+(73.5-z)*(v-z))/(len*len);
    if(idx===41&&doorT>0&&doorT<1&&Math.hypot(x+(u-x)*doorT-222,z+(v-z)*doorT-73.5)<.65){
      const left=doorT-.93/len,right=doorT+.93/len;wall(0,left,0,h);wall(right,1,0,h);wall(left,right,2.35,h);
    }else wall(0,1,0,h);
  }
  const backWalls=new Set();
  if(idx===41){
    const cx=(minx+maxx)/2,cz=(minz+maxz)/2;
    for(const wall of parts.slice(1)){const pos=wall.geometry.attributes.position, mx=(pos.getX(0)+pos.getX(1))/2,mz=(pos.getZ(0)+pos.getZ(1))/2;if(mx-cx+mz-cz<0)backWalls.add(wall);}
  }
  if(maxx-minx>5&&maxz-minz>5){
    const midx=(minx+maxx)/2,midz=(minz+maxz)/2;
    if(refuge.contains(p,midx,midz)){
      const vent=block(scene,'#626963',midx,h+.32,midz,1.38,.64,.84);parts.push(vent);
      for(let r=0;r<4;r++)parts.push(block(scene,'#414b46',midx-.45+r*.25,h+.66,midz,.11,.045,.64));
    }
  }
  buildings.push({parts,minx,maxx,minz,maxz,shop:idx===41,backWalls});
  if(idx===41){const floor=new T.Mesh(geo,m('lantai'));floor.material.side=T.DoubleSide;floor.rotation.x=-Math.PI/2;floor.position.y=.1;scene.add(floor);
   for(let z=65;z<78;z+=3){fixed('#5c4e42',233,.8,z,1.1,1.5,2.4);fixed('#c4a375',232.9,1.42,z,.95,.1,2.3);for(let j=0;j<4;j++)fixed(j%2?'#978d6b':'#7f6852',232.8,1.7,z-1+j*.47,.48,.38,.38);}
   for(let layer=0;layer<3;layer++){const y=.19+layer*.43;for(let j=0;j<5;j++)fixed('#78674f',225.92,y,72.5+j*.25,.045,.09,.19);}
   for(const z of [72.5,73.5]){fixed('#4b4539',226.6,1.36,z,1.34,.035,.09);fixed('#4b4539',225.93,.67,z,.045,1.27,.09);}
   for(let z=65;z<78;z+=3){for(let k=0;k<2;k++){fixed('#8c8570',232.58,.42+k*.54,z,.20,.07,2.28);for(let j=0;j<4;j++){fixed(['#a7a392','#866c52','#81795f','#687a74'][j],232.50,.6+k*.54,z-.78+j*.46,.19,.27,.29);}}}
   fixed('#846244',226.6,.65,73,1.3,1.2,1.4);fixed('#a7885f',226.6,1.29,73,1.3,.1,1.4);
  }
 });
 function lamp(x,z){fixed('#414b43',x,2,z,.13,4,.13);fixed('#414b43',x+.29,3.96,z,.68,.12,.13);fixed('#e8d6a4',x+.61,3.84,z,.5,.12,.3);}
 const foliageCanvas=document.createElement('canvas');foliageCanvas.width=128;foliageCanvas.height=128;
 const leaves=foliageCanvas.getContext('2d');
 for(let i=0;i<480;i++){
   const angle=random()*Math.PI*2,radius=Math.sqrt(random())*53;
   const x=64+Math.cos(angle)*radius,y=64+Math.sin(angle)*radius*.82;
   const tint=Math.round(40+random()*39+(128-y)*.16);
   leaves.fillStyle='rgb('+tint+','+(tint+15)+','+(tint-16)+')';
   leaves.beginPath();leaves.ellipse(x,y,2+random()*5,1.5+random()*3,random()*3,0,Math.PI*2);leaves.fill();
 }
 const foliageMap=new T.CanvasTexture(foliageCanvas);foliageMap.colorSpace=T.SRGBColorSpace;
 const leafMat=new T.MeshStandardMaterial({map:foliageMap,side:T.DoubleSide,alphaTest:.37,roughness:1});
 const leafPlane=new T.PlaneGeometry(1,1);
 function tree(x,z){fixed('#66513a',x,1.5,z,.34,3,.36);for(let j=0;j<30;j++){const angle=j*2.4,r=Math.sqrt(j/30)*1.8;fixed(leafMat,x+Math.sin(angle)*r,4.9-r*.8+random()*.45,z+Math.cos(angle)*r,2.5,1.9,1,angle,leafPlane);}}
 function car(x,z,color,mobile=false){const a=.27,group=new T.Group();if(mobile)scene.add(group);const put=(m,dx,y,dz,w,h,l)=>mobile?block(group,m,dx,y,dz,w,h,l):fixed(m,x+dx*Math.cos(a)+dz*Math.sin(a),y,z+dz*Math.cos(a)-dx*Math.sin(a),w,h,l,a);
  put(color,0,.7,0,1.7,.6,3.9);put('#405255',0,1.24,-.2,1.5,.55,2);put(color,0,1.56,-.23,1.52,.12,1.65);
  for(const side of [-1,1]){for(const zz of [-1.12,1.12])put('#262a28',side*.81,.41,zz,.23,.61,.56);put('#dad2ae',side*.51,.74,1.96,.37,.17,.05);}return group; }
 for(let z=55;z<212;z+=14){const x=214+(z-79)*.27;lamp(x-3.9,z);if(z%3!==0)tree(x+5.5,z+2);}
 for(let z=56;z<185;z+=12){let x=214+(z-79)*.27;fixed('#716b54',x-4.1,.35,z,.55,.70,.55);fixed('#51644d',x-4.1,.9,z,.52,.52,.52,0,ball);}
 for(let z=67;z<149;z+=25){let x=214+(z-79)*.27;fixed('#785944',x-3.65,.45,z,.54,.11,1.65,.26);fixed('#4e5548',x-3.76,.23,z-.58,.14,.46,.14);fixed('#4e5548',x-3.45,.23,z+.58,.14,.46,.14);}
 const usableCar=car(219.7,89,'#b6aa82',true);car(228.2,119,'#89634f');car(237,153,'#788784');
 function sign(text,x,y,z,bg){const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,512,96);g.strokeStyle='#e4d9bc';g.lineWidth=5;g.strokeRect(6,6,500,84);g.fillStyle='#fff0ce';g.textAlign='center';g.font='bold 48px Georgia';g.fillText(text,256,65);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const sprite=new T.Sprite(new T.SpriteMaterial({map:tex}));sprite.position.set(x,y,z);sprite.scale.set(3.7,.7,1);scene.add(sprite);}
 sign('TOKO BRAGA',222,2.65,73.5,'#634c40');sign('POS BRAGA',shelter.x,2.5,shelter.y,'#485c49');fixed('#586155',shelter.x,1.1,shelter.y,.12,2.2,.12);
 fixed('#35747c',water.x,.53,water.y,.8,1.04,.7);sign('AIR MINUM',water.x,1.7,water.y,'#455d63');
 for(const {m,geometry,items} of batches.values()){const obj=new T.InstancedMesh(geometry,m,items.length);items.forEach((v,i)=>obj.setMatrixAt(i,v));obj.castShadow=true;obj.receiveShadow=true;scene.add(obj);}
 const entry=new T.Group();entry.position.set(222,.10,73.5);entry.rotation.y=.28;scene.add(entry);
 for(const side of [-1,1])block(entry,'#554234',0,1.12,side*.79,.18,2.25,.14);
 block(entry,'#554234',0,2.24,0,.18,.14,1.72);
 const hinge=new T.Group();entry.add(hinge);hinge.position.z=-.74;
 block(hinge,'#576056',0,1.08,.74,.095,2.12,1.45);
 block(hinge,'#8c9b89',-.055,1.51,.74,.025,.6,.89);
 const boards=Array.from({length:4},(_,i)=>{const b=block(entry,i%2?'#95734f':'#b69366',-.12,.47+i*.41,0,.105,.22,1.81);b.rotation.x=i%2?.045:-.05;return b;});
 sign('PERKAKAS',232,2.15,70,'#605044');
 const survivor=streetActor(T,scene,0),infected=streetActor(T,scene,1),wanderer=streetActor(T,scene,2);
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),-.1),v=new T.Vector3();
 let zoom=1;
 function screen(point,height=0){v.set(point.x,height+.1,point.y).project(cam);return {x:(1+v.x)*canvas.clientWidth/2,y:(1-v.y)*canvas.clientHeight/2};}
 function groundPoint(x,y){ray.setFromCamera({x:2*x/canvas.clientWidth-1,y:1-2*y/canvas.clientHeight},cam);ray.ray.intersectPlane(plane,v);return {x:v.x,y:v.z};}
 const rainGeo=new T.BufferGeometry(),drops=new Float32Array(420*6);
 const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xd2d8cb,transparent:true,opacity:.34}));rainGeo.setAttribute('position',new T.BufferAttribute(drops,3));rain.frustumCulled=false;scene.add(rain);
 let previous=0,lastW=0,lastH=0;
 function render(p,e,t,wet,night,shove,second,working){const w=canvas.clientWidth,h=canvas.clientHeight;
   if(lastW!==w||lastH!==h){renderer.setSize(w,h,false);const height=(w<640?11.8:13.5)/zoom;cam.left=-height*w/h/2;cam.right=-cam.left;cam.top=height/2;cam.bottom=-cam.top;cam.near=.1;cam.far=180;cam.updateProjectionMatrix();lastW=w;lastH=h;}
   cam.position.set(p.x+18,24,p.y+18);cam.lookAt(p.x,.9,p.y);updateDistrict(p.x,p.y,Math.max(30,cam.right+17));
   for(const f of buildings){const near=f.minx<p.x+45&&f.maxx>p.x-45&&f.minz<p.y+45&&f.maxz>p.y-45;const cover=near&&p.x>=f.minx-3&&p.x<=f.maxx&&p.y>=f.minz-3&&p.y<=f.maxz;const cut=f.shop&&(p.inside||Math.hypot(p.x-222,p.y-73.5)<5);for(const part of f.parts)part.visible=near&&(cut?f.backWalls.has(part):!cover);}
   usableCar.position.set(p.car.x,0,p.car.y);usableCar.rotation.y=p.car.angle;survivor.root.visible=!p.driving;hinge.visible=!p.brokenDoor;hinge.rotation.y=p.door?1.42:0;boards.forEach((b,i)=>b.visible=i<p.boards);light.position.set(p.x-23,42,p.y+14);light.target.position.set(p.x,0,p.y);light.intensity=night?.78:wet?1.5:2.4;animateStreetActor(survivor,p,t-previous,t,shove,working);animateStreetActor(infected,e,t-previous,t,false,false);if(second)animateStreetActor(wanderer,second,t-previous,t,false,false);previous=t;
   rain.visible=wet;if(wet){for(let i=0;i<420;i++){const j=i*6,x=p.x+((i*31.137)%30)-15,z=p.y+((i*63.247)%30)-15,y=10-((i*.341+t*.011)%10);drops.set([x,y,z,x+.05,y-.45,z+.05],j);}rainGeo.attributes.position.needsUpdate=true;}
   renderer.render(scene,cam);
 };
 render.screen=screen;render.groundPoint=groundPoint;
 render.zoomBy=factor=>{zoom=Math.max(.68,Math.min(1.9,zoom*factor));lastW=0;};
 return render;
}
