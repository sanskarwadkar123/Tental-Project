"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { dashboardPath } from "@/lib/dashboard";
import { request } from "../listings/data";
import styles from "../listings/listings.module.css";
import {calendar} from "./calendar";
import local from "./visits.module.css";

type Slot = { id:string; start:string; state:"Scheduled"|"Completed"|"Cancelled"|"Open"; feedback?:string; rating?:number };
type Entry = {
  progress?:{billTo?:string;collectionDue?:string;_id:string;payments?:{amount:number;at:string;reference:string}[];__v:number;note?:string;due?:string;closed?:string;rent?:number;commission?:number};
  listing:string; title:string; city:string; status:string; tenant?:string;
  client?:{ _id:string; company:string; name:string; email:string; phone:string; assignedConsultant?:string };
  linked?:boolean; contacted?:boolean; consultant?:string; slots:Slot[];
};
type Board = { data:Entry[]; consultants:{_id:string;name:string}[] };
const formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit",
});
function stage(row:Entry) {
  if(row.progress?.closed)return "Closed";
  if(row.progress?.due)return Date.parse(row.progress.due)<=Date.now()?"Overdue":"Follow-up";
  if (row.slots.some(s=>s.state==="Scheduled")) return "Scheduled";
  if (row.slots.some(s=>s.state==="Completed")) return "Completed";
  if (row.status!=="Approved") return "Unavailable";
  return row.contacted ? "Contacted" : row.consultant ? "Assigned" : "New";
}

