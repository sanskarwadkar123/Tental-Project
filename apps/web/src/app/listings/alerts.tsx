"use client";
import {useEffect,useState,useRef} from "react";
import {Bell,X} from "lucide-react";
import {useAuth} from "@/components/auth/auth-provider";
import {request} from "./data";
import css from "./alerts.module.css";

type Alert={id:string;text:string;href:string;at:string};
type Feed={data:Alert[];readAt:string|null;now:string;publicKey?:string};
const capability=()=>("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window);
export default function Alerts(){
  const {user}=useAuth();
  if(!user||!["Tenant","Landlord","Admin","Super Admin","Consultant"].includes(user.role)||
    (user.role==="Landlord"&&user.marketplace&&user.reviewState!=="Approved"))return null;
  return <Inbox key={user.id} account={user.id}/>;
}

function Inbox({account}:{account:string}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [feed,setFeed]=useState<Feed>();
  const [error,setError]=useState("");
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [stale,setStale]=useState(false);
  const [toast,setToast]=useState("");
  const pref="ricozz-push:"+account;
  useEffect(()=>{
    let stopped=false,loading=false;
    let last:string|undefined;
    let timer:number|undefined;
    async function refresh(){
      if(loading||document.hidden)return;
      loading=true;
      try{
        const result:Feed=await request("/alerts");
        if(stopped)return;
        setFeed(result);setStale(false);
        const newest=result.data[0];
        if(last!==undefined&&newest&&last!==newest.id){
          window.dispatchEvent(new Event("ricozz-board-update"));
          if(newest.at>(result.readAt||"")){
            setToast(newest.text);
            window.clearTimeout(timer);
            timer=window.setTimeout(()=>setToast(""),6000);
          }
        }
        last=newest?.id||"";
      }catch{if(!stopped)setStale(true);}
      finally{loading=false;}
    }
    function handle(e:MessageEvent){
      if(e.data==="ricozz-open-alerts")dialog.current?.showModal();
      if(e.data==="ricozz-alert"||e.data==="ricozz-open-alerts")void refresh();
    }
    void refresh();
    const ticker=setInterval(refresh,15000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("ricozz-refresh",refresh);
    if(capability()){
      navigator.serviceWorker.addEventListener("message",handle);
      if(localStorage.getItem(pref)==="yes"&&Notification.permission==="granted"){
        void navigator.serviceWorker.getRegistration().then(reg=>reg?.pushManager.getSubscription()).then(async sub=>{
          if(!sub||stopped)return;
          await request("/alerts/device","POST",sub.toJSON());
          if(!stopped)setEnabled(true);
        }).catch(()=>{});
      }
    }
    return ()=>{
      stopped=true;clearInterval(ticker);window.clearTimeout(timer);
      window.removeEventListener("ricozz-refresh",refresh);
      document.removeEventListener("visibilitychange",refresh);
      navigator.serviceWorker?.removeEventListener("message",handle);
    };
  },[pref]);

  async function toggle(){
    setBusy(true);setError("");
    try{
      if(!capability()||!feed?.publicKey)throw Error("Push unavailable here. In-app alerts remain active.");
      if(!enabled&&await Notification.requestPermission()!=="granted")throw Error("Allow notifications in browser settings to enable alerts.");
      await navigator.serviceWorker.register("/alerts-sw.js");
      const reg=await navigator.serviceWorker.ready;
      const existing=await reg.pushManager.getSubscription();
      if(existing){
        await request("/alerts/device","DELETE",{endpoint:existing.endpoint});
        await existing.unsubscribe();
      }
      if(enabled){localStorage.removeItem(pref);setEnabled(false);return;}
      const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:feed.publicKey});
      try{await request("/alerts/device","POST",sub.toJSON());}
      catch(e){await sub.unsubscribe();throw e;}
      localStorage.setItem(pref,"yes");setEnabled(true);
    }catch(e){setError(e instanceof Error?e.message:"Could not change push settings.");}
    finally{setBusy(false);}
  }
  const unread=feed?.data.filter(x=>x.at>(feed.readAt||"")).length||0;
  async function read(){
    if(!feed)return;
    setBusy(true);
    try{
      await request("/alerts/read","POST",{at:feed.now});
      setFeed(prev=>prev&&({...prev,readAt:feed.now}));
      setToast("");
    }catch{setError("Unable to mark alerts as read.");}
    finally{setBusy(false);}
  }
  return <div className={css.root}>
    <button className={css.bell} aria-label={"Notifications · "+unread+" unread"} onClick={()=>{
      setToast("");dialog.current?.showModal();window.dispatchEvent(new Event("ricozz-refresh"));
    }}><Bell size={21}/>{unread>0&&<b>{unread}</b>}</button>
    {toast&&<div role="status" className={css.toast}>{toast}</div>}
    <dialog className={css.panel} ref={dialog} aria-label="Notifications">
      <button className={css.close} aria-label="Close notifications" onClick={()=>dialog.current?.close()}><X size={18}/></button>
      <h2>Notifications</h2>
      <p>Visit reminders appear here within 24 hours and 1 hour of your appointment. Add a visit to your calendar for offline reminders.</p>
      <div className={css.controls}>
        <button disabled={busy||!unread} onClick={read}>Mark all read</button>
        <button disabled={busy||!feed} onClick={toggle}>{enabled?"Disable browser alerts":"Enable browser alerts"}</button>
      </div>
      {error&&<p role="alert">{error}</p>}
      {stale?<p>Unable to refresh. Retrying…</p>:!feed?<p>Loading…</p>:!feed.data.length?<p>No updates yet.</p>:null}
      {feed?.data.map(item=><a key={item.id} href={item.href} data-new={item.at>(feed.readAt||"")}>
        {item.text}<small>{new Date(item.at).toLocaleString("en-IN")}</small>
      </a>)}
    </dialog>
  </div>;
}
