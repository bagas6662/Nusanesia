function districtRenderer(T,scene,features){
  const cells=new Map(),loaded=new Map(),mats=nusaTiles.names.map(n=>nusaTiles.material(T,n));
  const size=64;
  features.forEach((f,i)=>{
    const xs=f.points.map(p=>p[0]),zs=f.points.map(p=>p[1]);
    for(let x=Math.floor(Math.min(...xs)/size);x<=Math.floor(Math.max(...xs)/size);x++)
      for(let z=Math.floor(Math.min(...zs)/size);z<=Math.floor(Math.max(...zs)/size);z++){
        const k=x+','+z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i);
      }
  });
  function build(f,id){
    const root=new T.Group(),batches=new Map();
    function face(slot,points,uv,indices){
      if(!batches.has(slot))batches.set(slot,{pos:[],uv:[],ind:[]});const b=batches.get(slot),base=b.pos.length/3;
      b.pos.push(...points.flat());b.uv.push(...uv.flat());for(const i of indices)b.ind.push(base+i);
    }
    function strip(a,b,width,h,slot){
      const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(!l)return;
      const nx=dz/l*width/2,nz=-dx/l*width/2;
      const p=[[a[0]+nx,h,a[1]+nz],[b[0]+nx,h,b[1]+nz],[b[0]-nx,h,b[1]-nz],[a[0]-nx,h,a[1]-nz]];
      face(slot,p,p.map(q=>[q[0]/3,q[2]/3]),[0,1,2,2,3,0]);
    }
    const points=f.points.filter((p,i,arr)=>i===0||p[0]!==arr[i-1][0]||p[1]!==arr[i-1][1]);
    if(f.type==='road'||f.type==='stream'){
      const w=f.type==='stream'?5:/primary|secondary/.test(f.class)?9:/footway|path|steps/.test(f.class)?1.9:f.name?5.6:3.4;
      for(let j=1;j<points.length;j++){
        if(f.type==='road')strip(points[j-1],points[j],w+1.4,.027,1);
        strip(points[j-1],points[j],w,f.type==='road'?.075:-.03,f.type==='road'?0:3);
      }
    }else if(points.length>=3){
      if(points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1])points.pop();
      const building=f.type==='building';
      const height=building?Math.min(9,f.levels||1+id%3)*3.2:f.type==='water'?-.035:-.055;
      const triangles=T.ShapeUtils.triangulateShape(points.map(p=>new T.Vector2(p[0],-p[1])),[]);
      face(building?4+id%2:f.type==='water'?3:2,points.map(([x,z])=>[x,height,z]),points.map(([x,z])=>[x/4,z/4]),triangles.flat());
      if(building)for(let j=0;j<points.length;j++){
        const [x,z]=points[j],[u,v]=points[(j+1)%points.length],w=Math.hypot(u-x,v-z)/7.2;
        face(8+id%4,[[x,0,z],[u,0,v],[u,height,v],[x,height,z]],[[0,0],[w,0],[w,Math.max(1,height/5.5)],[0,Math.max(1,height/5.5)]],[0,1,2,2,3,0]);
      }
    }
    for(const [slot,b] of batches){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));geo.setIndex(b.ind);geo.computeVertexNormals();const m=new T.Mesh(geo,mats[slot]);m.receiveShadow=true;m.castShadow=f.type==='building';root.add(m);}
    scene.add(root);return root;
  }
  let previous='';
  return function update(x,z,radius){
    const bounds=[Math.floor((x-radius)/size),Math.floor((z-radius)/size),Math.floor((x+radius)/size),Math.floor((z+radius)/size)];
    const key=bounds.join(',');if(key===previous)return;previous=key;
    const visible=new Set();
    for(let i=bounds[0];i<=bounds[2];i++)for(let j=bounds[1];j<=bounds[3];j++)for(const id of cells.get(i+','+j)||[])visible.add(id);
    for(const [id,root] of loaded)if(!visible.has(id)){scene.remove(root);for(const child of root.children)child.geometry.dispose();loaded.delete(id);}
    for(const id of visible)if(!loaded.has(id))loaded.set(id,build(features[id],id));
  };
}
