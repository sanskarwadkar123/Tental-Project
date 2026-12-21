import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import cities from "./cities.json";
import css from "./shop.module.css";

const index=new Map(Object.entries(cities));
const aliases=new Map([["bangalore","bengaluru"],["gurugram","gurgaon"],["bombay","mumbai"],["delhi ncr","delhi"],["madras","chennai"]]);
export function point(city:string){
  const key=city.split(",")[0].trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return index.get(aliases.get(key)||key) as [number,number]|undefined;
}

export default function OfficeMap({counts,select,pins}:{counts:string;pins:string;select:(city:string)=>void}){
  const ref=useRef<HTMLDivElement>(null);
  const [failed,setFailed]=useState(false);
  const places:[string,number][]=JSON.parse(counts);
  const missing=places.filter(([city])=>!point(city));
  useEffect(()=>{
    let disposed=false;
    let cleanup=()=>{};
    setFailed(false);
    void import("leaflet").then(L=>{
      if(disposed||!ref.current)return;
      const map=L.map(ref.current,{scrollWheelZoom:false});
      cleanup=()=>map.remove();
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
        attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:18
      }).on("tileerror",()=>{if(!disposed)setFailed(true);}).addTo(map);
      const bounds=L.latLngBounds([]);
      for(const [city,count] of JSON.parse(counts) as [string,number][]){
        const pos=point(city);
        if(!pos)continue;
        bounds.extend(pos);
        const label=document.createElement("div");
        label.textContent=city+" · "+count;
        L.marker(pos,{title:city,icon:L.divIcon({className:css.pin,html:label,iconSize:[110,34],iconAnchor:[55,54]})})
          .addTo(map).on("click",()=>select(city));
      }
      type Office={id:string;title:string;lat:number;lng:number};
      const buildings=new Map<string,Office[]>();
      for(const office of JSON.parse(pins) as Office[]){
        const key=office.lat+","+office.lng;
        buildings.set(key,[...(buildings.get(key)||[]),office]);
      }
      for(const group of buildings.values()){
        const office=group[0];
        const pos:[number,number]=[office.lat,office.lng];
        bounds.extend(pos);
        const popup=document.createElement("div");
        for(const item of group){
          const link=document.createElement("a");
          link.href="/listings/"+item.id;
          link.textContent=item.title+" · View office ↗";
          popup.append(link,document.createElement("br"));
        }
        L.marker(pos,{title:office.title,icon:L.divIcon({className:css.entrance,iconSize:[24,24],html:group.length>1?String(group.length):""})})
          .addTo(map).bindPopup(popup,{maxHeight:180});
      }
      const fit=()=>{
        if(disposed)return;
        map.invalidateSize({animate:false});
        if(bounds.isValid())map.fitBounds(bounds,{padding:[65,62],maxZoom:pins==="[]"?11:17,animate:false});
        else map.setView([21,79],4);
      };
      fit();
      const observer=new ResizeObserver(fit);
      observer.observe(ref.current);
      cleanup=()=>{observer.disconnect();map.remove();};
    }).catch(()=>{if(!disposed)setFailed(true);});
    return ()=>{disposed=true;cleanup();};
  },[counts,select,pins]);
  return <>
    <div className={css.map} ref={ref} aria-label="Offices by city"/>
    <small>Approximate city centres · <a href="https://www.geonames.org/">GeoNames</a> via all-the-cities, rounded coordinates · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>
    {failed&&<p>Map tiles unavailable. Select a city below.</p>}
    {!!missing.length&&<p>Use the area selector for cities without pins, including {missing.map(([c])=>c).join(", ")}.</p>}
  </>;
}
