"use client";
import {useState,useEffect,type FormEvent} from "react";
import {apiFetch} from "@/lib/api";
import {useAuth} from "@/components/auth/auth-provider";
import {dashboardPath} from "@/lib/dashboard";
import css from "./security.module.css";

type Review={company:string;phone:string;registration:string;state:string;note?:string};
type Item={_id:string;name:string;role:string;email:string;companyReview:Review};
async function call(path:string,body?:object){
  const res=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/auth/"+path,body?
    {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
  const data=await res.json();
  if(!res.ok)throw Error(data.message||"Unable to complete request.");
  return data;
}
function fields(e:FormEvent<HTMLFormElement>){
  e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget));
}
export function Reviews(){
  const [rows,setRows]=useState<Item[]>([]);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function refresh(){
    try{setRows((await call("reviews")).data);}catch{setMessage("Unable to load reviews.");}
  }
  useEffect(()=>{void refresh();},[]);
  return <details className={css.panel} open={!!rows.length || !!message}>
    <summary>Company verification · {rows.length} pending</summary>
    <p>Check the legal name, registration number and applicant’s authority against independent records before approving. The applicant will see your note.</p>
    <button disabled={busy} onClick={()=>void refresh()}>Refresh reviews</button>
    {message&&<p role="status">{message}</p>}
    {rows.map(({_id,name,role,email,companyReview:r})=>
      <form key={_id} onSubmit={async e=>{
        const values=fields(e);setBusy(true);
        try{
          await call("reviews",{id:_id,registration:r.registration,...values});
          setMessage("Decision saved for "+r.company);await refresh();
        }catch(e){setMessage((e as Error).message);}
        finally{setBusy(false);}
      }}>
        <h3>{r.company} · {role}</h3>
        <p>{r.registration} · {name} · {email} · {r.phone}</p>
        <label>Decision<select name="state" defaultValue="" required><option value="">Choose decision</option><option>Approved</option><option>Rejected</option></select></label>
        <label>Review note<input name="note" required minLength={3} maxLength={240}/></label>
        <button disabled={busy}>Save decision</button>
      </form>)}
  </details>;
}

export function Account(){
  const {ready,user,signOut}=useAuth();
  const [data,setData]=useState<{verified:boolean;review?:Review}>();
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  useEffect(()=>{
    if(!ready)return;
    if(!user){location.replace("/login");return;}
    call("account").then(setData).catch(e=>setMsg(e.message));
  },[ready,user]);
  async function submit(path:string,body:object){
    setBusy(true);setMsg("");
    try{
      await call(path,body);
      if(path==="account/password"||path==="logout"){signOut();return;}
      if(path==="email-code"){setMsg("Check your email. Code expires in 10 minutes.");return;}
      setData(await call("account"));setMsg("Account updated.");
    }catch(e){setMsg((e as Error).message);}
    finally{setBusy(false);}
  }
  if(!user)return <p>Checking access…</p>;
  const r=data?.review;
  const blocked=user.role==="Landlord"&&user.marketplace&&r?.state!=="Approved";
  return <main className={css.page}>
    <div className={css.header}><b>RICOZZ</b>
      {user.role==="Tenant"&&<a href="/profile">My profile</a>}
      {!blocked&&<a href={dashboardPath(user.role)}>Dashboard ↗</a>}
      <button onClick={signOut}>Sign out</button>
    </div>
    <h1>Account security</h1>
    <p>{user.name} · {user.role} · {user.email}</p>
    {msg&&<p className={css.feedback} role="status">{msg}</p>}
    {data&&<>
      <section className={css.panel}>
        <h2>{data.verified?"Email verified":"Verify your email"}</h2>
        {!data.verified&&<form onSubmit={e=>void submit("account/verify",fields(e))}>
          <button type="button" disabled={busy} onClick={()=>void submit("email-code",{email:user.email,purpose:"existing"})}>Send verification code</button>
          <label>Six-digit code<input inputMode="numeric" name="otp" required pattern="[0-9]{6}"/></label>
          <button disabled={busy}>Verify email</button>
        </form>}
      </section>
      {["Tenant","Landlord"].includes(user.role)&&<section className={css.panel}>
        <h2>Company verification · {r?.state||"Not submitted"}</h2>
        {r&&<p>{r.company} · {r.registration}</p>}
        {r?.note&&<p>Reviewer feedback — {r.note}</p>}
        {blocked&&<p>Ricozz must approve your business before you can list offices. Refresh this page to check your status.</p>}
        {data.verified&&(!r||r.state==="Rejected")&&<form onSubmit={e=>void submit("account/company",fields(e))}>
          <label>Legal company name<input name="company" required minLength={2} maxLength={150} defaultValue={r?.company}/></label>
          <label>GSTIN or company registration number<input name="registration" required minLength={6} maxLength={32} defaultValue={r?.registration}/></label>
          <label>Phone<input name="phone" required pattern="[+]?[0-9]{8,15}" defaultValue={r?.phone}/></label>
          <button disabled={busy}>Submit for review</button>
        </form>}
      </section>}
      <section className={css.panel}>
        <h2>Change password</h2>
        <form onSubmit={e=>void submit("account/password",fields(e))}>
          <label>Current password<input type="password" name="current" autoComplete="current-password" required/></label>
          <label>New password<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required/></label>
          <small>Use uppercase, lowercase, a number and a symbol. Changing your password signs you out on all devices.</small>
          <button disabled={busy}>Change password</button>
        </form>
        <button disabled={busy} onClick={()=>void submit("logout",{})}>Sign out on all devices</button>
      </section>
    </>}
  </main>;
}
