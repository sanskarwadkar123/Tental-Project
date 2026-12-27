import { useState, useEffect, lazy, Suspense, type ReactNode } from "react";
import { MapPinned, Sparkles, LayoutGrid, Columns3, Star } from "lucide-react";
import Link from "next/link";
import type { Listing } from "./data";
import {Locate} from "./location";
import type {Pin} from "./geo";
import css from "./shop.module.css";

const OfficeMap=lazy(()=>import("./office-map"));
const money=(n:number)=>"₹"+n.toLocaleString("en-IN");
const address=(x:Listing)=>[x.locality,x.city].filter(Boolean).join(", ");
const quality=(x:Listing)=>Number(!!x.photos?.length)*4+Number(!!x.description)+Number(!!x.furnishing)+Number(!!x.locality);
const views=[["Browse",LayoutGrid],["Featured offices",Star],["For you",Sparkles],["Map search",MapPinned],["Compare",Columns3]] as const;
type View=typeof views[number][0];
const measures:[string,(x:Listing)=>string][]=[
  ["Location",address],["Rent / month",x=>money(x.rent)],["Area",x=>x.area.toLocaleString("en-IN")+" sq ft"],
  ["Rent / sq ft",x=>money(Math.round(x.rent/x.area))],["Lowest offer",x=>money(Math.ceil(x.rent*965/1000))],
  ["Furnishing",x=>x.furnishing||"Unspecified"],["Photos",x=>String(x.photos?.length||0)]
];
type Props={origin:Pin|null;onOrigin:(p:Pin|null)=>void;browseVersion:number;rows:Listing[];visible:Listing[];account:string;card:(x:Listing,extra?:ReactNode)=>ReactNode};
export default function Shop({origin,onOrigin,browseVersion,rows,visible,account,card}:Props){
  const [limit,setLimit]=useState(12);
  const [view,setView]=useState<View>("Browse");
  useEffect(()=>setView("Browse"),[browseVersion]);
  const [chosen,setChosen]=useState<string[]>([]);
  const [city,setCity]=useState("");
  const [area,setArea]=useState("");

  const [preferred,setPreferred]=useState("");
  const [budget,setBudget]=useState("");
  const key="ricozz:preferences:"+account;
  useEffect(()=>{
    try{
      const obj=JSON.parse(localStorage.getItem(key)||"{}");
      if(typeof obj.city==="string")setPreferred(obj.city);
      if(typeof obj.budget==="string")setBudget(obj.budget);
    }catch{/* Storage can be unavailable in private browsing. */}
  },[key]);
  function prefer(city:string,budget:string){
    setPreferred(city);setBudget(budget);
    try{localStorage.setItem(key,JSON.stringify({city,budget}));}catch{/* Keep this session's filters. */}
  }
  const selected=rows.filter(x=>chosen.includes(x._id));
  function toggle(id:string){
    const ids=selected.map(x=>x._id);
    setChosen(ids.includes(id)?ids.filter(i=>i!==id):[...ids,id].slice(0,3));
  }
  const counts=new Map<string,number>();
  for(const x of visible)counts.set(x.city,(counts.get(x.city)||0)+1);
  const localities=Array.from(new Set(visible.filter(x=>x.city===city).map(x=>x.locality).filter(Boolean)));
  useEffect(()=>{setLimit(12)},[view,city,area,browseVersion]);
  const history=rows.filter(x=>x.saved||x.enquired);
  function score(x:Listing){
    const matches=history.map(y=>
      (x.city===y.city?4:0)+(x.locality&&x.locality===y.locality?2:0)+
      (x.furnishing&&x.furnishing===y.furnishing?1:0)+
      (Math.abs(x.rent-y.rent)<=y.rent*.2?3:0)+(Math.abs(x.area-y.area)<=y.area*.2?2:0));
    return Math.max(0,...matches)+(preferred===x.city?8:0)+(budget&&x.rent<=Number(budget)?6:0);
  }
  const top=visible.map(x=>({x,quality:quality(x)})).sort((a,b)=>b.quality-a.quality||a.x.rent/a.x.area-b.x.rent/b.x.area).slice(0,6).map(item=>item.x);
  const picks=visible.filter(x=>!x.saved&&!x.enquired&&(!budget||x.rent<=Number(budget))).map(x=>({x,points:score(x)})).filter(({points})=>points>0)
    .sort((a,b)=>b.points-a.points || (b.x.reviews?.average??0)-(a.x.reviews?.average??0)).slice(0,6).map(({x})=>x);
  const results=view==="Featured offices"?top:view==="For you"?picks:view==="Map search"?
    visible.filter(x=>!city||(city===x.city&&(!area||area===x.locality))):visible;
  return <div className={css.shop}>
    <div className={css.modes} role="group" aria-label="Office views">{views.map(([name,Icon])=>
      <button key={name} aria-pressed={name===view} onClick={()=>setView(name)}><Icon size={17}/>{name}{name==="Compare"?" ("+selected.length+")":""}</button>)}</div>
    {view==="Compare"?<>
      <h2>Compare offices</h2>
      <p>Select up to three offices. Scroll across to view all columns.</p>
      {selected.length>0&&<div className={css.scroll}><table>
        <thead><tr><th>Office</th>{selected.map(x=><th key={x._id}><Link href={"/listings/"+x._id}>{x.title} ↗</Link>
          <button onClick={()=>toggle(x._id)}>Remove</button></th>)}</tr></thead>
        <tbody>{measures.map(([label,fn])=><tr key={label}><th>{label}</th>{selected.map(x=><td key={x._id}>{fn(x)}</td>)}</tr>)}</tbody>
      </table></div>}
      <button onClick={()=>setView("Browse")}>Browse offices</button>
    </>:<>
      {view==="Map search"&&<>
        <p>Choose an orange entrance pin to see nearby metro stations and directions. Distances are straight-line estimates.</p>
        {results.some(x=>!x.pin)&&<p>Offices awaiting an entrance pin appear in the list only.</p>}
        {results.some(x=>x.pin)&&<>
          <Locate origin={origin} onChange={onOrigin}/>
          <Suspense fallback={<p>Loading map…</p>}><OfficeMap origin={origin} pins={JSON.stringify(results.filter(x=>x.pin).map(x=>({id:x._id,title:x.title,...x.pin})))}/></Suspense>
        </>}
        <div className={css.fields}>
          <label>Map city<select aria-label="Map city" value={city} onChange={e=>{setCity(e.target.value);setArea("");}}>
            <option value="">All cities</option>{Array.from(new Set([...counts.keys(),city])).filter(Boolean).map(c=><option key={c} value={c}>{c} ({counts.get(c)||0})</option>)}
          </select></label>
          <label>Locality<select aria-label="Locality" disabled={!city} value={area} onChange={e=>setArea(e.target.value)}>
            <option value="">All localities</option>{localities.map(a=><option key={a}>{a}</option>)}
          </select></label>
          {city&&<a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent([area,city,"India"].filter(Boolean).join(", "))}>Explore area ↗</a>}
        </div>
      </>}
      {view==="For you"&&<>
        <h2>Recommended for you</h2>
        <p>Discover similar offices based on your saves and enquiries. Set a preferred city or monthly limit on this device to refine your results.</p>
        <div className={css.fields}>
          <label>Preferred city<select aria-label="Preferred city" value={preferred} onChange={e=>prefer(e.target.value,budget)}>
            <option value="">Any city</option>{Array.from(new Set([...rows.map(x=>x.city),preferred])).filter(Boolean).map(c=><option key={c}>{c}</option>)}
          </select></label>
          <label>Monthly limit (₹)<input type="number" min="1" value={budget} onChange={e=>prefer(preferred,e.target.value)}/></label>
          <button onClick={()=>prefer("","")}>Clear preferences</button>
        </div>
        {!picks.length&&<p>No new matches yet. Try changing your preferences or saving an office.</p>}
      </>}
      {view==="Featured offices"&&<p>Up to six picks prioritise photos and complete listing details, then lower rent per square foot.</p>}
      {view==="Map search"&&!results.length&&<p>No matching offices in this area. Try another city or locality.</p>}
      {view==="Browse"&&<h2>Results · {results.length}</h2>}
      <section>{results.slice(0,limit).map(x=>card(x,<div className={css.action}>
        {top.includes(x)&&<span>★ Featured</span>}
        {picks.includes(x)&&<span>For you</span>}
        <label><input type="checkbox" checked={chosen.includes(x._id)} disabled={selected.length>=3&&!chosen.includes(x._id)} onChange={()=>toggle(x._id)}/> Compare</label>
      </div>))}</section>
      {results.length>limit&&<button className={css.more} onClick={()=>setLimit(n=>n+12)}>Show more offices · {results.length-limit} remaining</button>}
      {!!selected.length&&<div className={css.tray}><b>{selected.length} of 3 selected</b><button onClick={()=>(setView("Compare"),document.getElementById("results")?.scrollIntoView())}>Compare now</button></div>}
    </>}
  </div>;
}
