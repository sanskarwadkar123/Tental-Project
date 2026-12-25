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
type Lead={_id:string;__v:number;kind:string;company:string;city:string;locality:string;site:string;contact:string;source:string;evidence:string;
  stage:string;assigned?:string;notes?:string;due?:string;need?:Need;history:{at:string;stage:string;note:string}[]};
type Office={_id:string;title:string;city:string;locality?:string;area:number;rent:number};
type Deal={closed:string;commission:number;payments:{at:string;amount:number}[]};
type Board={leads:Lead[];team:{_id:string;name:string}[];inventory:Office[];revenue?:Deal[];
  requirements:{_id:string;title:string;preferredLocation:string;minimumArea:number;maximumArea:number;maximumBudget:number;minimumBudget:number}[]};
const money=(v:number)=>"₹"+v.toLocaleString("en-IN");
const date=(s:string)=>new Date(s).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"});
const norm=(s:string)=>s.toLowerCase().trim().replace(/hinjewadi/g,"hinjawadi").replace(/\s+/g," ");
const day=(v:Date)=>new Date(+v+19800000).toISOString().slice(0,10);
async function api(path="",method="GET",body?:object){
  const res=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/sales"+path,{cache:"no-store",method,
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
    <Link href="/enquiries">Record deals and receipts →</Link></article></>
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
    <nav>{["Pipeline","Matches",...(admin?["Revenue","Add leads"]:[])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{view(t);say("")}}>{t}</button>)}</nav>
    {message&&<p role="status" className={css.status}>{message}</p>}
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
      {shown.map(l=><details key={l._id}>
        <summary><b>{l.company}</b> · {l.kind} · {[l.site,l.locality,l.city].filter(Boolean).join(", ")} <strong>{l.stage}</strong> {l.due&&<span className={due(l)?css.late:""}> · {l.due}</span>}</summary>
        <p>{l.evidence} {l.source&&<a href={l.source} target="_blank" rel="noreferrer">Source ↗</a>}</p>
        <p>Contact · {l.contact?.startsWith("https://")?<a href={l.contact} rel="noreferrer" target="_blank">Official contact ↗</a>:l.contact||"To research"}</p>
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
        {l.history.slice().reverse().map((h,i)=><p key={i}>{date(h.at)} · {h.stage} · {h.note}</p>)}
      </details>)}
    </>}
  </main>
}
