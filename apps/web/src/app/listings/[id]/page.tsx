"use client";
import Booking from "../booking";
import {LocationMap} from "../location";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { dashboardPath } from "@/lib/dashboard";
import { request, type Listing } from "../data";
import Photo from "../photo";
import styles from "../listings.module.css";

export default function PropertyDetails() {
  const { id } = useParams<{id:string}>();
  const { user, ready } = useAuth();
  const [listing,setListing] = useState<Listing>();
  const [index,setIndex] = useState(0);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const path = "/" + id;
  useEffect(() => {
    if (!ready) return;
    if (!user) { window.location.replace("/login"); return; }
    let active = true;
    setListing(undefined);
    setIndex(0);
    setNotice("");
    request(path).then(result => { if (active) setListing(result.data); })
      .catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, [ready,user,path]);

  async function change(action: () => Promise<void>, success: string) {
    setBusy(true);
    setNotice("");
    let message = success;
    try { await action(); }
    catch (error) { message = error instanceof Error ? error.message : "Please try again."; }
    try {
      setListing((await request(path)).data);
      setIndex(0);
    } catch {
      setListing(undefined);
      message += " Reload to check the current listing.";
    } finally { setNotice(message); setBusy(false); }
  }
  const row = listing?._id === id ? listing : undefined;
  const photos = row?.photos || [];
  const current = photos[index];
  const canEdit = user?.role === "Landlord" && row?.status !== "Withdrawn";
  return <main className={styles.page}>
    <header><strong>RICOZZ</strong><Link href={dashboardPath(user?.role || "")}>← Dashboard</Link></header>
    <p role="status">{notice || (!row ? "Loading property…" : "")}</p>
    {row && <><small>{[row.locality,row.city,row.status].filter(Boolean).join(" · ")}</small>
      <h1>{row.title}</h1>
      <dl>{[["Monthly rent","₹"+row.rent.toLocaleString("en-IN")],["Area",row.area.toLocaleString("en-IN")+" sq ft"],["Monthly rent / sq ft","₹"+(row.rent/row.area).toFixed(2)]].map(([label,value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <section>
        <article>
          {current ? <>
            <Photo key={current._id} id={id} photo={current._id} alt={row.title+" · photo "+(index+1)}/>
            <footer>
              <button disabled={!index || busy} onClick={()=>setIndex(index-1)}>Previous</button>
              {index+1} of {photos.length}
              <button disabled={index+1===photos.length || busy} onClick={()=>setIndex(index+1)}>Next</button>
            </footer>
            <div className={styles.strip}>{photos.map((item,i)=>
              <button key={item._id} disabled={busy} aria-label={"Show photo "+(i+1)} aria-pressed={i===index} onClick={()=>setIndex(i)}>
                <Photo id={id} photo={item._id} small alt=""/>
              </button>)}</div>
            {canEdit && <button disabled={busy} className={styles.secondary} onClick={()=>{
              if (window.confirm("Remove this photo and return the property to review?")) {
                void change(async()=>{await request(path+"/photos/"+current._id,"DELETE",{version:row.__v});},"Photo removed. Awaiting review.");
              }
            }}>Remove selected photo</button>}
          </> : <p>No photos yet.</p>}
        </article>
        <article>
          <h2>Office details</h2>
          <p>{row.furnishing || "Furnishing unspecified"}</p>
          <p style={{whiteSpace:"pre-wrap"}}>{row.description || "No additional details provided."}</p>
          {row.pin?<LocationMap pin={row.pin}/>:<p>Exact location pending landlord confirmation.</p>}
          {row.owner && <p>Landlord · {row.owner.name} ({row.owner.email})</p>}
          {user?.role==="Tenant" && <>
            <Booking key={id} listing={id} booked={()=>setListing(prev=>prev?{...prev,enquired:true}:prev)}/>
            <Link className={styles.chatLink} href={"/rent-chat?office="+id}>Negotiate rent</Link>
            <p>Share your name and email with Ricozz to discuss this office.</p>
            <button disabled={busy || row.enquired} onClick={()=>change(async()=>{await request(path+"/enquiries","POST");},"Enquiry sent to Ricozz.")}>{row.enquired ? "Enquiry sent" : "Send enquiry"}</button>
          </>}
          {canEdit && <>
            <h2>Manage photos · {photos.length}/8</h2>
            <p>The first photo is the cover. Adding or removing photos sends this office back for review and hides it from clients until approved.</p>
            {photos.length < 8 && <form onSubmit={event=>{
              event.preventDefault();
              const input = event.currentTarget.elements.namedItem("images") as HTMLInputElement;
              const files = Array.from(input.files || []);
              if (files.length+photos.length>8 || files.some(file=>file.size>4194304)) {
                setNotice("Choose up to "+(8-photos.length)+" images, each 4 MB or smaller."); return;
              }
              input.value="";
              void change(async()=>{
                let version = row.__v;
                for (const [i,file] of files.entries()) {
                  setNotice("Uploading "+(i+1)+" of "+files.length+"…");
                  const data = new FormData();
                  data.append("photo",file);
                  data.append("version",String(version));
                  try { version = (await request(path+"/photos","POST",data)).version; }
                  catch(error) { throw new Error(i+" uploaded. "+(error instanceof Error ? error.message : "Upload stopped.")); }
                }
              },"Photos saved. Awaiting review.");
            }}>
              <label>JPEG, PNG or WebP · 4 MB each<input name="images" type="file" multiple required disabled={busy} accept="image/jpeg,image/png,image/webp"/></label>
              <button disabled={busy}>Upload for review</button>
            </form>}
          </>}
        </article>
      </section>
    </>}
  </main>;
}
