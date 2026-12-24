import stations from "./metro.json";
export type Pin={lat:number;lng:number};
const radians=Math.PI/180;
export function km(a:Pin,b:Pin){
  const h=Math.sin((a.lat-b.lat)*radians/2)**2+
    Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin((a.lng-b.lng)*radians/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
function closest(pin:Pin){
  return stations.filter(s=>Math.abs(s.lat-pin.lat)<.1)
    .map(s=>({...s,distance:km(s,pin)})).filter(s=>s.distance<=10)
    .sort((a,b)=>a.distance-b.distance).slice(0,3);
}
const cache=new WeakMap<Pin,ReturnType<typeof closest>>();
export function nearby(pin:Pin){
  const previous=cache.get(pin);
  if(previous)return previous;
  const stations=closest(pin);
  cache.set(pin,stations);
  return stations;
}
export function distance(n:number){
  return n<1?Math.round(n*1000)+" m":n.toFixed(1)+" km";
}
export function route(to:Pin,from?:Pin){
  return "https://www.google.com/maps/dir/?api=1&destination="+to.lat+","+to.lng+
    (from?"&origin="+from.lat+","+from.lng+"&travelmode=walking":"");
}