export default function Enquiries() {
  const {ready,user,signOut}=useAuth();
  const [board,setBoard]=useState<Board>({data:[],consultants:[]});
  const [busy,setBusy]=useState(true);
  const [notice,setNotice]=useState("");
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("All");
  const [revision,setRevision]=useState(0);
  const landlord=user?.role==="Landlord";
  const tenant=user?.role==="Tenant";
  const admin=user?.role==="Admin" || user?.role==="Super Admin";
  const staff=admin || user?.role==="Consultant";

  useEffect(()=>{
    if (!ready) return;
    if (!user) { window.location.replace("/login"); return; }
    let active=true;
    setBusy(true);
    request("/visits").then(data=>{if(active) setBoard(data);})
      .catch(error=>{if(active) setNotice(error.message);})
      .finally(()=>{if(active) setBusy(false);});
    return ()=>{ active=false; };
  },[user,ready,revision]);

  useEffect(()=>{
    if(!user||busy)return;
    let stopped=false,loading=false;
    const refresh=async()=>{
      if(loading||document.hidden)return;
      loading=true;
      try{
        const result=await request("/visits");
        if(!stopped)setBoard(result);
      }catch{/* Keep the last board until the next refresh. */}
      finally{loading=false;}
    };
    const timer=setInterval(refresh,30000);
    window.addEventListener("ricozz-board-update",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{stopped=true;clearInterval(timer);window.removeEventListener("ricozz-board-update",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[user,busy]);

  async function save(action:string,body:object,note:string) {
    setBusy(true);
    setNotice("");
    try {
      await request(action==="instant"?"/instant":"/visits/"+action,"POST",body);
      setNotice(note);
      setRevision(n=>n+1);
    } catch(error) {
      setNotice(error instanceof Error ? error.message : "Please try again.");
      setBusy(false);
    }
  }
  if(!user) return <p>Checking access…</p>;
  const rows=board.data.filter(row=>
    (filter==="All" || (landlord ? row.slots.some(s=>s.state===filter) : stage(row)===filter)) &&
    [row.title,row.city,row.consultant,row.client?.company,row.client?.name,row.client?.email].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const tabs=landlord ? ["All","Open","Scheduled","Completed","Cancelled"] : ["All",...(staff?["Overdue","Follow-up","Closed"]:[]),"New","Assigned","Contacted","Scheduled","Completed","Unavailable"];
  const closed=board.data.filter(r=>r.progress?.closed);
  const received=(row:Entry)=>row.progress?.payments?.reduce((sum,p)=>sum+p.amount,0)??0;
  const balance=(row:Entry)=>(row.progress?.commission??0)-received(row);
  const slots=board.data.flatMap(row=>row.slots);
  return <main className={styles.page}>
    <header><strong>RICOZZ</strong><Link href={dashboardPath(user.role)}>Dashboard</Link>
      {staff && <><Link href="/crm">CRM</Link><Link href="/site-visits">Engagement visits</Link></>}
      <button className={styles.secondary} onClick={signOut}>Sign out</button>
    </header>
    <small>{user.name} · {tenant ? "Client" : user.role}</small>
    <h1>{landlord ? "Availability & visits" : tenant ? "My enquiries & visits" : "Listing enquiries"}</h1>
    <p>Visits last one hour. All times are in India Standard Time (IST). Calendar downloads are one-time copies. Remove cancelled visits from your calendar.</p>
    <dl>
      <div><dt>{landlord ? "Properties" : "Enquiries"}</dt><dd>{board.data.length}</dd></div>
      <div><dt>Scheduled</dt><dd>{slots.filter(s=>s.state==="Scheduled").length}</dd></div>
      <div><dt>Completed</dt><dd>{slots.filter(s=>s.state==="Completed").length}</dd></div>
    </dl>
    {staff && <p><strong>{board.data.filter(r=>stage(r)==="Overdue").length} overdue</strong> · {closed.length} closed deals
      {admin && <> · ₹{closed.reduce((sum,r)=>sum+(r.progress?.commission??0),0).toLocaleString("en-IN")} commission recorded</>}</p>}
    {admin && <p>Received ₹{closed.reduce((n,r)=>n+received(r),0).toLocaleString("en-IN")} · Outstanding ₹{closed.reduce((n,r)=>n+balance(r),0).toLocaleString("en-IN")}</p>}
    {admin && <details><summary>Consultant performance · current assignments</summary>
      {board.consultants.map(c=>{
        const assigned=board.data.filter(r=>r.client?.assignedConsultant===c._id);
        return <p key={c._id}><strong>{c.name}</strong> · {assigned.length} enquiries · {assigned.filter(r=>r.contacted).length} contacted · {assigned.filter(r=>r.progress?.closed).length} closed</p>
      })}
    </details>}
    <div className={styles.tools}>
      <label><input type="search" aria-label="Search enquiries" placeholder={staff ? "Find an enquiry" : "Property or city"} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <button disabled={busy} onClick={()=>{setNotice("");setRevision(n=>n+1);}}>Refresh</button>
    </div>
    <nav aria-label="Filter enquiries">{tabs.map(tab=><button key={tab} aria-pressed={tab===filter} onClick={()=>setFilter(tab)}>{tab}</button>)}</nav>
    <p className={local.notice} role="status">{busy ? "Updating visits…" : notice}</p>
    {!busy && !rows.length && <p>{tenant && !board.data.length ? "Send an enquiry from the dashboard to arrange a visit." : "No matching records."}</p>}
    <section className={local.queue}>{rows.map(row=>{
      const active=row.slots.some(s=>s.state==="Scheduled");
      const key=row.listing+(row.tenant || "");
      const enquiry={listing:row.listing,tenant:row.tenant};
      const open=row.slots.filter(s=>s.state==="Open");
      const available=row.status==="Approved";
      return <article key={key}>
        <div className={styles.heading}>
          <small>{[row.city,row.status].filter(Boolean).join(" · ")}</small>
          {!landlord && <span data-state={stage(row)}>{stage(row)}</span>}
        </div>
        <h2>{row.title}</h2>
        {user.role!=="Consultant" && row.status!=="Unavailable" && <Link href={"/listings/"+row.listing}>Property details →</Link>}
        {staff && row.client && <p><Link href={"/crm?client="+row.client._id}>{row.client.company} · {row.client.name}</Link><br/>{row.client.email} · {row.client.phone}</p>}
        {!landlord && <p>{!row.linked ? "Ricozz needs to verify the CRM link before scheduling." : row.consultant ? "Consultant · "+row.consultant : "Awaiting consultant assignment"}</p>}
        {admin && row.linked && <form key={row.client?.assignedConsultant || "new"} onSubmit={event=>{
          event.preventDefault();
          const consultant=new FormData(event.currentTarget).get("consultant");
          if(window.confirm("Assign this consultant to the entire CRM client record, including other enquiries?"))
            void save("assign",{...enquiry,consultant},"CRM consultant assigned.");
        }}>
          <label>CRM consultant<select required name="consultant" defaultValue={row.client?.assignedConsultant || ""}>
            <option value="">Select consultant</option>
            {board.consultants.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
          </select></label>
          <button disabled={busy || !board.consultants.length}>Assign client</button>
        </form>}
        {admin && row.progress?.closed && <details>
          <summary>Commission invoice · {balance(row)>0?received(row)>0?"Part paid":"Unpaid":"Paid"}</summary>
          <p>Ricozz · RC-{row.progress._id} · {formatter.format(new Date(row.progress.closed))} IST</p>
          <p>Commission ₹{row.progress.commission} · Received ₹{received(row)} · Balance ₹{balance(row)}</p>
          {row.progress.billTo&&<p>Payer · {row.progress.billTo} · Due {row.progress.collectionDue}</p>}
          {balance(row)>0&&<form key={"due"+row.progress.__v} onSubmit={e=>{
            e.preventDefault();void save("collection",{...enquiry,version:row.progress?.__v,...Object.fromEntries(new FormData(e.currentTarget))},"Collection details saved.");
          }}>
            <label>Agreed commission payer<input required minLength={2} maxLength={150} name="billTo" defaultValue={row.progress.billTo}/></label>
            <label>Payment due<input required type="date" name="collectionDue" defaultValue={row.progress.collectionDue}/></label>
            <button disabled={busy}>Save collection details</button>
          </form>}
          {row.progress.payments?.map(p=><p key={p.reference}>{formatter.format(new Date(p.at))} · {p.reference} · ₹{p.amount}</p>)}
          <button onClick={()=>{
            const file=new Blob([["Ricozz · Commission statement (not a tax invoice)","RC-"+row.progress?._id,row.title,
              row.progress?.billTo||row.client?.company,row.progress?.closed,"Due "+(row.progress?.collectionDue||"to agree"),"Commission INR "+row.progress?.commission,
              ...row.progress?.payments?.map(p=>p.at+" "+p.reference+" INR "+p.amount)??[],
              "Balance INR "+balance(row)].join("\n")],{type:"text/plain"});
            const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download="RC-"+row.progress?._id+".txt";a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),1000);
          }}>Download statement</button>
          {balance(row)>0&&<form key={row.progress.__v} onSubmit={e=>{
            e.preventDefault();const v=new FormData(e.currentTarget);
            if(window.confirm("Record ₹"+v.get("amount")+" already received? This entry is final."))
              void save("payment",{...enquiry,version:row.progress?.__v,amount:Number(v.get("amount")),reference:v.get("reference")},"Payment recorded.");
          }}>
            <label>Received (₹)<input required type="number" name="amount" min={1} max={balance(row)}/></label>
            <label>Receipt reference<input required name="reference" minLength={3} maxLength={64}/></label>
            <button disabled={busy}>Record payment</button>
          </form>}
        </details>}
        {staff && row.progress?.note && <p style={{overflowWrap:"anywhere"}}>Staff note · {row.progress.note}</p>}
        {staff && row.progress?.due && <p>Follow up by {formatter.format(new Date(row.progress.due))} IST</p>}
        {staff && (row.progress?.closed ? <p>Closed · {formatter.format(new Date(row.progress.closed))} · ₹{row.progress.rent?.toLocaleString("en-IN")} / month
          {admin && <> · ₹{row.progress.commission?.toLocaleString("en-IN")} commission</>}</p> :
          <details key={row.progress?.__v??-1}><summary>Manage follow-up{admin?" & deal":""}</summary>
            <form onSubmit={e=>{
              e.preventDefault();
              const values=new FormData(e.currentTarget);
              void save("progress",{...enquiry,version:row.progress?.__v??-1,action:"follow",
                due:new Date(values.get("due")+":00+05:30").toISOString(),note:values.get("note")},"Follow-up saved.");
            }}>
              <label>Next follow-up (IST)<input type="datetime-local" name="due" required/></label>
              <label>Staff note<input name="note" required maxLength={500} defaultValue={row.progress?.note}/></label>
              <button disabled={busy}>Save follow-up</button>
            </form>
            {admin && row.status==="Approved" && <form onSubmit={e=>{
              e.preventDefault();
              const commission=Number(new FormData(e.currentTarget).get("commission"));
              if(window.confirm("Record this deal at the current accepted price with ₹"+commission+" commission? This is final. Manage listing availability separately."))
                void save("progress",{...enquiry,version:row.progress?.__v??-1,action:"close",commission},"Deal recorded.");
            }}>
              <label>Commission (₹)<input type="number" required name="commission" min={0} max={1000000000}/></label>
              <button disabled={busy}>Close agreed deal</button>
            </form>}
          </details>)}
        {staff && !row.contacted && <button disabled={busy} className={styles.secondary} onClick={()=>save("contact",enquiry,"Marked as contacted.")}>Mark contacted</button>}
        {landlord && available && <form onSubmit={event=>{
          event.preventDefault();
          const values=new FormData(event.currentTarget);
          const start=new Date(values.get("date")+"T"+values.get("hour")+":00:00+05:30").toISOString();
          void save("availability",{listing:row.listing,start},"Availability published.");
        }}>
          <label>Visit date<input type="date" name="date" required/></label>
          <label>Start time (IST)<select name="hour" defaultValue="10">{Array.from({length:24},(_,n)=>String(n).padStart(2,"0")).map(h=><option key={h} value={h}>{h}:00</option>)}</select></label>
          <button disabled={busy}>Add availability</button>
        </form>}
        {!landlord && available && !active && <p>{open.length ? "Choose a time agreed with the participants." : "No available times yet."}</p>}
        {row.slots.map(slot=>{
          const date=formatter.format(new Date(slot.start));
          if(slot.state==="Open" && !landlord && active) return null;
          return <div className={local.slot} key={slot.id}>
            <small>{date} IST · {slot.state}</small>
            {slot.state==="Open" && (landlord ?
              <button disabled={busy} className={styles.secondary} onClick={()=>save("update",{slot:slot.id,action:"remove"},"Availability removed.")}>Remove time</button> :
              <button disabled={busy || (!tenant&&!row.consultant) || !row.linked} onClick={()=>{
                if(window.confirm("Book "+row.title+" on "+date+" IST?")) void save(tenant?"instant":"book",tenant?{listing:row.listing,slot:slot.id}:{tenant:row.tenant,slot:slot.id},"Visit scheduled.");
              }}>Book visit</button>)}
            {slot.state==="Scheduled" && <footer>
              {Date.parse(slot.start)>Date.now()&&<button className={styles.secondary} onClick={()=>calendar(slot,row.title)}>Add to calendar</button>}
              {staff && <button disabled={busy || Date.parse(slot.start)>Date.now()} onClick={()=>save("update",{slot:slot.id,action:"complete"},"Visit completed.")}>Mark completed</button>}
              <button className={styles.secondary} disabled={busy} onClick={()=>{
                if(window.confirm("Cancel this visit for everyone?")) void save("update",{slot:slot.id,action:"cancel"},"Visit cancelled.");
              }}>Cancel visit</button>
            </footer>}
            {slot.rating && <p>{slot.rating}/5 · {slot.feedback}</p>}
            {tenant && slot.state==="Completed" && !slot.rating && <form onSubmit={event=>{
              event.preventDefault();
              const data=new FormData(event.currentTarget);
              void save("update",{slot:slot.id,action:"feedback",rating:Number(data.get("rating")),feedback:data.get("feedback")},"Feedback submitted.");
            }}>
              <label>Rating<select required name="rating" defaultValue=""><option value="">Select rating</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}</select></label>
              <label className={styles.wide}>Feedback for Ricozz<textarea name="feedback" required maxLength={1500}/></label>
              <button disabled={busy}>Submit feedback</button>
            </form>}
          </div>;
        })}
      </article>;
    })}</section>
  </main>;
}
