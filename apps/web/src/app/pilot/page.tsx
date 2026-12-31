"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {useAuth} from "@/components/auth/auth-provider";
import {dashboardPath} from "@/lib/dashboard";
import {apiFetch} from "@/lib/api";
import {PinEditor} from "../listings/location";
import css from "./pilot.module.css";

type Entry={registration?:string;availableFrom?:string;campaign?:string;request?:{locality:string;minArea:number;maxRent:number;visit:string};matches?:{id:string;title:string;area:number;rent:number;next?:string}[];_id:string;__v:number;state:string;role:string;name:string;company:string;email:string;phone:string;city:string;
  office?:{title:string;area:number;rent:number;locality:string};review?:string;expires?:string;properties:{title:string;status:string}[]};
type Note={_id:string;__v:number;topic:string;rating:number;comment:string;contactEmail?:string;pilot:boolean;contact:boolean;state:string;updatedAt:string};
type Board={launch?:{verified:number;open:number;booked:number};applications:Entry[];feedback:Note[]};
const topics=["Overall","Search","Enquiry","Negotiation","Visit"];
const market=process.env.NEXT_PUBLIC_MARKETPLACE==="true";
async function call(path:string,body?:object){
  const r=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/pilot/"+path,{method:body?"POST":"GET",cache:"no-store",
    ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.message||"Request failed. Please retry.");
  return data;
}
export default function Pilot(){
  const {user,ready}=useAuth();
  const admin=user?.role==="Admin"||user?.role==="Super Admin";
  const customer=user?.role==="Tenant";
  const [owner,landlord]=useState(false);
  const [board,set]=useState<Board>({applications:[],feedback:[]});
  const [busy,lock]=useState(false);
  const [message,say]=useState("");
  const [sent,done]=useState(false);
  const [invite,link]=useState<{email:string;url:string}>();
  const [filter,select]=useState("All");
  const [topic,choose]=useState("Overall");
  const [tab,view]=useState("Applications");
  const [officeCity,setCity]=useState("");
  const [campaign,track]=useState("");
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    landlord(params.get("role")==="landlord");
    if(location.pathname.startsWith("/pune"))track(["corporate","leasing","referral"].includes(params.get("via")||"")?params.get("via")!:"pune");
  },[]);
  useEffect(()=>{
    if(!ready||(!admin&&!customer))return;
    let active=true;
    call(admin?"manage":"feedback").then(data=>{if(active)set(admin?data:{applications:[],feedback:data.data})})
      .catch(e=>{if(active)say(e.message)});
    return ()=>{active=false};
  },[admin,customer,ready,user?.id]);
  async function run(action:()=>Promise<void>){
    lock(true);say("");
    try{await action()}catch(e){say(e instanceof Error?e.message:"Please try again.")}finally{lock(false)}
  }
  function apply(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    const {lat,lng,title,locality,area,rent,minArea,maxRent,visit,availableFrom,...person}=fields;
    void run(async()=>{
      await call("apply",{...person,...(campaign?{campaign}:{}),
        ...(owner&&availableFrom?{availableFrom}:{}),
        ...(!owner&&campaign?{request:{locality,minArea:Number(minArea),maxRent:Number(maxRent),visit}}:{}),consent:person.consent==="on",role:owner?"Landlord":"Tenant",
        ...(owner?{authority:person.authority==="on",office:{pin:{lat:Number(lat),lng:Number(lng)},title,locality,area:Number(area),rent:Number(rent)}}:{})});
      done(true);
    });
  }
  function decision(a:Entry,action:string){
    const confirmed=window.confirm(action==="Invite"?
      "Confirm you independently checked the work email, company and authority. An existing pilot link will stop working. Issue a private invitation for "+a.email+"?":
      "Decline this request and cancel any unused invitation?");
    if(!confirmed)return;
    void run(async()=>{
      const result=await call("decision",{id:a._id,version:a.__v,action,checked:confirmed});
      if(result.token){
        const origin=a.registration&&location.hostname!=="localhost"&&location.hostname!=="127.0.0.1"?"https://ricozz-landlords.vercel.app":a.role==="Tenant"?"https://ricozz-offices.vercel.app":location.origin;
        link({email:a.email,url:origin+"/accept-invitation#token="+result.token});
        window.scrollTo(0,0);
      }else{link(undefined);say("Request declined.")}
      set(await call("manage"));
    });
  }
  const {applications,feedback}=board;
  const joined=applications.filter(a=>a.state==="Joined");
  const responses=feedback.filter(n=>n.pilot);
  const current=feedback.find(n=>n.topic===topic);
  if(!ready)return <p>Loading pilot…</p>;
  return <main className={css.page}>
    <header><strong>RICOZZ</strong><Link href={user?dashboardPath(user.role):market?"/offices":"/login"}>{user?"Dashboard":"Sign in"} ↗</Link></header>
    <small>OFFICE RENTALS · PILOT</small>
    <h1>{admin?"Pilot operations":customer?"Tell us about your experience":user?"List your office":campaign?(owner?"List an office in Pune":"Plan your Pune office visit"):"Join the pilot"}</h1>
    {message&&<p role="status" className={css.notice}>{message}</p>}
    {!user&&(sent?<article><h2>Request received</h2><p>Ricozz reviews new requests before issuing invitations. Watch your work email for a private link. If you already applied, your original details remain on file.</p></article>:<>
      {campaign?<p>{owner?"Share current rent and availability. Our team checks your authority and the property before publication.":"Tell us your budget and preferred visit window. We’ll check verified offices and available slots. This is a request, not a booking."}</p>:<p>Apply for an invitation. No workspace or email code is needed to request access.</p>}
      <nav><button aria-pressed={!owner} onClick={()=>landlord(false)}>Find an office</button>
        <button aria-pressed={owner} onClick={()=>landlord(true)}>List my office</button></nav>
      <form key={campaign} onSubmit={apply}>
        <label>Full name<input required name="name" autoComplete="name" minLength={2} maxLength={100}/></label>
        <label>Work email<input required name="email" type="email" maxLength={254}/></label>
        <label>Phone with country code<input required name="phone" type="tel" placeholder="+91…" pattern="[+]?[0-9]{8,15}"/></label>
        <label>Company<input required name="company" minLength={2} maxLength={150}/></label>
        <label>{owner?"Office city":"Preferred city"}<input required name="city" onChange={e=>setCity(e.target.value)} defaultValue={campaign?"Pune":""} readOnly={!!campaign} minLength={2} maxLength={80}/></label>
        {campaign&&!owner&&<>
          <label>Preferred locality<input name="locality" required minLength={2} maxLength={100} placeholder="Baner or Any"/></label>
          <label>Minimum area (sq ft)<input name="minArea" required type="number" min={1} max={100000000}/></label>
          <label>Maximum monthly rent (₹)<input name="maxRent" required type="number" min={1} max={10000000000}/></label>
          <label>Visit preference (IST)<select name="visit">{["Shortlist only","Weekday morning","Weekday afternoon","Flexible visit"].map(v=><option key={v}>{v}</option>)}</select></label>
        </>}
        {owner&&<>
          {campaign&&<label>Available from<input required type="date" name="availableFrom"/></label>}
          <label>Office and unit name<input required name="title" minLength={2} maxLength={100}/></label>
          <label>Locality<input required name="locality" minLength={2} maxLength={100}/></label>
          <label>Area (sq ft)<input type="number" name="area" required min={1} max={100000000}/></label>
          <label>Monthly rent (₹)<input type="number" name="rent" required min={1} max={10000000000}/></label>
          <PinEditor city={campaign?"Pune":officeCity}/>
          <label className={css.wide}><input type="checkbox" required name="authority"/> I own this office or have permission to list it. This request does not publish it.</label>
        </>}
        <label className={css.wide}><input type="checkbox" required name="consent"/> I agree to the <Link href="/terms" target="_blank">terms</Link> and allow Ricozz to review my details and contact me about this pilot under the <Link href="/privacy" target="_blank">privacy policy</Link>.</label>
        {owner&&<p className={css.wide}>After your invitation, sign in to submit your company registration for review. Once approved, review your office draft, add photos and request in-person checks. Please do not upload real identity documents.</p>}
        <button disabled={busy}>{campaign?(owner?"Submit office for review":"Send office requirement"):"Request invitation"}</button>
      </form>
    </>)}
    {customer&&<>
      <p>Your feedback goes to the workspace admins. Leave out personal, payment and identity details. Sending again updates your previous response for that topic.</p>
      <form onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        void run(async()=>{
          await call("feedback",{topic,rating:Number(f.get("rating")),comment:f.get("comment"),contact:f.has("contact")});
          say("Thank you. Feedback saved.");
          set({applications:[],feedback:(await call("feedback")).data});
        });
      }}>
        <label>Topic<select value={topic} onChange={e=>{choose(e.target.value);say("")}}>{topics.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Rating<select key={topic+current?.updatedAt} required name="rating" defaultValue={current?.rating??""}><option value="" disabled>Choose 1–5</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label>
        <label className={css.wide}>What worked or needs improvement?<textarea key={topic+current?.updatedAt} name="comment" required minLength={5} maxLength={1000} defaultValue={current?.comment}/></label>
        <label className={css.wide}><input key={topic+current?.updatedAt} name="contact" type="checkbox" defaultChecked={current?.contact}/> Share my account email with the feedback team for follow-up.</label>
        <button disabled={busy}>{current?"Update feedback":"Send feedback"}</button>
      </form>
      {feedback.map(f=><article key={f._id}><strong>{f.topic} · {f.rating}/5 · {f.state}</strong><p>{f.comment}</p></article>)}
    </>}
    {user&&!customer&&!admin&&<p>Use your <Link href={dashboardPath(user.role)}>dashboard</Link> to continue onboarding.</p>}
    {admin&&<>
      {board.launch&&<article><h2>Pune launch</h2>
        <div className={css.stats}>
          <span>Verified offices<b>{board.launch.verified} / 10</b></span>
          <span>Visit requests<b>{applications.filter(a=>a.request&&a.request.visit!=="Shortlist only"&&a.state!=="Declined").length}</b></span>
          <span>Open slots<b>{board.launch.open}</b></span>
          <span>Upcoming visits<b>{board.launch.booked}</b></span>
        </div>
        <p>Only approved Pune offices with current identity and ownership checks count toward the target. Requests do not reserve slots.</p>
        <nav>{["leasing","corporate","referral"].map(v=><button key={v} onClick={()=>void run(async()=>{
          await navigator.clipboard.writeText("https://ricozz-offices.vercel.app/pune?via="+v+(v==="leasing"?"&role=landlord":""));
          say("Application link copied.");
        })}>Copy {v} link</button>)}</nav>
        <Link href="/enquiries">Schedule visits & collect commission →</Link>
      </article>}
      {invite&&<article aria-label="Invitation"><strong>Private link for {invite.email}</strong>
        <p>Send only to this verified address. Valid once for 24 hours. No email has been sent.</p>
        <input readOnly aria-label="Private invitation" value={invite.url} onFocus={e=>e.target.select()}/>
        <button onClick={()=>void run(async()=>{await navigator.clipboard.writeText(invite.url);say("Link copied.")})}>Copy link</button>
        <button onClick={()=>link(undefined)}>Hide</button></article>}
      <div className={css.stats}>
        <span>Landlords joined<b>{joined.filter(a=>a.role==="Landlord").length}</b></span>
        <span>Approved offices<b>{joined.flatMap(a=>a.properties).filter(l=>l.status==="Approved").length}</b></span>
        <span>Customers joined<b>{joined.filter(a=>a.role==="Tenant").length}</b></span>
        <span>Pilot responses<b>{responses.length}</b></span>
      </div>
      <nav>{["Applications","Feedback"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{view(t);select("All")}}>{t}</button>)}
        <button disabled={busy} onClick={()=>void run(async()=>set(await call("manage")))}>Refresh</button></nav>
      <label>Filter by status<select value={filter} onChange={e=>select(e.target.value)}>
        {["All","New",...(tab==="Applications"?["Invited","Expired","Joined","Declined"]:["Reviewing","Resolved"])].map(t=><option key={t}>{t}</option>)}
      </select></label>
      {tab==="Applications"?<>
        <p>Confirm the contact and authority before inviting. Review landlord companies in <Link href="/users">Users &amp; access</Link>. Verify individual offices in <Link href="/admin/dashboard">Listing reviews</Link>.</p>
        {applications.filter(a=>filter==="All"||filter===a.state).map(a=><article key={a._id}>
          <small>{a.role==="Tenant"?"CUSTOMER":"LANDLORD"} · {a.state}</small><h2>{a.company} · {a.city}</h2>
          <p>{a.name} · {a.email} · {a.phone}</p>
          {a.campaign&&<p>Source · {a.campaign} {a.availableFrom&&" · Available from "+a.availableFrom}</p>}
          {a.request&&<><p>{a.request.locality} · {a.request.minArea} sq ft minimum · ₹{a.request.maxRent.toLocaleString("en-IN")}/mo ceiling · {a.request.visit}</p>
            {!a.matches?.length&&<p>No verified office matches yet.</p>}
            {a.matches?.map(m=><p key={m.id}><Link href={"/listings/"+m.id}>{m.title}</Link> · {m.area} sq ft · ₹{m.rent.toLocaleString("en-IN")} · {m.next?"Next opening "+new Date(m.next).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":"Awaiting landlord slots"}</p>)}</>}
          {a.registration&&<p>Registration {a.registration} · Check business details, work email and authority before approving.</p>}{a.office?.title&&<p>{a.office.title} · {a.office.locality} · {a.office.area} sq ft · ₹{a.office.rent.toLocaleString("en-IN")}/month</p>}
          {a.state==="Joined"&&a.role==="Landlord"&&<p>Company review · {a.review||"Not submitted"}</p>}
          {a.properties.map((l,i)=><p key={i}>{l.title} · {l.status}</p>)}
          {!["Joined","Declined"].includes(a.state)&&<nav><button disabled={busy} onClick={()=>decision(a,"Invite")}>{a.state==="New"?(a.registration?"Verify & invite landlord":"Create invitation"):"Replace invitation"}</button>
          <button disabled={busy} onClick={()=>decision(a,"Decline")}>Decline</button></nav>}
        </article>)}
      </>:<>
        <p>Invited pilot average · {responses.length?(responses.reduce((n,r)=>n+r.rating,0)/responses.length).toFixed(1)+"/5":"No responses yet"}</p>
        {feedback.filter(f=>filter==="All"||filter===f.state).map(f=><article key={f._id}>
          <small>{f.pilot?"INVITED PILOT":"OTHER ACCOUNT"} · {f.state} · {new Date(f.updatedAt).toLocaleDateString("en-IN")}</small>
          <h2>{f.topic} · {f.rating}/5</h2><p>{f.comment}</p>{f.contactEmail&&<p>Follow-up requested · {f.contactEmail}</p>}
          <nav>{["Reviewing","Resolved"].filter(s=>s!==f.state).map(state=><button key={state} disabled={busy} onClick={()=>void run(async()=>{
            await call("triage",{id:f._id,version:f.__v,state});set(await call("manage"));
          })}>{state==="Resolved"?"Resolve":"Review"}</button>)}</nav>
        </article>)}
      </>}
      {!(tab==="Applications"?applications:feedback).some(r=>filter==="All"||r.state===filter)&&<p>No matching records.</p>}
    </>}
  </main>
}
