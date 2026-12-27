import { useState, useRef, useEffect } from "react";
import type {Map as LeafletMap, Marker} from "leaflet";
import "leaflet/dist/leaflet.css";
import {nearby,route,distance,km,type Pin} from "./geo";
import css from "./location.module.css";

export function Locate({origin,onChange}:{origin:Pin|null;onChange:(p:Pin|null)=>void}){
  const [status,report]=useState("");
  return <div className={css.buttons}>
    <button type="button" disabled={status==="Getting location…"} onClick={()=>{
      if(origin){onChange(null);report("");return}
      if(!navigator.geolocation){report("Location unavailable. Use metro distances instead.");return}
      report("Getting location…");
      navigator.geolocation.getCurrentPosition(({coords})=>{
        onChange({lat:coords.latitude,lng:coords.longitude});report("");
      },()=>report("Location permission unavailable. Metro distances still work."),{enableHighAccuracy:true,timeout:12000});
    }}>{origin?"Clear my location":"Use my location"}</button>
    {status&&<span role="status">{status}</span>}
  </div>
}

export function LocationMap({pin,change,city}:{pin?:Pin|null;change?:(p:Pin|null)=>void;city?:string}){
  const ref=useRef<HTMLDivElement>(null);
  const map=useRef<LeafletMap|null>(null);
  const marker=useRef<Marker|null>(null);
  const [error,setError]=useState("");
  const [ready,setReady]=useState(false);
  const [origin,setOrigin]=useState<Pin|null>(null);
  const [gps,setGps]=useState("");
  useEffect(()=>{
    let stopped=false;
    void import("leaflet").then(L=>{
      if(stopped||!ref.current)return;
      const m=L.map(ref.current,{scrollWheelZoom:false}).setView([21,79],4);
      map.current=m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
        attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19
      }).on("tileerror",()=>{if(!stopped)setError("Map tiles unavailable. Coordinates and directions still work.");}).addTo(m);
      if(change)m.on("click",e=>{
        const {lat,lng}=e.latlng.wrap();
        change({lat:+lat.toFixed(6),lng:+lng.toFixed(6)});
      });
      marker.current=L.marker([0,0],{title:"Office entrance",icon:L.divIcon({className:css.dot,iconSize:[22,22]})});
      setReady(true);
    }).catch(()=>{if(!stopped)setError("Unable to load map. Use coordinates instead.");});
    return ()=>{stopped=true;map.current?.remove();map.current=null;marker.current=null;};
  },[change]);
  useEffect(()=>{
    const m=map.current;
    if(!m||!ready)return;
    if(pin){
      marker.current?.setLatLng(pin).addTo(m);
      m.setView(pin,Math.max(m.getZoom(),16),{animate:false});
    }else{
      marker.current?.remove();
      let cancelled=false;
      if(city)void import("./office-map").then(({point})=>{
        const center=point(city);
        if(!cancelled&&center)m.setView(center,12);
      });
      return ()=>{cancelled=true;};
    }
  },[pin,ready,city]);
  return <div className={css.box}>
    {change&&<>
      <h2>Office entrance · GPS pin required</h2>
      <p>Enter the city above, zoom in and tap the building entrance. Customers can see this pin after approval. Only use GPS while at the office.</p>
    </>}
    <div ref={ref} className={css.map} aria-label="Office location map"/>
    {error&&<p role="alert">{error}</p>}
    {change&&<div className={css.buttons}>
      <button type="button" onClick={()=>{
        if(!navigator.geolocation){setGps("GPS unavailable. Choose a point on the map.");return;}
        setGps("Finding location…");
        navigator.geolocation.getCurrentPosition(({coords})=>{
          if(!ref.current)return;
          change({lat:+coords.latitude.toFixed(6),lng:+coords.longitude.toFixed(6)});
          setGps("GPS accuracy ±"+Math.round(coords.accuracy)+" m. Check the pin before submitting.");
        },()=>setGps("Location unavailable. Tap the map or enter coordinates."),{enableHighAccuracy:true,timeout:12000});
      }}>Use current location</button>
      <button type="button" onClick={()=>change(null)}>Clear pin</button>
    </div>}
    {!change&&pin&&<>
      <Locate origin={origin} onChange={setOrigin}/>
      {origin&&<p>{distance(km(pin,origin))} from you · straight line</p>}
    </>}
    {gps&&<p role="status">{gps}</p>}
    {pin?<><p>{pin.lat}, {pin.lng} · <a href={route(pin)} rel="noopener noreferrer" target="_blank">Directions ↗</a></p>
      <Metro pin={pin}/></>:<p>Select the office entrance or enter both coordinates before submitting.</p>}
  </div>;
}

function Metro({pin}:{pin:Pin}){
  const stations=nearby(pin);
  return <div className={css.metro}>
    <b>Nearby metro · straight-line distances</b>
    {stations.length?stations.map(s=><p key={s.name+s.lat+s.lng}>
      {s.name} · {s.system} · {distance(s.distance)} · <a href={route(s,pin)} target="_blank" rel="noreferrer">Walking route ↗</a>
    </p>):<p>No mapped station within 10 km.</p>}
    <small>Station data from 17 Nov 2026 · <a href="https://bharatlas.com/view/urban_rail_stations">Bharatlas</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a></small>
  </div>;
}

export function PinEditor({initial,city}:{initial?:Pin|null;city:string}){
  const [lat,setLat]=useState(initial?.lat.toString()??"");
  const [lng,setLng]=useState(initial?.lng.toString()??"");
  const [change]=useState(()=>(p:Pin|null)=>{setLat(p?.lat.toString()??"");setLng(p?.lng.toString()??"");});
  const pin=lat&&lng&&(+lat!==0||+lng!==0)&&Math.abs(+lat)<=90&&Math.abs(+lng)<=180?{lat:+lat,lng:+lng}:null;
  return <div className={css.full}>
    <LocationMap city={city} pin={pin} change={change}/>
    <div className={css.inputs}>
      <label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" value={lat} required onChange={e=>setLat(e.target.value)}/></label>
      <label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" value={lng} required onChange={e=>setLng(e.target.value)}/></label>
    </div>
  </div>;
}
