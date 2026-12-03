const sedan = (() => {
  function initialise(p){
    p.car??={x:219.7,y:89,angle:.27,fuel:70};
    p.car.speed=0;p.car.engine=false;p.carKey??=false;p.driving??=false;
  }
  function point(car,side,length){
    return {x:car.x+side*Math.cos(car.angle)+length*Math.sin(car.angle),
            y:car.y-side*Math.sin(car.angle)+length*Math.cos(car.angle)};
  }
  function occupies(car,x,y){
    const dx=x-car.x,dy=y-car.y;
    return Math.abs(dx*Math.cos(car.angle)-dy*Math.sin(car.angle))<.95
      && Math.abs(dx*Math.sin(car.angle)+dy*Math.cos(car.angle))<2.06;
  }
  function drive(p,steer,throttle,dt,clear){
    const car=p.car;
    if(!car.engine)return;
    car.fuel=Math.max(0,car.fuel-dt*(.012+Math.abs(car.speed)*.009));
    if(!car.fuel){car.speed=0;car.engine=false;return;}
    const power=throttle===0?0:Math.sign(throttle)!==Math.sign(car.speed)&&Math.abs(car.speed)>.2?5.5:2.8;
    car.speed=Math.min(8,Math.max(-3,car.speed+throttle*power*dt));
    if(!throttle)car.speed=Math.sign(car.speed)*Math.max(0,Math.abs(car.speed)-1.8*dt);
    const angle=car.angle-steer*Math.sign(car.speed)*Math.min(1.6,Math.abs(car.speed)*.36)*dt;
    const proposed={angle,x:car.x+Math.sin(angle)*car.speed*dt,y:car.y+Math.cos(angle)*car.speed*dt};
    for(const side of [-.9,.9])for(const length of [-1.95,0,1.95]){
      const q=point(proposed,side,length);if(!clear(q.x,q.y)){car.speed=0;return;}
    }
    Object.assign(car,proposed);p.x=car.x;p.y=car.y;
  }
  return {initialise,point,occupies,drive};
})();
