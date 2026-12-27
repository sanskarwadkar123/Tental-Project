"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, ArrowRight, Bookmark, MessagesSquare, Search } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Skyline } from "../listings/storefront";
import styles from "./market.module.css";

export default function Offices(){
  const {ready,user,signIn,signOut}=useAuth();
  const [landlord,setLandlord]=useState(false);
  const [sent,setSent]=useState("");
  const [login,setLogin]=useState(false);
  const [error,setError]=useState("");
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    const owner=params.has("landlord")&&process.env.NEXT_PUBLIC_MARKETPLACE!=="true";
    setLandlord(owner);
    if(owner&&user?.role==="Landlord")location.replace("/landlord/dashboard");
    setLogin(params.has("login"));
    if(user?.role==="Tenant"){
      const term=params.get("q")?.slice(0,100);
      location.replace(params.get("next")==="profile"?"/profile":"/customers"+(term?"?q="+encodeURIComponent(term):""));
    }
  },[user]);
  async function send(form:HTMLFormElement){
    const email=String(new FormData(form).get("email")||"");
    setBusy(true);setError("");
    try{
      const response=await fetch(process.env.NEXT_PUBLIC_API_URL+"/auth/email-code",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email,purpose:landlord?"landlord":"customer"})
      });
      if(!response.ok)throw Error((await response.json()).message);
      setSent(email);
    }catch(e){setError(e instanceof Error?e.message:"Unable to send code.");}
    finally{setBusy(false);}
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    if(!login&&!sent){await send(event.currentTarget);return;}
    setBusy(true);setError("");
    const values=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;
    try{
      if(!login){
        if(!values.registration)delete values.registration;
        const response=await fetch(process.env.NEXT_PUBLIC_API_URL+(landlord?"/auth/landlords":"/auth/customers"),{
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(values)
        });
        if(!response.ok)throw Error((await response.json()).message||"Please check your details.");
        setLogin(true);
      }
      await signIn(values.email,values.password);
    }catch(e){setError(e instanceof Error?e.message:"Please try again.");}
    finally{setBusy(false);}
  }
  return <main className={styles.market}>
    <header><a href="/home"><strong><Building2/> RICOZZ</strong></a>Office rentals</header>
    <div className={styles.split}>
      <section>
        <div className={styles.illustration}><Skyline/></div>
        <small>COMMERCIAL REAL ESTATE</small>
        <h1>{landlord?<>List your <em>office.</em></>:<>Find room for <em>your team.</em></>}</h1>
        {landlord?<p>Verify your email and submit your company for approval. Once approved, you can list properties, respond to offers and arrange visits.</p>:<>
        <p>Explore offices for rent, from furnished suites to full floors. Sign in to see available spaces and monthly prices.</p>
        <ul>
          <li><Search/> Explore featured offices on the map</li>
          <li><Bookmark/> Compare rents and get personalised picks</li>
          <li><MessagesSquare/> Negotiate rent directly with landlords</li>
        </ul>
        <p><a style={{textDecoration:"underline"}} href="/pune?via=corporate">Request a Pune office shortlist or visit →</a></p>
        <a style={{textDecoration:"underline"}} href="https://tenant-representation-web.vercel.app/landlord/start">List your office as a landlord ↗</a></>}
      </section>
      {user && user.role!=="Tenant" ? <section><h2>Use a customer account</h2><button onClick={signOut}>Sign out</button></section> :
      <form onSubmit={submit}>
        <a style={{fontWeight:700,textDecoration:"underline"}} href={landlord?"/pilot?role=landlord":"/pilot"}>Request a pilot invitation →</a>
        <h2>{login?"Welcome back":landlord?"Landlord application":"Create a customer account"}</h2>
        <p>{login?"New to Ricozz?":"Already registered?"} <button type="button" disabled={busy} onClick={()=>{setLogin(!login);setError("");setSent("");}}>{login?"Sign up":"Log in"}</button></p>
        {!login && <>
          <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label>
          <label>Company<input name="company" autoComplete="organization" required minLength={2} maxLength={150}/></label>
          <label>GSTIN or company registration number {landlord?"":"(optional)"}<input name="registration" required={landlord} minLength={6} maxLength={32}/></label>
          <label>Phone<input type="tel" name="phone" autoComplete="tel" required pattern="[+]?[0-9]{8,15}" placeholder="+91XXXXXXXXXX"/></label>
        </>}
        <label>Work email<input name="email" type="email" onChange={()=>setSent("")} autoComplete="email" required maxLength={254}/></label>
        <label>Password<input name="password" type={show?"text":"password"} autoComplete={login?"current-password":"new-password"} required minLength={login?1:12} maxLength={login?128:72}/></label>
        <button type="button" className={styles.reveal} onClick={()=>setShow(!show)}>{show?"Hide password":"Show password"}</button>
        {!login && <small>Use 12+ characters with uppercase, lowercase, a number and a symbol. Ricozz saves your contact details for office enquiries.</small>}
        {login&&<a href="/forgot-password">Forgot password?</a>}
        {!login&&<small>Email delivery is in test mode. Only the Resend account owner can receive a code. Other users can request an admin invitation.</small>}
        {!login&&sent&&<>
          <label>Verification code<input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required/></label>
          <small>Sent to {sent}. Valid for 10 minutes. You can resend after 60 seconds.</small>
          <button type="button" disabled={busy} onClick={e=>void send(e.currentTarget.form!)}>Resend code</button>
        </>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy||!ready||!!user}>{busy?"Please wait…":login?"Log in":!sent?"Send verification code":landlord?"Verify and apply":"Verify and explore"} <ArrowRight size={18}/></button>
      </form>}
      <details style={{marginTop:16,fontSize:14,lineHeight:1.6}}>
        <summary>Pilot access, privacy &amp; support</summary>
        <p>Access is by invitation while email verification is in test mode. If you cannot receive a code, contact the Ricozz representative who invited you.</p>
        <p>Ricozz uses account and company information to review applications and coordinate enquiries. Staff manage follow-ups and appointments. Landlords can see your negotiation messages. Please keep identity documents and payment details out of chat.</p>
        <p>Confirm office availability and ownership before making commitments. A price agreement in chat does not complete a lease. For a correction, deletion request or suspicious listing, share the office title with your Ricozz representative.</p>
      </details>
    </div>
  </main>;
}
