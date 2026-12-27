"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {useAuth} from "@/components/auth/auth-provider";
import {apiFetch} from "@/lib/api";
import css from "./sales.module.css";

const stages=["Research","Contacted","Qualified","Viewing","Negotiating","Won","Lost"];
const kinds=["Corporate","Owner","Leasing"];
const columns=["kind","company","city","locality","site","contact","source","evidence"];
type Row=Record<string,string>;
type Need={city:string;locality:string;minArea:number;maxArea:number;maxRent:number};
type Lead={blocked?:boolean;outreach?:{action:string;at:string;target:string;body:string;channel:string}[];_id:string;__v:number;kind:string;company:string;city:string;locality:string;site:string;contact:string;source:string;evidence:string;
  stage:string;assigned?:string;notes?:string;due?:string;need?:Need;history:{at:string;stage:string;note:string}[]};
type Office={description?:string;furnishing?:string;photos?:{_id:string}[];_id:string;title:string;city:string;locality?:string;area:number;rent:number};
type Deal={_id:string;billTo?:string;collectionDue?:string;closed:string;commission:number;payments:{at:string;amount:number}[]};
type Board={channels?:Record<string,boolean>;documents?:Commercial[];reviews?:Review[];brokers?:{_id:string;account?:string;__v:number;name:string;contact:string}[];referrals?:{_id:string;broker:string;lead:string;fee:number;paidAt?:string;reference?:string}[];leads:Lead[];team:{_id:string;name:string}[];inventory:Office[];revenue?:Deal[];
  requirements:{_id:string;title:string;preferredLocation:string;minimumArea:number;maximumArea:number;maximumBudget:number;minimumBudget:number}[]};
