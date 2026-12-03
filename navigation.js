// Search only the local streets visible at gameplay zoom.
function streetRoute(start, target, clear, reach=0.24) {
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  function passes(a,b){
    const count=Math.ceil(distance(a,b)/.32);
    let last=a;
    for(let i=1;i<=count;i++){
      const next={x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count};
      if(!clear(last,next))return false;
      last=next;
    }
    return true;
  }
  if(distance(start,target)<=reach)return [];
  if(reach<.5&&passes(start,target))return [target];
  const heap=[], visited=new Map();
  function push(n){let i=heap.length;heap.push(n);while(i){const j=(i-1)>>1;if(heap[j].score<=n.score)break;heap[i]=heap[j];i=j;}heap[i]=n;}
  function pop(){const n=heap[0],tail=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++;if(heap[j].score>=tail.score)break;heap[i]=heap[j];i=j;}heap[i]=tail;}return n;}
  const steps=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  push({...start,cost:0,score:0,ix:0,iy:0});visited.set('0,0',0);
  for(let tries=0;heap.length&&tries<4200;tries++){
    const n=pop(),remaining=distance(n,target);
    if(n.cost>visited.get(n.ix+','+n.iy))continue;
    if(remaining<=reach||reach<.5&&remaining<1.42&&passes(n,target)){
      const route=reach<.5?[target]:[];let cursor=n;
      while(cursor.parent){route.unshift({x:cursor.x,y:cursor.y});cursor=cursor.parent;}
      return route;
    }
    for(const [dx,dy] of steps){
      const ix=n.ix+dx,iy=n.iy+dy,k=ix+','+iy,cost=n.cost+Math.hypot(dx,dy);
      if(cost>distance(start,target)+32||cost>=(visited.get(k)??Infinity))continue;
      const next={x:start.x+ix,y:start.y+iy,ix,iy,cost,parent:n};
      if(!passes(n,next))continue;
      next.score=cost+Math.max(0,distance(next,target)-reach);visited.set(k,cost);push(next);
    }
  }
  return null;
}
