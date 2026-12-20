"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, ArrowRight, Bookmark, MessagesSquare, Search } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Skyline } from "../listings/storefront";
import styles from "./market.module.css";

export default function Offices(){
  const {ready,user,signIn,signOut}=useAuth();
  const [login,setLogin]=useState(false);
  const [error,setError]=useState("");
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    setLogin(new URLSearchParams(location.search).has("login"));
    if(user?.role==="Tenant") location.replace("/customers");
  },[user]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    setBusy(true);setError("");
    const values=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;
    try{
      if(!login){
        const response=await fetch(process.env.NEXT_PUBLIC_API_URL+"/auth/customers",{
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
    <header><strong><Building2/> RICOZZ</strong>Office rentals</header>
    <div className={styles.split}>
      <section>
        <div className={styles.illustration}><Skyline/></div>
        <small>COMMERCIAL REAL ESTATE</small>
        <h1>Find room for <em>your team.</em></h1>
        <p>Explore offices for rent, from furnished suites to full floors. Sign in to see available spaces and monthly prices.</p>
        <ul>
          <li><Search/> Explore featured offices on the map</li>
          <li><Bookmark/> Compare rents and get personalised picks</li>
          <li><MessagesSquare/> Negotiate rent directly with landlords</li>
        </ul>
      </section>
      {user && user.role!=="Tenant" ? <section><h2>Use a customer account</h2><button onClick={signOut}>Sign out</button></section> :
      <form onSubmit={submit}>
        <h2>{login?"Welcome back":"Create a customer account"}</h2>
        <p>{login?"New to Ricozz?":"Already registered?"} <button type="button" disabled={busy} onClick={()=>{setLogin(!login);setError("");}}>{login?"Sign up":"Log in"}</button></p>
        {!login && <>
          <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label>
          <label>Company<input name="company" autoComplete="organization" required minLength={2} maxLength={150}/></label>
          <label>Phone<input type="tel" name="phone" autoComplete="tel" required pattern="[+]?[0-9]{8,15}" placeholder="+91XXXXXXXXXX"/></label>
        </>}
        <label>Work email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        <label>Password<input name="password" type={show?"text":"password"} autoComplete={login?"current-password":"new-password"} required minLength={login?1:12} maxLength={login?128:72}/></label>
        <button type="button" className={styles.reveal} onClick={()=>setShow(!show)}>{show?"Hide password":"Show password"}</button>
        {!login && <small>Use 12+ characters with uppercase, lowercase, a number and a symbol. Ricozz saves your contact details for office enquiries.</small>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy||!ready||!!user}>{busy?"Please wait…":login?"Log in":"Sign up and explore"} <ArrowRight size={18}/></button>
      </form>}
    </div>
  </main>;
}