const money=(v:number)=>"₹"+v.toLocaleString("en-IN");
const date=(s:string)=>new Date(s).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"});
const norm=(s:string)=>s.toLowerCase().trim().replace(/hinjewadi/g,"hinjawadi").replace(/\s+/g," ");
const day=(v:Date)=>new Date(+v+19800000).toISOString().slice(0,10);
async function api(path="",method="GET",body?:object){
  const res=await apiFetch(process.env.NEXT_PUBLIC_API_URL+(path.startsWith("/portal/")?"":"/sales")+path,{cache:"no-store",method,
    ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const result=await res.json();
  if(!res.ok)throw Error(result.message||"Unable to load sales records.");
  return result;
}
function download(rows:string[][],name:string){
  const csv=rows.map(row=>row.map(x=>'"'+(/^\s*[=+@-]/.test(x)?"'":"")+x.replaceAll('"','""')+'"').join(",")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));a.download=name+".csv";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
async function parseFile(file:File){
  if(file.size>2*1024*1024)throw Error("Select a file below 2 MB.");
  let values:unknown[][];
  if(/\.xlsx$/i.test(file.name)){
    const {readSheet}=await import("read-excel-file/browser");
    values=await readSheet(file,1);
  }else{
    const {default:Papa}=await import("papaparse");
    const result=Papa.parse<string[]>(await file.text(),{skipEmptyLines:"greedy",delimitersToGuess:[",","\t",";"]});
    if(result.errors.length)throw Error("Check the CSV delimiters and quotes.");
    values=result.data;
  }
  const [header,...rows]=values.map(r=>r.map(v=>String(v??"").trim()));
  const names=header?.map(n=>n.toLowerCase());
  if(!names||!["kind","company","city"].every(n=>names.includes(n))||names.some(n=>!columns.includes(n))||new Set(names).size!==names.length)
    throw Error("Use template headers. Kind, company and city are required.");
  if(!rows.length||rows.length>500)throw Error("Import 1–500 records per batch.");
  return rows.map((r,i)=>{
    if(r.length>names.length)throw Error("Extra cells on row "+(i+2));
    const row:Row=Object.fromEntries(names.map((n,j)=>[n,r[j]||""]));
    row.kind=kinds.find(k=>k.toLowerCase()===row.kind.toLowerCase())||row.kind;
    return row;
  });
}

function Matches({offices,need,minRent=0}:{offices:Office[];need:Need;minRent?:number}){
  const found=offices.filter(o=>o.area>=need.minArea&&o.area<=need.maxArea&&o.rent>=minRent&&o.rent<=need.maxRent&&
    (!need.city||norm(o.city)===norm(need.city))&&(!need.locality||norm(need.locality).split(/[,;/]/).some(x=>x.trim()&&
      [norm(o.city),norm(o.locality||""),norm((o.locality||"")+" "+o.city)].includes(x.trim()))))
    .sort((a,b)=>a.rent-b.rent||a.area-b.area);
  return <div className={css.matches}>
    <strong>{found.length} approved matches</strong> · {need.city} {need.locality} · {need.minArea}–{need.maxArea} sq ft · up to {money(need.maxRent)}/mo
    {found.map(o=><p key={o._id}>{o.title} · {o.city} {o.locality} · {o.area} sq ft · {money(o.rent)} · {money(need.maxRent-o.rent)} below limit</p>)}
  </div>
}
function Revenue({deals}:{deals:Deal[]}){
  const periods=new Map<string,{earned:number;received:number}>();
  function bucket(at:string){
    const key=day(new Date(at)).slice(0,7);
    if(!periods.has(key))periods.set(key,{earned:0,received:0});
    return periods.get(key)!;
  }
  let earned=0,received=0;
  for(const d of deals){
    earned+=d.commission;bucket(d.closed).earned+=d.commission;
    for(const p of d.payments){received+=p.amount;bucket(p.at).received+=p.amount;}
  }
  return <><h2>Commission revenue</h2>
    <p>Booked on the close date. Receipts use the payment entry date in IST. Sales stages do not create revenue.</p>
    <div className={css.stats}><span>Deals closed<b>{deals.length}</b></span><span>Booked<b>{money(earned)}</b></span>
    <span>Received<b>{money(received)}</b></span><span>Outstanding<b>{money(earned-received)}</b></span></div>
    <article>{!periods.size&&<p>No closed deals recorded.</p>}
    {[...periods].sort(([a],[b])=>b.localeCompare(a)).map(([m,v])=><p key={m}><strong>{m}</strong> · Booked {money(v.earned)} · Received {money(v.received)}</p>)}
    <h2>Collections</h2>
    {deals.filter(d=>d.commission>d.payments.reduce((n,p)=>n+p.amount,0)).sort((a,b)=>(a.collectionDue||"").localeCompare(b.collectionDue||"")).map(d=>
      <p key={d._id}><b>{d.billTo||"Payer to confirm"}</b> · RC-{d._id} · {money(d.commission-d.payments.reduce((n,p)=>n+p.amount,0))} · <span className={d.collectionDue&&d.collectionDue<day(new Date())?css.late:""}>{d.collectionDue?(d.collectionDue<day(new Date())?"Overdue · ":"Due · ")+d.collectionDue:"Set due date"}</span></p>)}
    <Link href="/enquiries">Record deals and receipts →</Link></article></>
}

type Terms={landlord:string;rent:number;deposit:number;start:string;end:string;details:string};
type Entry={_id:string;__v:number;state:string;log:{state:string;note?:string;at:string;terms?:Terms;proof?:string}[]};
type Review=Entry&{name:string;category:string;source:string;reference:string};
type Commercial=Entry&{recipient?:string;signature?:{name:string;at:string};tenant:string;site:string;type:string;area:number;terms:Terms};
type Desk={data:Board;save:Save;busy:boolean};
function History({row}:{row:Entry}){
  return <details><summary>Activity · {row.log.length}</summary>
    {row.log.slice().reverse().map((h,i)=><article key={i}><b>{date(h.at)} · {h.state}</b> {h.note}
      {h.proof&&<a href={h.proof} target="_blank" rel="noreferrer">Evidence ↗</a>}
      {h.terms&&<TermsView t={h.terms}/>}</article>)}</details>
}
function Intake({data,save,busy}:Desk){
  const [category,pick]=useState("Partner"),[q,search]=useState(""),[state,filter]=useState("Pending");
  const rows=data.reviews||[];
  return <><h2>Pune verification</h2>
    <p>Private research queue. Confirm partner identity and mandate, office availability and permission to list, or a corporate contact’s role directly. Record a dated reference without identity numbers. Confirmation does not publish a listing.</p>
    <nav>{["Partner","Office","Corporate"].map(k=><button key={k} aria-pressed={category===k} onClick={()=>{pick(k);search("")}}>{k} · {rows.filter(r=>r.category===k&&r.state==="Confirmed").length} of {rows.filter(r=>r.category===k).length} confirmed</button>)}</nav>
    <header><input type="search" placeholder="Name or locality" value={q} onChange={e=>search(e.target.value)}/>
    <select aria-label="Verification status" value={state} onChange={e=>filter(e.target.value)}>{["Pending","Confirmed","Rejected"].map(s=><option key={s}>{s}</option>)}</select>
    <Link href="/listings">Listing management →</Link></header>
    {rows.filter(r=>r.state===state&&r.category===category&&norm(r.name+" "+r.reference).includes(norm(q))).map(r=><details key={r._id}>
      <summary><b>{r.name}</b> · {r.state}</summary>
      <p><a target="_blank" rel="noreferrer" href={r.source}>Check source ↗</a> · {r.reference.startsWith("https://")?<a href={r.reference} target="_blank" rel="noreferrer">Research record ↗</a>:r.reference}</p>
      <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
        if(f.get("state")==="Confirmed"&&!confirm("Have you directly checked the required evidence?"))return;
        save("/review",{id:r._id,version:r.__v,...Object.fromEntries(f)},"Review saved.")}}>
        <label>Decision<select required name="state"><option value="">Select</option>{["Confirmed","Rejected","Pending"].filter(s=>s!==state).map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Evidence reference and date<input required minLength={12} maxLength={500} name="note"/></label>
        <button disabled={busy}>Save decision</button>
      </form><History row={r}/>
    </details>)}</>
}
function TermsView({t}:{t:Terms}){
  return <><p>Landlord · {t.landlord}</p><p>Monthly rent · {money(t.rent)} &nbsp; Deposit · {money(t.deposit)}</p>
    <p>Term · {t.start} to {t.end}</p><p style={{whiteSpace:"pre-wrap"}}>{t.details}</p></>
}
function Fields({t}:{t?:Terms}){
  return <><label>Landlord legal name<input name="landlord" minLength={2} maxLength={180} required defaultValue={t?.landlord}/></label>
    <label>Monthly rent (₹)<input name="rent" type="number" min={1} required defaultValue={t?.rent}/></label>
    <label>Deposit (₹)<input name="deposit" type="number" min={0} required defaultValue={t?.deposit}/></label>
    <label>Start date<input name="start" type="date" required defaultValue={t?.start}/></label>
    <label>End date<input name="end" type="date" required defaultValue={t?.end}/></label>
    <label className={css.full}>Commercial terms and conditions<textarea name="details" required minLength={5} maxLength={4000} rows={6} defaultValue={t?.details} placeholder="Maintenance, escalation, fit-out, lock-in, notice and other agreed terms"/></label></>
}
function readTerms(f:FormData){
  return {landlord:f.get("landlord"),rent:Number(f.get("rent")),deposit:Number(f.get("deposit")),start:f.get("start"),end:f.get("end"),details:f.get("details")}
}
const nextStates:Record<string,string[]>={Draft:["Review","Cancelled"],Review:["Approved","Cancelled"],Approved:["Shared","Cancelled"],Shared:["Accepted","Declined","Cancelled"],Accepted:["Signed","Cancelled"]};
function Documents({data,save,busy}:Desk){
  const [q,search]=useState("");
  const docs=data.documents||[];
  return <><h2>Commercial documents</h2>
    <p>Prepare a term sheet, review revisions and track external approvals. Use restricted HTTPS links for evidence. Approved terms can also be shared directly with a verified portal account.</p>
    <details key={docs.length}><summary>New document</summary>
      <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save("/documents",{type:f.get("type"),lead:f.get("lead"),office:f.get("office"),terms:readTerms(f)},"Draft created.")}}>
        <label>Document type<select name="type"><option>Proposal</option><option>LOI</option><option>Lease</option></select></label>
        <label>Corporate prospect<select required name="lead"><option value="">Choose tenant</option>{data.leads.filter(l=>l.kind==="Corporate").map(l=><option key={l._id} value={l._id}>{l.company}</option>)}</select></label>
        <label>Approved office<select name="office" required><option value="">Choose office</option>{data.inventory.map(o=><option key={o._id} value={o._id}>{o.title} · {o.city} · {money(o.rent)}</option>)}</select></label>
        <Fields/><button disabled={busy}>Create draft</button>
      </form></details>
    <header><input type="search" aria-label="Search documents" placeholder="Tenant, office, type or stage" value={q} onChange={e=>search(e.target.value)}/>{docs.length} documents</header>
    {docs.filter(d=>norm([d.tenant,d.type,d.site,d.state].join(" ")).includes(norm(q))).map(d=><details key={d._id} open={!!q}>
      <summary><b>{d.tenant} · {d.type}</b> · {d.state} · {d.site}</summary>
      <article id={"sheet-"+d._id}>
        <h2>Ricozz · {{Proposal:"Commercial proposal",LOI:"Letter of intent",Lease:"Lease agreement"}[d.type]} · Terms summary</h2>
        <p>{d._id} · Revision {d.log.filter(x=>x.terms).length} · {d.state}</p>
        <b>Tenant · {d.tenant}</b><p>{d.site} · {d.area} sq ft</p>
        <TermsView t={d.terms}/><p>For discussion and review. Refer to the separately signed document for execution.</p>
      </article>
      <button onClick={()=>{const win=window.open("","_blank");if(win){win.opener=null;win.document.title="Ricozz "+d.type;win.document.body.style.cssText="font:16px/1.6 Arial;color:#153d34;margin:8%;overflow-wrap:anywhere";win.document.body.append(document.getElementById("sheet-"+d._id)!.cloneNode(true));win.print()}}}>Print / Save PDF</button>
      {["Draft","Review","Approved","Shared"].includes(d.state)&&<details key={d.__v}><summary>Revise as draft</summary>
        <form onSubmit={e=>{e.preventDefault();save("/documents/change",{id:d._id,version:d.__v,state:"Draft",proof:"",terms:readTerms(new FormData(e.currentTarget))},"Revision saved.")}}>
          <Fields t={d.terms}/><button disabled={busy}>Save revision</button>
        </form></details>}
      {d.state==="Approved"&&<form onSubmit={e=>{
        e.preventDefault();const email=new FormData(e.currentTarget).get("email");
        if(confirm("Give "+email+" access to these terms for "+d.tenant+"?"))save("/portal/publish",{id:d._id,version:d.__v,email},"Shared in the customer portal.")
      }}><label>Verified customer email<input type="email" required name="email"/></label><button disabled={busy}>Share in portal</button></form>}
      {d.recipient&&<p>Portal recipient · {d.recipient}</p>}
      {d.signature&&<p>Terms signed by {d.signature.name} · {date(d.signature.at)} · <a download={"signed-"+d._id+".json"} href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(d.signature))}>Signature receipt</a></p>}
      {nextStates[d.state]&&!(d.type==="Proposal"&&d.state==="Accepted")&&<form key={"stage"+d.__v} onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        if(confirm("Record status "+f.get("state")+"?"))save("/documents/change",{id:d._id,version:d.__v,...Object.fromEntries(f)},"Document updated.")}}>
        <label>Next stage<select required name="state"><option value="">Choose</option>{nextStates[d.state].filter(s=>!d.recipient||s==="Cancelled").map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Evidence URL for shared, accepted or signed<input type="url" name="proof" placeholder="https://" maxLength={500}/></label>
        <button disabled={busy}>Record stage</button></form>}
      <History row={d}/>
    </details>)}</>
}
type Save=(path:string,body:object,message:string)=>void;
function Outreach({lead:l,save,busy,channels}:{channels?:Record<string,boolean>;lead:Lead;save:Save;busy:boolean}){
  const last=l.outreach?.at(-1);
  const [channel,select]=useState(last?.channel||"Email"),[address,setAddress]=useState(last?.target||"");
  const [body,write]=useState(last?.action==="Draft"?last.body:l.kind==="Corporate"?
    "Hello "+l.company+" team, I’m with Ricozz. Are you planning a new office or relocation in "+l.city+"? We can shortlist spaces by area and budget. Please let us know if you prefer no further contact.":
    "Hello, I’m with Ricozz. Who manages office leasing for "+(l.site||l.company)+" in "+l.city+"? Could you confirm current availability and asking rent? Please let us know if you prefer no further contact.");
  const [permission,allow]=useState(false),[days,schedule]=useState(3);
  const email=channel==="Email",target=email?address.trim():address.replace(/[+ ()-]/g,"");
  const valid=!!body.trim()&&(email?/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(target):/^[1-9]\d{7,14}$/.test(target));
  function record(action:string){
    if(action==="Stop"&&!confirm("Permanently block outreach and cancel follow-ups for this lead?"))return;
    if(action==="Sent"&&!confirm("Already sent this message? This records it and schedules a reminder."))return;
    save("/"+l._id+"/outreach",{action,version:l.__v,channel,target,body:action==="Stop"?"":body,permission,days:action==="Sent"||action==="Draft"?days:3},action+" recorded.");
  }
  return <article><h2>Outreach</h2>
    {l.blocked?<strong>Do not contact · follow-ups stopped</strong>:<>
    <p>Open a draft in your messaging app. Send it there, then log it here to schedule an in-app reminder. Logging a reply cancels the reminder.</p>
    <div className={css.grid}>
      <label>Channel<select value={channel} onChange={e=>{select(e.target.value);setAddress("");allow(false)}}><option>Email</option><option>WhatsApp</option></select></label>
      <label>{email?"Recipient email":"Mobile with country code"}<input maxLength={254} value={address} onChange={e=>{setAddress(e.target.value);allow(false)}}/></label>
      <label>Follow up in days<input type="number" min={1} max={60} value={days||""} onChange={e=>schedule(Number(e.target.value))}/></label>
    </div>
    <label>Message or reply<textarea rows={5} value={body} maxLength={1500} onChange={e=>write(e.target.value)}/></label>
    <label><input type="checkbox" checked={permission} onChange={e=>allow(e.target.checked)}/> Recipient has agreed to this channel</label>
    <header>
      {valid&&permission&&!["Won","Lost"].includes(l.stage)&&<a target="_blank" rel="noreferrer" href={(email?"mailto:"+target+"?subject=Ricozz%20office%20leasing&body=":"https://wa.me/"+target+"?text=")+encodeURIComponent(body)}>Open {channel} ↗</a>}
      <button disabled={busy||!valid} onClick={()=>record("Draft")}>Save draft</button>
      {channels&&(channels[channel]?<button disabled={busy||!permission||!valid||last?.action!=="Draft"||last.channel!==channel||last.body!==body||last.target!==target}
        onClick={()=>{if(confirm("Send saved draft now via "+channel+" to "+target+"?"))save("/deliver",{id:l._id,version:l.__v,permission:true},"Submitted to provider.")}}>Send saved draft</button>:<small>{channel} provider setup pending</small>)}
      <button disabled={busy||!valid||!permission||["Won","Lost"].includes(l.stage)||days<1||days>60||!Number.isInteger(days)} onClick={()=>record("Sent")}>Log sent</button>
      <button disabled={busy||!valid} onClick={()=>record("Replied")}>Log reply</button>
      <button disabled={busy} onClick={()=>record("Stop")}>Do not contact</button>
    </header></>}
    {l.outreach?.slice().reverse().map((o,i)=><p key={i}><b>{o.action}</b> · {date(o.at)} · {o.channel} · {o.target}<br/>{o.body}</p>)}
  </article>
}

