"use client";
import {useState,useEffect,type FormEvent} from "react";
import Link from "next/link";
import {ArrowUpRight,Building2,Heart,CalendarDays,MessageSquare,ShieldCheck,FileText,Mail,ArrowRight} from "lucide-react";
import {useAuth} from "@/components/auth/auth-provider";
import {apiFetch} from "@/lib/api";
import {request,type Listing} from "../listings/data";
import s from "../home/home.module.css";

type Preferences={displayName:string;city:string;locality:string;minArea:number;maxRent:number;furnishing:string};
type Profile={name:string;email:string;company?:string;review?:string;verified:boolean;preferences?:Preferences};
async function profile(body?:Preferences){
 const r=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/portal/profile",{
  cache:"no-store",...(body?{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error("Could not "+(body?"save":"load")+" your profile. Please retry.");
 return r.json();
}
export default function ProfilePage(){
 const {ready,user,signOut}=useAuth();
 const [data,set]=useState<Profile>(),[rows,list]=useState<Listing[]>(),[message,say]=useState(""),[busy,lock]=useState(false);
 useEffect(()=>{
  if(!ready)return;
  if(!user){location.replace("/offices?login=1&next=profile");return}
  if(user.role!=="Tenant"){location.replace("/account");return}
  let active=true;
  profile().then(r=>{if(active)set(r)}).catch(e=>{if(active)say(e.message)});
  request().then(r=>{if(active)list(r.data)}).catch(()=>{if(active)say("Office counts unavailable. You can still open your lists.")});
  return ()=>{active=false};
 },[user,ready]);
 if(!data||user?.role!=="Tenant")return <main className={s.page}><p role="status">{message||"Loading your profile…"}</p>{message&&<button onClick={()=>location.reload()}>Retry</button>}</main>;
 const p=data.preferences,name=p?.displayName||data.name;
 const query=new URLSearchParams({q:[p?.city,p?.locality].filter(Boolean).join(" "),minArea:String(p?.minArea||""),maxRent:String(p?.maxRent||""),furnishing:p?.furnishing||""});
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  const text=(key:string)=>String(f.get(key)||"").trim();
  lock(true);say("");
  try{
    const {preferences}=await profile({displayName:text("displayName"),city:text("city"),locality:text("locality"),minArea:Number(text("minArea")),maxRent:Number(text("maxRent")),furnishing:text("furnishing")});
    set(old=>old&&({...old,preferences}));say("Preferences saved.");
  }catch(err){say((err as Error).message)}
  finally{lock(false)}
 }
 return <main className={s.page} data-customer-profile="true">
  <header className={s.nav}><Link href="/home"><strong><Building2/> RICOZZ</strong></Link><Link href="/customers">Browse offices <ArrowRight size={16}/></Link></header>
  <section className={s.identity}><span>{name.trim().split(/\s+/).slice(0,2).map(w=>w.at(0)).join("").toUpperCase()}</span>
   <div><small>CUSTOMER PROFILE</small><h1>{name}</h1><p>{data.email}</p></div>
   <button onClick={signOut}>Sign out</button>
  </section>
  <div className={s.columns}>
    <section className={s.panel}>
      <h2>My office preferences</h2><p>Save your search criteria here. Leave a field blank to keep your options open.</p>
      <form onSubmit={save}>
       <div className={s.fields}>
        <label>Preferred name<input required minLength={2} maxLength={80} name="displayName" defaultValue={name}/></label>
        <label>City<input maxLength={80} name="city" defaultValue={p?.city} placeholder="Pune"/></label>
        <label>Locality<input maxLength={80} name="locality" defaultValue={p?.locality} placeholder="Baner"/></label>
        <label>Furnishing<select name="furnishing" defaultValue={p?.furnishing}>{["","Furnished","Semi-furnished","Unfurnished"].map(x=><option key={x} value={x}>{x||"Any"}</option>)}</select></label>
        <label>Minimum area (sq ft)<input type="number" min={1} max={100000000} name="minArea" defaultValue={p?.minArea||""}/></label>
        <label>Monthly budget (₹)<input type="number" min={1} max={10000000000} name="maxRent" defaultValue={p?.maxRent||""}/></label>
       </div>
       <button className={s.primary} disabled={busy}>{busy?"Saving…":"Save preferences"}</button>
       {message&&<p role="status">{message}</p>}
      </form>
      {p&&<Link style={{marginTop:20}} href={"/customers?"+query}>Search with saved preferences <ArrowRight/></Link>}
    </section>
    <aside className={s.panel}>
      <h2>My activity</h2>
      {([
       [Heart,"Saved offices"+(rows?" · "+rows.filter(x=>x.saved).length:""),"/customers?view=Saved"],
       [Mail,"Enquired offices"+(rows?" · "+rows.filter(x=>x.enquired).length:""),"/customers?view=Enquired"],
       [CalendarDays,"Visits and enquiries","/enquiries"],
       [MessageSquare,"Rent negotiations","/rent-chat"],
       [FileText,"Proposals and signatures","/portal"]
      ] as const).map(([Icon,label,url])=><Link key={String(url)} href={String(url)}><Icon size={18}/>{String(label)}<ArrowUpRight size={16}/></Link>)}
      <h3>{data.company||"Company & security"}</h3>
      <p>{data.verified?"Email verified":"Email verification pending"} · {data.review?"Company review · "+data.review:"Company details not submitted"}</p>
      <Link href="/account"><ShieldCheck size={18}/>Manage account security <ArrowUpRight size={16}/></Link>
    </aside>
  </div>
 </main>
}
