import {useState,useRef} from "react";
import Link from "next/link";
import {Building2, Heart, Search, MessageCircle, CalendarDays, UserRound, ChevronRight, ChevronLeft, X} from "lucide-react";
import type { Listing } from "./data";
import Photo from "./photo";
import s from "./storefront.module.css";

export function Skyline(){
  return <svg viewBox="0 0 480 260" aria-hidden="true" className={s.sky}>
    <circle cx="297" cy="104" r="78" fill="#ffda96"/>
    {[[5,148,104],[334,87,102],[90,77,102],[392,143,84],[180,8,117],[290,167,75]].map(([x,y,w],i)=>
      <g key={x} transform={"translate("+x+" "+y+")"}>
        <path d={"M0 330V28L"+w*.62+" 0V330Z"} fill={i%2?"#689a89":"#40786b"}/>
        <path d={"M"+w*.62+" 0L"+w+" 23V330H"+w*.62+"Z"} fill="#123f38"/>
        {Array.from({length:7},(_,j)=><path key={j} d={"M"+(4+j*w*.085)+" "+(29-j*3.85)+"V300"} stroke="#c3ddc7" opacity=".72" strokeWidth="2"/>)}
        {Array.from({length:18},(_,j)=><path key={j} d={"M0 "+(41+j*15)+"l"+w*.62+" -27 "+w*.38+" 22"} fill="none" stroke="#123f38" strokeWidth="3"/>)}
      </g>)}
  </svg>;
}

export function Gallery({row}:{row:Listing}){
  const [index,setIndex]=useState(0);
  const start=useRef<number|null>(null);
  const list=row.photos||[];
  function slide(n:number){setIndex(i=>(i+n+list.length)%list.length);}
  return <div className={s.gallery} onTouchStart={e=>start.current=e.touches[0].clientX}
    onTouchEnd={e=>{if(start.current!==null&&list.length>1){
      const delta=start.current-e.changedTouches[0].clientX;
      if(Math.abs(delta)>50)slide(delta>0?1:-1);
    }start.current=null;}}>
    <Link href={"/listings/"+row._id} aria-label={"View "+row.title}>
      {list.length?<Photo id={row._id} photo={list[index%list.length]._id} alt={row.title} small/>:<><Skyline/><span>Photo pending</span></>}
    </Link>
    {list.length>1&&<>
      <button aria-label="Previous photo" onClick={()=>slide(-1)}><ChevronLeft/></button>
      <button aria-label="Next photo" onClick={()=>slide(1)}><ChevronRight/></button>
      <span aria-live="polite">{index%list.length+1} / {list.length}</span>
    </>}
  </div>;
}

type Props={name:string;email:string;rows:Listing[];browse:(tab:string)=>void;logout:()=>void};
export function CustomerNav({name,email,rows,browse,logout}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const saved=rows.filter(x=>x.saved);
  const enquiries=rows.filter(x=>x.enquired);
  function open(tab:string){dialog.current?.close();browse(tab);}
  return <>
    <header className={s.brand}><strong><Building2/>RICOZZ</strong>
      <div className={s.links}>
        <button aria-label="Browse all offices" onClick={()=>open("All")}><Search/>Browse</button>
        <button onClick={()=>open("Saved")}><Heart/>Saved ({saved.length})</button>
        <Link href="/rent-chat"><MessageCircle/>Rent chats</Link>
        <Link href="/enquiries"><CalendarDays/>Visits</Link>
        <button onClick={()=>dialog.current?.showModal()}><UserRound/>Profile</button>
      </div>
      <button onClick={logout}>Sign out</button>
    </header>
    <dialog className={s.profile} ref={dialog} aria-label="Customer profile">
      <button aria-label="Close profile" onClick={()=>dialog.current?.close()}><X size={18}/></button>
      <small>MY ACCOUNT</small><h2>{name}</h2><p>{email}</p>
      <button onClick={()=>open("Saved")}>Saved offices · {saved.length}</button>
      <button onClick={()=>open("Enquired")}>Enquired offices · {enquiries.length}</button>
      <Link href="/account">Company &amp; security ↗</Link>
      <Link href="/enquiries">My enquiries and visits ↗</Link>
      <Link href="/rent-chat">My rent negotiations ↗</Link>
    </dialog>
  </>;
}