function Partners({data,save,busy}:{data:Board;save:Save;busy:boolean}){
  const {brokers=[],referrals=[],leads}=data;
  const available=leads.filter(l=>!referrals.some(r=>r.lead===l._id));
  return <><h2>Broker referrals</h2>
    <article><form onSubmit={e=>{e.preventDefault();save("/brokers",Object.fromEntries(new FormData(e.currentTarget)),"Broker added.")}} key={brokers.length}>
      <label>Broker name<input required name="name" minLength={2} maxLength={120}/></label>
      <label>Business contact<input required name="contact" minLength={5} maxLength={160}/></label>
      <button disabled={busy}>Add broker</button>
    </form></article>
    {brokers.map(b=><details key={b._id+b.__v}><summary>{b.name} · {b.account?"Dashboard linked":"Link dashboard"}</summary>
      <p>Link a verified customer or landlord account to show only this broker’s referrals and fees.</p>
      {b.account?<button disabled={busy} onClick={()=>save("/portal/broker",{id:b._id,email:"",version:b.__v},"Access revoked.")}>Revoke access</button>:
      <form onSubmit={e=>{e.preventDefault();const email=new FormData(e.currentTarget).get("email");
        if(confirm("Give "+email+" access to "+b.name+" referrals?"))save("/portal/broker",{id:b._id,email,version:b.__v},"Broker dashboard linked.")}}>
        <label>Verified broker account<input type="email" required name="email"/></label><button disabled={busy}>Link account</button>
      </form>}</details>)}
    {!!brokers.length&&!!available.length&&<article><form key={referrals.length} onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      if(confirm("Confirm this broker and fee? Only one referral per lead is allowed."))save("/referrals",{broker:f.get("broker"),lead:f.get("lead"),fee:Number(f.get("fee"))},"Referral linked.")
    }}>
      <label>Broker<select required name="broker"><option value="">Choose broker</option>{brokers.map(b=><option key={b._id} value={b._id}>{b.name} · {b.contact}</option>)}</select></label>
      <label>Prospect<select required name="lead"><option value="">Choose lead</option>{available.map(l=><option key={l._id} value={l._id}>{l.company} · {l.site||l.city}</option>)}</select></label>
      <label>Agreed fee (₹)<input name="fee" required type="number" min={0} max={1e9}/></label>
      <button disabled={busy}>Link referral</button>
    </form></article>}
    <p>Record payments made outside Ricozz after a win. No funds are transferred here.</p>
    {referrals.map(r=>{
      const l=leads.find(x=>x._id===r.lead);
      return <article key={r._id}><b>{brokers.find(b=>b._id===r.broker)?.name} → {l?.company} {l?.site}</b> · {money(r.fee)} · {l?.stage}
        {r.paidAt?<p>Paid {date(r.paidAt)} · {r.reference}</p>:l?.stage==="Won"&&<form onSubmit={e=>{
          e.preventDefault();if(confirm("Confirm payment already made?"))save("/settle",{id:r._id,reference:new FormData(e.currentTarget).get("reference")},"Payment recorded.")
        }}><label>Payment reference<input required name="reference" minLength={3} maxLength={64}/></label><button disabled={busy}>Record payment</button></form>}
      </article>
    })}
  </>
}

