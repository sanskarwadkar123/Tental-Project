"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {useAuth} from "@/components/auth/auth-provider";
import {apiFetch} from "@/lib/api";
import css from "../sales/sales.module.css";

type Doc={_id:string;__v:number;tenant:string;site:string;type:string;state:string;payload:string;area:number;
 terms:{rent:number;deposit:number;start:string;end:string;landlord:string;details:string};
 signature?:{name:string;at:string}};
type Data={broker?:string;referrals:{id:string;fee:number;stage:string;paidAt?:string}[];documents:Doc[]};
const money=(n:number)=>"₹"+n.toLocaleString("en-IN");
async function request(body?:object){
 const r=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/portal"+(body?"/respond":""),{cache:"no-store",
   ...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const result=await r.json();
 if(!r.ok)throw Error(result.message||"Unable to open portal.");
 return result;
}
function base64(bytes:ArrayBuffer){return btoa(String.fromCharCode(...new Uint8Array(bytes)))}
export default function Portal(){
 const {ready,user}=useAuth();
 const [data,set]=useState<Data>(),[busy,lock]=useState(false),[message,say]=useState("");
 const allowed=user?.role==="Tenant"||user?.role==="Landlord";
 useEffect(()=>{
   let active=true;set(undefined);
   if(allowed)request().then(x=>{if(active)set(x)}).catch(e=>{if(active)say(e.message)});
   return ()=>{active=false};
 },[allowed,user?.id]);
 async function decide(e:FormEvent<HTMLFormElement>,d:Doc){
   e.preventDefault();
   const f=new FormData(e.currentTarget),name=String(f.get("name")).trim(),action=String(f.get("action"));
   if(!confirm(action+" this "+d.type+" for "+d.tenant+"? This decision will be recorded."))return;
   lock(true);say("");
   try{
     const body={id:d._id,version:d.__v,action,name,consent:true};
     if(action==="Sign"){
       const keys=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
       const text=new TextEncoder().encode(JSON.stringify([d.payload,name,"Sign"]));
       const signature=base64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},keys.privateKey,text));
       const key=base64(await crypto.subtle.exportKey("spki",keys.publicKey));
       await request({...body,key,signature});
     }else await request(body);
     set(await request());say("Your decision was recorded.");
   }catch(err){say(err instanceof Error?err.message:"Check your connection and refresh.")}
   finally{lock(false)}
 }
 if(!ready)return <main>Loading portal…</main>;
 if(!allowed)return <main className={css.page}><h1>Ricozz portal</h1><Link href="/login">Sign in with your linked account →</Link></main>;
 return <main className={css.page}>
   <header><strong>RICOZZ / PORTAL</strong><Link href={user?.role==="Tenant"?"/customers":"/landlord/dashboard"}>Back to offices</Link></header>
   {message&&<p className={css.status} role="status">{message}</p>}
   {!data&&!message&&<p>Loading portal…</p>}
   {data?.broker&&<><h1>Broker dashboard</h1><p>{data.broker} · Referral fees</p>
    <div className={css.stats}>{["All","Won","Due","Paid"].map(k=>{
      const rows=data.referrals.filter(r=>k==="All"||(k==="Paid"?!!r.paidAt:r.stage==="Won"&&(k==="Won"||!r.paidAt)));
      return <span key={k}>{k}<b>{["All","Won"].includes(k)?rows.length:money(rows.reduce((n,r)=>n+r.fee,0))}</b></span>
    })}</div>
    {data.referrals.map(r=><article key={r.id}><b>Referral {r.id.slice(-8)}</b> · {r.stage} · {money(r.fee)} · {r.paidAt?"Paid "+r.paidAt.slice(0,10):r.stage==="Won"?"Due":"Conditional"}</article>)}</>}
   {user?.role==="Landlord"&&!data?.broker&&data&&<p>No broker account linked.</p>}
   {user?.role==="Tenant"&&<><h1>My proposals</h1>
    {data&&!data.documents.length&&<p>No documents shared with you yet.</p>}
    {data?.documents.map(d=><article key={d._id+d.__v}>
      <header><strong>{d.type} · {d.state}</strong>{d.tenant}</header>
      <h2>{d.site}</h2><p>{d.area} sq ft · Landlord · {d.terms.landlord}</p>
      <p>{money(d.terms.rent)} / month · {money(d.terms.deposit)} deposit</p>
      <p>{d.terms.start} to {d.terms.end}</p>
      <p style={{whiteSpace:"pre-wrap"}}>{d.terms.details}</p>
      <small>Reference {d._id} · Version {d.__v}</small>
      {d.signature&&<p>Signed by {d.signature.name} · {d.signature.at.slice(0,10)} <a download={"receipt-"+d._id+".json"} href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(d.signature))}>Download signature receipt</a></p>}
      {["Shared","Accepted"].includes(d.state)&&<form onSubmit={e=>void decide(e,d)}>
        <label>Full name<input required minLength={2} maxLength={100} name="name"/></label>
        <label>Decision<select name="action" required><option value="">Choose</option>{d.state==="Shared"?<><option>Accept</option><option>Decline</option></>:<option>Sign</option>}</select></label>
        <label className={css.full}><input type="checkbox" required/> I am authorised to record this decision for {d.tenant}. {d.state==="Accepted"?"I consent to electronically signing these displayed terms with a browser-generated key.":"I have reviewed these terms."}</label>
        <p className={css.full}>This records your decision on this terms summary only. Complete any separate agreement with your consultant.</p>
        <button disabled={busy}>Confirm decision</button>
      </form>}
    </article>)}</>}
 </main>
}
