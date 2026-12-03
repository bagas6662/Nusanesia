// Original district tile artwork. Each cell is 64 pixels square.
const nusaTiles=(()=>{
  const names=['aspal','paving','rumput','air','genting','seng','lantai','kerikil','ruko','bengkel','rumah','gudang'];
  const atlas=document.createElement('canvas');atlas.width=256;atlas.height=192;
  const tiles=new Map();
  names.forEach((name,index)=>{
    const tile=document.createElement('canvas');tile.width=tile.height=64;
    const g=tile.getContext('2d');let seed=8041+index;
    const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
    function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
    const bg=['#4b4a47','#948d79','#586348','#496867','#976e57','#79847f','#bbb195','#877862','#b8ab88','#9da69a','#c3af93','#879190'][index];
    rect(0,0,64,64,bg);
    if(name==='paving'||name==='lantai'){
      const size=name==='paving'?8:16;
      for(let y=0;y<64;y+=size)for(let x=-size;x<64;x+=size){
        const xx=x+(name==='paving'&&(y/size)%2?4:0);rect(xx,y,size,1,'#766e5f');rect(xx,y,1,size,'#776f60');rect(xx+1,y+1,size-1,1,'#c4b99c');
      }
    }else if(name==='genting'||name==='seng'){
      for(let x=0;x<64;x+=8){rect(x,0,2,64,name==='genting'?'#654c40':'#485653');rect(x+2,0,1,64,name==='genting'?'#c29877':'#a5afa2');}
      for(let y=0;y<64;y+=16)rect(0,y,64,1,'#635e51');
    }else if(index>=8){
      const frame=['#dbceb0','#c4c6b5','#e5d2b3','#9da79e'][index-8];
      rect(0,2,64,3,frame);rect(0,33,64,3,'#645e54');rect(0,61,64,3,'#5b594e');
      for(let x=3;x<63;x+=16){rect(x,8,12,20,frame);rect(x+2,10,8,15,'#455653');rect(x+3,11,2,6,'#83938b');rect(x+6,10,1,15,frame);rect(x,27,13,2,'#756e60');}
      if(index===10){
        rect(4,39,15,22,'#6f6351');rect(6,41,11,17,'#94806a');rect(15,50,2,2,'#d6bd85');
        for(const x of [25,44]){rect(x,41,15,15,frame);rect(x+2,43,11,10,'#51615a');rect(x+7,42,1,11,frame);}
      }else{
        for(const x of [2,33]){rect(x,39,29,23,'#5a5d54');rect(x+2,41,25,19,'#82867a');for(let y=42;y<60;y+=3)rect(x+2,y,25,1,'#62695f');}
        rect(1,30,62,7,index===8?'#675747':index===9?'#56665c':'#596264');
        rect(4,33,17,1,frame);rect(23,32,6,2,frame);rect(31,33,10,1,frame);
      }
    }
    const n=index>=8?95:180;
    for(let i=0;i<n;i++){
      const x=rnd(64),y=rnd(64);rect(x,y,name==='air'?2+rnd(6):1+rnd(2),1,rnd(2)?'rgba(29,35,29,.17)':'rgba(230,221,188,.15)');
      if(name==='rumput'&&i%5===0)rect(x+1,y-1,1,2,'#74805a');
    }
    if(name==='aspal'){for(let i=0;i<13;i++)rect(21+i,28+(i>>2),2,1,'#393a37');}
    tiles.set(name,tile);atlas.getContext('2d').drawImage(tile,index%4*64,Math.floor(index/4)*64);
  });
  function material(T,name){const tex=new T.CanvasTexture(tiles.get(name));tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapLinearFilter;return new T.MeshStandardMaterial({map:tex,roughness:1,side:T.DoubleSide});}
  return {atlas,names,material};
})();