async function brochure(o:Office){
  const {jsPDF}=await import("jspdf");
  const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=1697;
  const c=canvas.getContext("2d")!;
  const green="#143f34",cream="#faf7ef",gold="#f5d88c";
  c.fillStyle=cream;c.fillRect(0,0,1200,1697);
  c.fillStyle=green;c.fillRect(0,0,1200,400);
  function line(s:string,y:number,size:number,color=green){
    c.fillStyle=color;c.font="600 "+size+"px Arial";c.fillText(s,75,y,1050);
  }
  line("RICOZZ    /    OFFICE LEASING",96,32,gold);
  line(o.title,228,64,cream);
  line([o.locality,o.city].filter(Boolean).join(", "),314,40,cream);
  let y=540;
  const photo=o.photos?.[0]?._id;
  if(photo){
    const res=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/listings/"+o._id+"/photos/"+photo);
    if(res.ok){
      const img=await createImageBitmap(await res.blob());
      const scale=Math.max(1050/img.width,500/img.height);
      c.save();c.beginPath();c.rect(75,460,1050,500);c.clip();
      c.drawImage(img,600-img.width*scale/2,710-img.height*scale/2,img.width*scale,img.height*scale);
      c.restore();img.close();y=1060;
    }
  }
  line(money(o.rent)+" / month    ·    "+o.area.toLocaleString("en-IN")+" sq ft",y,49);
  line(o.furnishing||"Office space",y+68,34);
  c.font="30px Arial";
  let row="";
  for(const word of (o.description||"").split(/\s+/)){
    if(row&&c.measureText(row+" "+word).width>1050){
      c.fillText(row,75,y+153,1050);y+=44;row="";
      if(y>1330){row="…";break}
    }
    row+=(row?" ":"")+word;
  }
  c.fillText(row,75,y+153,1050);
  c.fillStyle=green;c.fillRect(0,1520,1200,177);
  line("Ask your Ricozz consultant for a viewing",1590,36,gold);
  line(date(new Date().toISOString())+"   ·   Confirm availability and final terms before booking.",1650,25,cream);
  const pdf=new jsPDF();pdf.addImage(canvas.toDataURL("image/jpeg",0.92),"JPEG",0,0,210,297);
  pdf.save("Ricozz-"+o._id+".pdf");
}

