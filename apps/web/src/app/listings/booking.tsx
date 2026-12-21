import {useState,useEffect} from "react";
import Link from "next/link";
import {request} from "./data";
import styles from "./listings.module.css";

type Time={_id:string;start:string};
type Options={data:Time[];scheduled?:Time;linked:boolean};
const when=(start:string)=>new Date(start).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST";
export default function Booking({listing,booked}:{listing:string;booked:()=>void}){
  const [options,setOptions]=useState<Options>();
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(busy)return;
    let active=true;
    const load=async()=>{
      if(document.hidden)return;
      try{
        const result=await request("/instant/"+listing);
        if(active)setOptions(result);
      }catch{if(active)setNotice("Visit times unavailable. Please retry.");}
    };
    void load();
    const timer=setInterval(load,20000);
    return ()=>{active=false;clearInterval(timer);};
  },[listing,busy,revision]);
  async function reserve(slot:Time){
    if(!window.confirm("Book this one-hour visit for "+when(slot.start)+"? This shares your enquiry with Ricozz."))return;
    setBusy(true);setNotice("");
    try{
      const result=await request("/instant","POST",{slot:slot._id,listing});
      setOptions({data:[],linked:true,scheduled:slot});
      setNotice("Visit confirmed for "+when(result.start));
      booked();
    }catch(e){setNotice(e instanceof Error?e.message:"Please check My visits before retrying.");}
    finally{setBusy(false);}
  }
  return <div id="book-visit">
    <h2>Book a site visit</h2>
    {notice&&<p role="status">{notice}</p>}
    {options?.scheduled?<p>Scheduled · {when(options.scheduled.start)}</p>:<>
      <p>{!options?"Checking availability…":!options.linked?"Contact Ricozz to link your customer profile.":!options.data.length?"No available slots right now. Send an enquiry for more times.":"Choose a one-hour visit. Booking creates an enquiry and reserves a consultant."}</p>
      <div className={styles.strip}>{options?.data.map(slot=>
        <button style={{width:"auto",padding:12}} disabled={busy} key={slot._id} onClick={()=>reserve(slot)}>{when(slot.start)}</button>)}</div>
      <button className={styles.secondary} disabled={busy} onClick={()=>{setNotice("");setRevision(n=>n+1);}}>Refresh times</button>
    </>}
    <Link className={styles.detailLink} href="/enquiries">My visits &amp; calendar ↗</Link>
  </div>;
}
