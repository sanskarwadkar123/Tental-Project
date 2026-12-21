"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { dashboardPath } from "@/lib/dashboard";
import { request } from "../listings/data";
import styles from "./chat.module.css";

type Office={_id:string;title:string;city:string;rent:number;minimum:number;__v:number};
type Message={sender:string;action:string;text?:string;amount?:number;at:string};
type Chat={id:string;listing:string;revision:number;version:number;rent:number;messages:Message[];offer?:number;proposer?:string;agreed?:number};
type Inbox={offices:Office[];data:Chat[]};
const money=(n:number)=>"₹"+n.toLocaleString("en-IN");
const actions:Record<string,string>={offer:"Proposed",accept:"Accepted",decline:"Declined"};

export default function RentChat(){
  const {user,ready}=useAuth();
  const [inbox,setInbox]=useState<Inbox>({offices:[],data:[]});
  const [selected,setSelected]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [amount,setAmount]=useState("");
  const [text,setText]=useState("");
  const history=useRef<HTMLDivElement>(null);
  const sequence=useRef(0);
  const customer=user?.role==="Tenant";
  const allowed=customer || user?.role==="Landlord";
  const chat=inbox.data.find(c=>c.id===selected);
  const office=inbox.offices.find(o=>o._id===(chat?.listing||selected));
  const archived=!!chat && chat.revision!==office?.__v;
  const other=customer?"Landlord":"Customer";

  function choose(key:string){
    setSelected(key);setText("");setAmount("");setNotice("");
  }
  useEffect(()=>{
    if(!ready)return;
    if(!user){location.replace("/login");return;}
    if(!allowed){location.replace("/");return;}
    let stopped=false;
    async function refresh(){
      if(document.hidden)return;
      const token=++sequence.current;
      try{
        const result:Inbox=await request("/chat");
        if(stopped || token!==sequence.current)return;
        setInbox(result);
        setLoaded(true);
        setSelected(previous=>{
          const key=previous||new URLSearchParams(location.search).get("thread")||new URLSearchParams(location.search).get("office")||result.data[0]?.id||"";
          const item=result.offices.find(o=>o._id===key);
          return result.data.find(c=>c.listing===key && c.revision===item?.__v)?.id||key;
        });
      }catch(error){if(!stopped)setNotice(error instanceof Error?error.message:"Unable to refresh.");}
    }
    void refresh();
    const timer=setInterval(refresh,12000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{stopped=true;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[ready,user,allowed]);
  useEffect(()=>{
    if(history.current) history.current.scrollTop=history.current.scrollHeight;
  },[selected,chat?.messages.length]);

  async function send(action:string,price?:number){
    if(!office||busy)return;
    setBusy(true);setNotice("");
    try{
      const result=await request("/chat","POST",{listing:office._id,thread:chat?.id,revision:office.__v,
        version:chat?.version??0,action,amount:price,text:action==="message"?text.trim():undefined});
      setText("");setAmount("");
      const fresh=await request("/chat");
      sequence.current++;
      setInbox(fresh);setSelected(result.id);
    }catch(error){setNotice(error instanceof Error?error.message:"Send failed. Check the conversation.");}
    finally{setBusy(false);}
  }
  if(!allowed)return <p>Checking access…</p>;
  const floor=office?.minimum||0;
  const invalid=!!amount && (!Number.isInteger(+amount)||+amount<floor||+amount>(office?.rent||0));
  return <main className={styles.page}>
    <header><strong>RICOZZ</strong><Link href={dashboardPath(user.role)}>← {customer?"Browse offices":"My properties"}</Link></header>
    <h1>Rent negotiations</h1>
    {notice && <p role="alert">{notice}</p>}
    <div className={styles.layout}>
      <aside>
        <h2>Conversations</h2>
        {!inbox.data.length && <p>{!loaded?"Loading…":customer?"Start a chat from an office listing.":"Customer messages will appear here."}</p>}
        {inbox.data.map(item=>{
          const place=inbox.offices.find(o=>o._id===item.listing);
          const last=item.messages.at(-1);
          return <button key={item.id} disabled={busy} aria-pressed={selected===item.id} onClick={()=>choose(item.id)}>
            <b>{place?.title}</b>
            <small>{customer?place?.city:"Customer · "+item.id.slice(-6)} · {item.revision!==place?.__v?"Archived":item.agreed?"Agreed":item.offer?money(item.offer):"Open"}</small>
            <span>{last?.text||actions[last?.action||""]}</span>
          </button>;
        })}
      </aside>
      {!office || (!chat && !customer) ? <section><h2>{loaded?"Select a conversation":"Loading…"}</h2>
        {loaded && <p>Only approved offices are available for negotiation.</p>}</section> :
      <section>
        <Link href={"/listings/"+office._id}>{office.city} · View office ↗</Link>
        <h2>{office.title}</h2>
        <div className={styles.prices}><div>Listed monthly rent<b>{money(office.rent)}</b></div>
          <div>Minimum · 3.5% limit<b>{money(floor)}</b></div></div>
        <div className={styles.history} ref={history} role="log" aria-label="Rent conversation">
          {!chat && <p>Message the landlord or propose a monthly rent. Only offers sent with the offer button can be accepted.</p>}
          {chat?.messages.map((m,i)=><article key={i} data-mine={m.sender===user.role}>
            <small>{m.sender===user.role?"You":other} · {new Date(m.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</small>
            {m.amount?<b>{actions[m.action]} {money(m.amount)} / month</b>:m.text}
          </article>)}
        </div>
        {chat?.agreed && <p><b>Agreed in principle · {money(chat.agreed)} per month</b>. A separate lease is required.</p>}
        {archived ? <p>The listing changed. This conversation is read-only.</p> : !chat?.agreed && <>
          {chat?.offer && <div className={styles.row}><b>{chat.proposer===user.role?"Your offer":other+" offered"} · {money(chat.offer)}</b>
            {chat.proposer!==user.role && <>
              <button disabled={busy} onClick={()=>send("accept",chat.offer)}>Accept</button>
              <button disabled={busy} onClick={()=>send("decline",chat.offer)}>Decline</button>
            </>}</div>}
          <form onSubmit={e=>{e.preventDefault();void send("message");}}>
            <input aria-label="Message" placeholder={"Message the "+other.toLowerCase()} maxLength={1000} value={text} onChange={e=>setText(e.target.value)}/>
            <button disabled={busy||!text.trim()}>Send</button>
          </form>
          <form onSubmit={e=>{e.preventDefault();void send("offer",+amount);}}>
            <input aria-label="Monthly offer in rupees" placeholder="Monthly offer (₹)" required type="number" min={floor} max={office.rent} value={amount} onChange={e=>setAmount(e.target.value)}/>
            <button disabled={busy||!amount||invalid}>{chat?.offer?"Counteroffer":"Make offer"}</button>
          </form>
          {invalid && <p role="alert">Enter whole rupees from {money(floor)} to {money(office.rent)}.</p>}
          <small>Offers use the listed rent as their starting point. Accepting closes this negotiation.</small>
        </>}
      </section>}
    </div>
  </main>;
}