export default function Sales(){
  const {user,ready}=useAuth();
  const admin=user?.role==="Admin"||user?.role==="Super Admin";
  const allowed=admin||user?.role==="Consultant";
  const [data,set]=useState<Board>();
  const [busy,lock]=useState(false),[message,say]=useState("");
  const [tab,view]=useState("Pipeline"),[search,query]=useState(""),[stage,filter]=useState("All"),[kind,group]=useState("All");
  const [preview,show]=useState<{rows:Row[];count:number;skipped:number}>();
  const [overdue,toggle]=useState(false);
  const [expanded,expand]=useState("");
  useEffect(()=>{const id=new URLSearchParams(location.search).get("lead");if(id)expand(id)},[]);
  useEffect(()=>{if(expanded&&data)document.getElementById("lead-"+expanded)?.scrollIntoView({block:"nearest"})},[expanded,data]);
  const save:Save=(path,body,msg)=>void run(async()=>{await api(path,"POST",body);await refresh();say(msg)});
  const today=day(new Date());
  useEffect(()=>{
    let active=true;
    if(allowed)api().then(d=>{if(active)set(d)}).catch(e=>{if(active)say(e.message)});
    return ()=>{active=false};
  },[allowed,user?.id]);
  async function run(action:()=>Promise<void>){
    lock(true);say("");
    try{await action()}catch(e){say(e instanceof Error?e.message:"Please retry.");}finally{lock(false)}
  }
  async function refresh(){set(await api())}
  function commit(rows:Row[]){
    void run(async()=>{
      const r=await api("/import","POST",{rows,preview:false});
      show(undefined);view("Pipeline");query("");group("All");filter("All");toggle(false);
      say(r.count+" added · "+r.skipped+" duplicates skipped.");await refresh();
    });
  }
  function update(e:FormEvent<HTMLFormElement>,l:Lead){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    void run(async()=>{
      await api("/"+l._id,"PATCH",{version:l.__v,stage:f.get("stage"),due:f.get("due"),notes:f.get("notes"),
        ...(admin?{assigned:f.get("assigned")}:{}),
        ...(l.kind==="Corporate"?{need:f.has("active")?{city:f.get("city"),locality:f.get("locality"),
          minArea:Number(f.get("minArea")),maxArea:Number(f.get("maxArea")),maxRent:Number(f.get("maxRent"))}:null}:{})});
      await refresh();say("Saved "+l.company+".");
    });
  }
  if(!ready)return <p>Loading…</p>;
  if(!allowed)return <main className={css.page}><Link href="/login">Sign in with a sales account</Link></main>;
  if(!data)return <main className={css.page}>{message||"Loading sales…"}<button onClick={()=>void run(refresh)}>Retry</button></main>;
  const due=(l:Lead)=>!!l.due&&l.due<today&&!["Won","Lost"].includes(l.stage);
  const leads=data.leads.filter(l=>(kind==="All"||l.kind===kind)&&(!overdue||due(l))&&
    norm([l.company,l.city,l.locality,l.site,l.contact,l.source,l.notes].join(" ")).includes(norm(search)));
  const shown=leads.filter(l=>stage==="All"||l.stage===stage);
  const needs=data.leads.filter(l=>l.need?.city);
  const won=leads.filter(l=>l.stage==="Won").length;
  return <main className={css.page}>
    <header><strong>RICOZZ / SALES</strong><Link href="/crm">CRM</Link><Link href="/enquiries">Enquiries</Link>
      {admin&&<Link href="/pilot">Pilot</Link>}<button disabled={busy} onClick={()=>void run(refresh)}>Refresh</button></header>
    <h1>Sales pipeline</h1>
    <nav>{["Pipeline","Matches","Brochures",...(admin?["Verification","Documents","Referrals","Revenue","Add leads"]:[])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{view(t);say("")}}>{t}</button>)}</nav>
    {message&&<p role="status" className={css.status}>{message}</p>}
    {tab==="Verification"&&admin&&<Intake data={data} save={save} busy={busy}/>}
    {tab==="Documents"&&admin&&<Documents data={data} save={save} busy={busy}/>}
    {tab==="Referrals"&&admin&&<Partners data={data} save={save} busy={busy}/>}
    {tab==="Brochures"&&<><h2>Office brochures</h2>
      <p>Only approved listings are available. Review each PDF before sharing.</p>
      {!data.inventory.length&&<p>No approved offices yet.</p>}
      {data.inventory.map(o=><article key={o._id}><header><b>{o.title} · {o.city}</b> {money(o.rent)}/mo
        <button disabled={busy} onClick={()=>void run(()=>brochure(o))}>Download PDF</button></header></article>)}</>}
    {tab==="Revenue"&&data.revenue&&<Revenue deals={data.revenue}/>}
    {tab==="Matches"&&<>
      <h2>Requirement matches</h2><p>Approved offices within the recorded area and rent limits, lowest rent first. Locations use exact city or locality names. Confirm availability before sharing.</p>
      {!needs.length&&!data.requirements.length&&<article>Open a corporate lead to record a confirmed requirement or add an active office requirement in <Link href="/requirements">Requirements</Link>.</article>}
      {needs.map(l=><article key={l._id}><h3>{l.company}</h3><Matches offices={data.inventory} need={l.need!}/></article>)}
      {data.requirements.map(r=><article key={r._id}><h3>{r.title} · CRM</h3><Matches offices={data.inventory} minRent={r.minimumBudget}
        need={{city:"",locality:r.preferredLocation,minArea:r.minimumArea,maxArea:r.maximumArea,maxRent:r.maximumBudget}}/></article>)}
    </>}
    {tab==="Add leads"&&admin&&<>
      <article><h2>Bulk import</h2><p>Excel first sheet, CSV or tab-separated text. Up to 500 rows and 2 MB. Use Corporate, Owner or Leasing. Required columns are kind, company and city. Duplicates match on kind, company, city and site.</p>
        <button onClick={()=>download([columns],"ricozz-template")}>Download template</button>
        <input type="file" aria-label="Lead file" accept=".xlsx,.csv,.tsv" disabled={busy} onChange={e=>{
          const file=e.target.files?.[0];show(undefined);e.target.value="";
          if(file)void run(async()=>{const rows=await parseFile(file);const r=await api("/import","POST",{preview:true,rows});show({rows,count:r.count,skipped:r.skipped})})
        }}/>
        {preview&&<><p>{preview.count} new · {preview.skipped} duplicates</p>
          {preview.rows.slice(0,5).map((r,i)=><p key={i}>{r.kind} · {r.company} · {r.city} · {r.site}</p>)}
          <button disabled={busy||!preview.count} onClick={()=>commit(preview.rows)}>Import leads</button></>}
      </article>
      <article><h2>One lead</h2><form onSubmit={e=>{e.preventDefault();commit([Object.fromEntries(new FormData(e.currentTarget)) as Row])}}>
        {columns.map(c=><label key={c}>{c}{c==="kind"?<select name={c}>{kinds.map(k=><option key={k}>{k}</option>)}</select>:<input type={c==="source"?"url":"text"} name={c} required={["company","city"].includes(c)}/>}</label>)}
        <button disabled={busy}>Add lead</button>
      </form></article>
    </>}
    {tab==="Pipeline"&&<>
      <p>Research records are prospects. Confirm authority, vacancy or office demand directly before qualification.</p>
      <div className={css.stats}><span>Prospects<b>{leads.length}</b></span><span>Overdue<b>{leads.filter(due).length}</b></span>
        <span>Won<b>{won}</b></span><span>Win share<b>{leads.length?Math.round(100*won/leads.length)+"%":"—"}</b></span></div>
      <header><input type="search" placeholder="Company, office, area or source" aria-label="Search leads" value={search} onChange={e=>query(e.target.value)}/>
        <select aria-label="Lead type" value={kind} onChange={e=>group(e.target.value)}>{["All",...kinds].map(k=><option key={k}>{k}</option>)}</select>
        <label><input type="checkbox" checked={overdue} onChange={e=>toggle(e.target.checked)}/> Overdue only</label>
        {admin&&<button disabled={!shown.length} onClick={()=>download([columns,...shown.map(l=>columns.map(c=>String(l[c as keyof Lead]||"")))],"ricozz-prospects")}>Export prospects</button>}
      </header>
      <nav>{["All",...stages].map(s=><button key={s} aria-pressed={stage===s} onClick={()=>filter(s)}>{s} · {s==="All"?leads.length:leads.filter(l=>l.stage===s).length}</button>)}</nav>
      {!shown.length&&<p>No matching leads.</p>}
      {shown.map(l=><details key={l._id} id={"lead-"+l._id} open={expanded===l._id}>
        <summary onClick={e=>{e.preventDefault();expand(expanded===l._id?"":l._id)}}><b>{l.company}</b> · {l.kind} · {[l.site,l.locality,l.city].filter(Boolean).join(", ")} <strong>{l.stage}</strong> {l.due&&<span className={due(l)?css.late:""}> · {l.due}</span>}{l.blocked&&" · Do not contact"}</summary>{expanded===l._id&&<>
        <p>{l.evidence} {l.source&&<a href={l.source} target="_blank" rel="noreferrer">Source ↗</a>}</p>
        <p>Contact · {l.contact?.startsWith("https://")?<a href={l.contact} rel="noreferrer" target="_blank">Research link ↗</a>:l.contact||"To research"}</p>
        <form key={l.__v} onSubmit={e=>update(e,l)}>
          <label>Stage<select name="stage" defaultValue={l.stage}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
          {admin&&<label>Consultant<select name="assigned" defaultValue={l.assigned||""}><option value="">Unassigned</option>{data.team.map(t=><option key={t._id} value={t._id}>{t.name}</option>)}</select></label>}
          <label>Next follow-up<input type="date" name="due" defaultValue={l.due}/></label>
          <label className={css.full}>Notes<textarea maxLength={1000} name="notes" defaultValue={l.notes}/></label>
          {l.kind==="Corporate"&&<fieldset className={css.full}>
            <label><input type="checkbox" name="active" defaultChecked={!!l.need?.city}/> Match confirmed requirement</label>
            <div className={css.grid}>
              <label>Target city<input name="city" defaultValue={l.need?.city||l.city}/></label>
              <label>Locality (optional)<input name="locality" defaultValue={l.need?.locality}/></label>
              <label>Min sq ft<input name="minArea" type="number" min="1" defaultValue={l.need?.minArea}/></label>
              <label>Max sq ft<input name="maxArea" type="number" min="1" defaultValue={l.need?.maxArea}/></label>
              <label>Max rent ₹/month<input type="number" min="1" name="maxRent" defaultValue={l.need?.maxRent}/></label>
            </div>
          </fieldset>}
          <button disabled={busy}>Save lead</button>
        </form>
        {l.need?.city&&<Matches offices={data.inventory} need={l.need}/>}
        <Outreach channels={data.channels} key={"out-"+l.__v} lead={l} save={save} busy={busy}/>
        {l.history.slice().reverse().map((h,i)=><p key={i}>{date(h.at)} · {h.stage} · {h.note}</p>)}
      </>}</details>)}
    </>}
  </main>
}
