import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import cities from "./cities.json";
import {nearby,distance,km,route,type Pin} from "./geo";
import css from "./shop.module.css";

const index=new Map(Object.entries(cities));
const aliases=new Map([["bangalore","bengaluru"],["gurugram","gurgaon"],["bombay","mumbai"],["delhi ncr","delhi"],["madras","chennai"]]);
export function point(city:string){
  const key=city.split(",")[0].trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return index.get(aliases.get(key)||key) as [number,number]|undefined;
}

export default function OfficeMap({pins,origin}:{pins:string;origin:Pin|null}){
  const ref=useRef<HTMLDivElement>(null);
  const [failed,setFailed]=useState(false);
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
        const summary=document.createElement("div");
        summary.textContent=office.lat+", "+office.lng+(origin?" · "+distance(km(office,origin))+" from you":"");
        popup.append(summary);
        const stations=nearby(office);
        const metro=document.createElement("div");
        metro.textContent=stations.length?"Nearby metro · straight line":"No mapped metro within 10 km";
        popup.append(metro);
        for(const station of stations){
          const walk=document.createElement("a");
          walk.href=route(station,office);walk.target="_blank";walk.rel="noopener noreferrer";
          walk.textContent=station.name+" · "+distance(station.distance)+" ↗";
          popup.append(walk,document.createElement("br"));
        }
        const directions=document.createElement("a");
        directions.href=route(office);directions.target="_blank";directions.rel="noopener noreferrer";
        directions.textContent="Directions ↗";
        popup.append(directions,document.createElement("hr"));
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
        if(bounds.isValid())map.fitBounds(bounds,{padding:[65,62],maxZoom:17,animate:false});
        else map.setView([21,79],4);
      };
      fit();
      const observer=new ResizeObserver(fit);
      observer.observe(ref.current);
      cleanup=()=>{observer.disconnect();map.remove();};
    }).catch(()=>{if(!disposed)setFailed(true);});
    return ()=>{disposed=true;cleanup();};
  },[pins,origin]);
  return <>
    <div className={css.map} ref={ref} aria-label="Office entrance map"/>
    <small>Metro data · <a href="https://bharatlas.com/view/urban_rail_stations">Bharatlas</a> · © OpenStreetMap contributors (ODbL)</small>
    {failed&&<p>Map tiles unavailable. Use the directions links below.</p>}
  </>;
}
