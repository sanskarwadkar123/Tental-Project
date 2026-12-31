"use client";
import {useEffect,useState,type FormEvent} from "react";
import {Building2,ArrowRight,ShieldCheck,MapPin,CalendarDays,CheckCircle2} from "lucide-react";
import {useAuth} from "@/components/auth/auth-provider";
import {Skyline} from "../listings/storefront";
import styles from "../offices/market.module.css";
import css from "./owners.module.css";

export default function Owners(){
  const {ready,user,signIn,signOut}=useAuth();
  const [login,mode]=useState(false),[busy,lock]=useState(false),[sent,done]=useState(false);
  const [error,say]=useState(""),[show,reveal]=useState(false);
  useEffect(()=>{
    const sync=()=>{mode(new URLSearchParams(location.search).has("login"));say("");done(false)};
    sync();window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[]);
  useEffect(()=>{
    if(ready&&user?.role==="Landlord")location.replace(user.reviewState==="Approved"?"/landlord/dashboard":"/account");
  },[ready,user]);
  function toggle(){
    history.pushState(null,"",login?"/owners":"/owners?login=1");
    mode(!login);say("");done(false);reveal(false);
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const values=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;
    say("");lock(true);
    try{
      if(login){await signIn(values.email,values.password);return}
      const response=await fetch(process.env.NEXT_PUBLIC_API_URL+"/pilot/owner-signup",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...values,role:"Landlord",authority:values.authority==="on",consent:values.consent==="on"})
      });
      if(!response.ok)throw Error(response.status===429?"Too many requests. Please try later.":"Check your contact details and registration number.");
      done(true);
    }catch(e){say(e instanceof Error?e.message:"Please retry.")}
    finally{lock(false)}
  }
  return <main className={styles.market}>
    <header><strong><Building2/> RICOZZ</strong><a href="https://ricozz-offices.vercel.app">Looking for an office? ↗</a></header>
    <div className={styles.split}>
      <section>
        <div className={styles.illustration}><Skyline/></div>
        <small>LANDLORD PORTAL</small>
        <h1>Your offices.<em>One dashboard.</em></h1>
        <p>Manage your listings, respond to rent offers and arrange visits with corporate customers.</p>
        <ul>
          <li><ShieldCheck/> Admin review before your first upload</li>
          <li><MapPin/> Entrance pins, photos and monthly rent</li>
          <li><CalendarDays/> Viewing slots and enquiries in one place</li>
        </ul>
      </section>
      {!ready?<p>Loading…</p>:user?<section><h2>{user.role==="Landlord"?"Opening your account…":"Use a landlord account"}</h2><button onClick={signOut}>Sign out</button></section>:
      <form onSubmit={submit} key={login?"login":"signup"}>
        <small className={css.eyebrow}>RICOZZ FOR LANDLORDS</small>
        <h2>{login?"Landlord login":sent?"Registration submitted":"Create a landlord account"}</h2>
        {sent?<><CheckCircle2 size={38}/><p>Ricozz will review new requests. After approval, use the private invitation sent to your work email to set your password. The link expires after 24 hours. Duplicate requests do not replace your original details.</p>
          <button type="button" onClick={toggle}>Go to login</button></>:<>
          <p>{login?"New to Ricozz?":"Already activated?"} <button type="button" onClick={toggle} disabled={busy}>{login?"Sign up":"Log in"}</button></p>
          {!login&&<p>Register without an office listing. An admin checks your company and authority before issuing a private password setup link.</p>}
          {!login&&<label>Full name<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label>}
          <label>Work email<input name="email" type="email" required maxLength={254} autoComplete="username"/></label>
          {login?<><label>Password<input required name="password" type={show?"text":"password"} autoComplete="current-password" maxLength={128}/></label>
            <div className={css.links}><button type="button" onClick={()=>reveal(!show)}>{show?"Hide":"Show"} password</button><a href="/forgot-password">Forgot password?</a></div></>:
          <>
            <div className={css.pair}>
              <label>Company<input name="company" required autoComplete="organization" minLength={2} maxLength={150}/></label>
              <label>City<input name="city" required autoComplete="address-level2" minLength={2} maxLength={80}/></label>
              <label>Business registration / GSTIN<input name="registration" required minLength={6} maxLength={32}/></label>
              <label>Phone<input name="phone" autoComplete="tel" type="tel" required pattern="[+]?[0-9]{8,15}"/></label>
            </div>
            <label className={css.check}><input type="checkbox" required name="authority"/>I am authorised to represent this business.</label>
            <label className={css.check}><input type="checkbox" required name="consent"/><span>I agree to the <a href="/terms" target="_blank">terms</a> and to review of my details under the <a href="/privacy" target="_blank">privacy policy</a>.</span></label>
          </>}
          {error&&<p role="alert">{error}</p>}
          <button type="submit" disabled={busy}>{busy?"Please wait…":login?"Log in":"Register for admin review"} <ArrowRight size={18}/></button>
          {!login&&<small>Pilot test accounts only. <a href="/offices?landlord=1">Use email verification</a></small>}
        </>}
      </form>}
    </div>
  </main>
}
