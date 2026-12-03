const refuge = (() => {
  const door = {x:222, y:73.5};
  const tools = {x:232, y:70};
  const crate = {x:226.6, y:73};
  const maxBoards = 4;
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const nearDoor = p => dist(p,door)<2.8;
  function contains(points,x,y){
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[i],[c,d]=points[j];
      if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }
    return inside;
  }
  function initialise(p){
    p.planks??=0;p.nails??=0;p.hammer??=false;p.boards??=0;p.workbenchLooted??=false;
    p.doorWear??=0;p.boardWear??=0;p.brokenDoor??=false;p.sneaking=false;
    p.inside=contains(braga[41].points,p.x,p.y);
  }
  function buildReason(p){
    if(!nearDoor(p))return 'Dekati pintu Toko Braga.';
    if(p.brokenDoor)return 'Kusen pintu sudah jebol.';
    if(p.boards>=maxBoards)return 'Empat papan sudah terpasang.';
    if(!p.hammer||p.planks<1||p.nails<2)return 'Ambil palu, papan, dan paku dari rak perkakas.';
    return '';
  }
  function install(p){if(buildReason(p)||p.door)return false;p.boards++;p.planks--;p.nails-=2;return true;}
  function thump(p,dt){
    if(p.boards){p.boardWear+=dt;if(p.boardWear>=6){p.boardWear=0;p.boards--;return 'Satu papan barikade patah.';}}
    else if(!p.door){p.doorWear+=dt;if(p.doorWear>=10){p.brokenDoor=true;p.door=true;return 'Pintu toko jebol!';}}
    return '';
  }
  return {door,tools,crate,nearDoor,dist,contains,initialise,buildReason,install,thump,maxBoards};
})();
