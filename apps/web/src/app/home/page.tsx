"use client";
import Link from "next/link";
import {useState} from "react";
import {ArrowRight,ArrowUpRight,Building2,MapPin,CalendarDays,MessagesSquare,Heart,Search,UserRound} from "lucide-react";
import {useAuth} from "@/components/auth/auth-provider";
import {dashboardPath} from "@/lib/dashboard";
import s from "./home.module.css";

function City(){
 return <svg viewBox="0 0 600 540" preserveAspectRatio="xMidYMid slice" className={s.city} aria-hidden="true">
   <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#a3c9bb"/><stop offset="1" stopColor="#ffdfa5"/></linearGradient>
    <linearGradient id="glass" x2="1" y2="1"><stop stopColor="#c8e1cd"/><stop offset="1" stopColor="#528577"/></linearGradient>
    <pattern id="grid" width="18" height="24" patternUnits="userSpaceOnUse"><path d="M0 0V24M0 0H18" stroke="#174c41" strokeWidth="3"/><path d="M4 0V24" stroke="#e5ecd6"/></pattern>
   </defs>
   <path fill="url(#sky)" d="M0 0H600V540H0Z"/>
   <circle cx="161" cy="174" r="97" fill="#fff1be"/>
   <path d="M0 308L74 252L129 270L219 231L392 334L600 243V540H0" fill="#85a596"/>
   <path d="M0 362L118 295L214 361L320 232L600 345V540H0" fill="#628d7b"/>
   {[[35,322,70],[140,283,95],[474,152,115],[269,72,162],[108,232,143]].map(([x,y,w],i)=>
     <g key={x} transform={"translate("+x+" "+y+")"}>
      <g transform="skewY(-14)">
        <rect width={w} height="530" fill="url(#glass)"/><rect width={w} height="530" fill="url(#grid)"/>
        {Array.from({length:14},(_,n)=><rect key={n} y={n*36} width={w} height={i===4?6:3} fill="#f4e7ba"/>)}
      </g>
      <g transform={"translate("+w+" "+(-w*.25)+") skewY(24)"}>
        <rect width={w*.57} height="530" fill="#154b43"/>
        {Array.from({length:9},(_,n)=><path key={n} d={"M"+(n*w*.063)+" 0v520"} stroke="#659689" strokeWidth="3"/>)}
      </g>
     </g>)}
   {Array.from({length:22},(_,i)=><circle key={i} cx={i*31} cy={484+(i*37)%54} r={52+i%4*6} fill={["#204f43","#346e58","#103e35"][i%3]}/>)}
   <path d="M62 106q10 -6 18 2q5 -12 15 -12M132 68q9 -4 16 3q4 -9 13 -11" stroke="#19483c" strokeWidth="3" fill="none"/>
 </svg>
}

export default function Home(){
 const {ready,user}=useAuth();
 const customer=ready&&user?.role==="Tenant";
 const [q,set]=useState("");
 const browse=(term="")=>(customer?"/customers":"/offices?login=1")+(term?(customer?"?":"&")+"q="+encodeURIComponent(term.trim()):"");
 return <main className={s.page}>
   <header className={s.nav}><strong><Building2/> RICOZZ</strong>
    <nav><Link className={s.extra} href="https://tenant-representation-web.vercel.app/landlord/start">List an office</Link>
    {customer?<Link href="/profile"><UserRound size={17}/> My profile</Link>:user?<Link href={dashboardPath(user.role)}>Dashboard</Link>:<><Link href="/offices?login=1">Sign in</Link><Link className={s.primary} href="/offices">Sign up</Link></>}</nav>
   </header>
   <section className={s.hero}>
    <City/>
    <div className={s.intro}>
     <small>COMMERCIAL RENTALS &nbsp; / &nbsp; PUNE</small>
     <h1>Find a place<br/>for <em>your team.</em></h1>
     <p>Compare offices, discuss rent with landlords and plan visits around your team’s schedule.</p>
     <form className={s.find} role="search" onSubmit={e=>{e.preventDefault();location.assign(browse(q))}}>
       <MapPin size={20}/><input aria-label="City, locality or office" maxLength={100} placeholder="Try Baner" value={q} onChange={e=>set(e.target.value)}/>
       <button className={s.primary}><Search size={18}/> Search</button>
     </form>
     {!customer&&<p className={s.hint}>Sign in to see office details and rents.</p>}
     <div className={s.chips}>{["Baner","Kharadi","Hinjewadi","Viman Nagar"].map(n=><Link key={n} href={browse(n)}>{n}</Link>)}</div>
    </div>
   </section>
   <div className={s.heading}><h2>{customer?"Pick up where you left off":"Start your office search"}</h2>
    <Link href={browse()}>Browse offices <ArrowRight size={18}/></Link>
   </div>
   <div className={s.tiles}>{[
     {label:customer?"Saved offices":"Build a shortlist",url:customer?"/customers?view=Saved":"/offices",icon:Heart,body:"Save spaces and compare area, furnishing and rent."},
     {label:customer?"Rent chats":"Discuss pricing",url:customer?"/rent-chat":"/offices?login=1",icon:MessagesSquare,body:"Make an offer and keep track of the landlord’s reply."},
     {label:customer?"My site visits":"Request a visit",url:customer?"/enquiries":"/pune?via=corporate",icon:CalendarDays,body:customer?"Check your enquiries and available time slots.":"Share a budget, location and preferred viewing time."}
   ].map(({label,url,icon:Icon,body})=><Link key={label} href={url}><Icon/><ArrowUpRight/><h3>{label}</h3><p>{body}</p></Link>)}</div>
   <div className={s.bottom}><span>Have office space to rent?</span><Link href="https://tenant-representation-web.vercel.app/landlord/start">List your office <ArrowRight size={17}/></Link></div>
 </main>
}
