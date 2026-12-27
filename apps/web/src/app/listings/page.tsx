"use client";

import {apiFetch} from "@/lib/api";
import {ProofPanel} from "./proof";
import { Business } from "./business";
import { dashboardPath } from "@/lib/dashboard";
import { Building2, Plus, Search, RefreshCw, MapPin, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { request, type Listing } from "./data";
import { CustomerNav, Skyline, Gallery } from "./storefront";
import store from "./storefront.module.css";
import {km,distance,nearby,route,type Pin} from "./geo";
import {PinEditor} from "./location";
import Shop from "./shop";
import Photo from "./photo";

const initial = { metro:"",radius:"", locality:"", city:"", furnishing:"", minRent:"", maxRent:"", minArea:"", maxArea:"", sort:"Newest", photos:false };
const furnishings = ["Furnished", "Semi-furnished", "Unfurnished"];
import styles from "./listings.module.css";

export default function Listings() {
  const { ready, user, signOut } = useAuth();
  const [rows, setRows] = useState<Listing[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [origin,setOrigin]=useState<Pin|null>(null);
  const [gps,setGps]=useState("");
  const [editCity,setEditCity]=useState("");
  const [draft,setDraft]=useState<Pick<Listing,"title"|"area"|"rent"|"locality">>();
  const owner = user?.role === "Landlord";
  const [application,setApplication]=useState<{title:string;area:number;rent:number;city:string;locality:string}>();
  useEffect(()=>{
    if(!owner||!user?.marketplace||user.reviewState!=="Approved")return;
    let active=true;
    apiFetch(process.env.NEXT_PUBLIC_API_URL+"/pilot/office",{cache:"no-store"})
      .then(r=>r.ok?r.json():null).then(r=>{if(active)setApplication(r?.data)}).catch(()=>{});
    return ()=>{active=false};
  },[owner,user]);
  const [intakeError,setIntakeError]=useState("");
  const [editor, setEditor] = useState<Listing | "new" | null>(null);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(initial);
  useEffect(()=>{
    if(user?.role!=="Tenant")return;
    const args=new URLSearchParams(location.search);
    const view=args.get("view"),furnishing=args.get("furnishing")||"";
    const number=(key:string)=>/^\d{1,11}$/.test(args.get(key)||"")?args.get(key)!:"";
    if(view==="Saved"||view==="Enquired")setFilter(view);
    setSearch((args.get("q")||"").slice(0,170));
    setFilters({...initial,minArea:number("minArea"),maxRent:number("maxRent"),furnishing:furnishings.includes(furnishing)?furnishing:""});
  },[user?.id,user?.role]);
  const [browseVersion,setBrowseVersion]=useState(0);
  const [reload, setReload] = useState(0);
  const market = process.env.NEXT_PUBLIC_MARKETPLACE === "true";
  const client = user?.role === "Tenant";
  const admin = user?.role === "Admin" || user?.role === "Super Admin";

  useEffect(() => {
    if (!ready) return;
    if (!user) { window.location.replace("/login"); return; }
    if(owner&&user.marketplace&&user.reviewState!=="Approved"){window.location.replace("/account");return;}
    if (market && !client) { window.location.replace("/offices"); return; }
    if (!admin && !owner && !client) { window.location.replace("/"); return; }
    if (location.pathname !== dashboardPath(user.role)) {
      window.location.replace(dashboardPath(user.role));
      return;
    }
    let active = true;
    setBusy(true);
    setMessage("");
    request().then(result => { if (active) setRows(result.data); })
      .catch(error => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [ready, user, admin, owner, client, reload, market]);

  useEffect(() => {
    if (!client || !market) return;
    const refresh = () => { if (!document.hidden) setReload(n => n + 1); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [client,market]);

  async function save(path: string, method: string, note: string, body?: object, form?: HTMLFormElement) {
    setBusy(true);
    setMessage("");
    let saved = false;
    try {
      await request(path, method, body);
      saved = true;
      if (form) {
        setEditor(null);
        setSearch("");
        setFilters(initial);
        setFilter("Pending");
      }
      setRows((await request()).data);
      setMessage(note);
    } catch (error) {
      setMessage(saved ? "Saved. Refresh to see the latest listings." : error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }

  if (!user || !(admin || owner || client)) return <p>Checking access…</p>;
  const editing = editor === "new" ? null : editor;
  const tabs = client ? ["All", "Saved", "Enquired", "Uncontacted"]
    : ["All", "Pending", "Approved", "Rejected", "Paused", "Leased", "Withdrawn", ...(admin ? ["With enquiries"] : [])];
  function matches(row: Listing, tab: string) {
    if (tab === "Saved") return !!row.saved;
    if (tab === "Enquired") return !!row.enquired;
    if (tab === "Uncontacted") return !row.enquired;
    if (tab === "With enquiries") return !!row.enquiries?.length;
    return tab === "All" || row.status === tab;
  }
  const signature=(r:Listing)=>[r.city,r.locality||"",r.title,r.area].join("|").toLowerCase().replace(/\s+/g,"");
  const duplicates=new Map<string,number>();
  if(admin)for(const r of rows)if(["Approved","Pending"].includes(r.status)){
    const key=signature(r);
    duplicates.set(key,(duplicates.get(key)||0)+1);
  }
  const cities = Array.from(new Set(rows.map(row => row.city))).sort();
  const invalidRange = (filters.maxRent && +filters.minRent > +filters.maxRent) ||
    (filters.maxArea && +filters.minArea > +filters.maxArea);
  const terms=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = rows.filter(row => matches(row, filter) &&
    (!filters.metro || (row.pin && (nearby(row.pin)[0]?.distance??Infinity)<=+filters.metro)) &&
    (!filters.radius || (origin && row.pin && km(origin,row.pin)<=+filters.radius)) &&
    (!filters.locality || row.locality===filters.locality) &&
    (!filters.city || row.city === filters.city) &&
    (!filters.furnishing || row.furnishing === filters.furnishing) &&
    (!filters.photos || row.photos?.length) &&
    row.rent >= +filters.minRent && (!filters.maxRent || row.rent <= +filters.maxRent) &&
    row.area >= +filters.minArea && (!filters.maxArea || row.area <= +filters.maxArea) &&
    (!terms.length || (()=>{
      const text=[row.title,row.city,row.locality,row.description,row.owner?.name,row.owner?.email].join(" ").toLowerCase();
      return terms.every(term=>text.includes(term));
    })()));
  if (filters.sort === "Lowest rent") visible.sort((a,b) => a.rent-b.rent);
  if (filters.sort === "Highest rent") visible.sort((a,b) => b.rent-a.rent);
  if (filters.sort === "Largest area") visible.sort((a,b) => b.area-a.area);
  if (filters.sort === "Lowest rent per sq ft") visible.sort((a,b) => a.rent/a.area-b.rent/b.area);
  const count = (tab: string) => rows.filter(row => matches(row, tab)).length;
  const stats = client
    ? [["Available offices", rows.length], ["Enquiries sent", count("Enquired")], ["Saved offices", count("Saved")]]
    : admin ? [["Awaiting review", count("Pending")], ["Published", count("Approved")], ["Client enquiries", rows.reduce((n,r) => n + (r.enquiries?.length || 0),0)]]
    : [["Published", count("Approved")], ["Under review", count("Pending")], ["Rejected", count("Rejected")]];
  function openEditor(value: Listing | "new") {
    setDraft(undefined);setIntakeError("");
    setEditCity(value==="new"?"":value.city);
    setEditor(value);
    setMessage("");
    window.scrollTo({ top: 0 });
  }
  const card=(row:Listing,extra?:React.ReactNode)=><article key={row._id}>
      {extra}
      {market ? <Gallery row={row}/> : row.photos?.length ? <Link href={"/listings/"+row._id}><Photo id={row._id} photo={row.photos[0]._id} alt={row.title} small/></Link> : null}
      <div className={styles.heading}>
        <small><MapPin size={15}/>{[row.locality,row.city].filter(Boolean).join(", ")}</small>
        <span data-state={row.status}>{client ? "Available" : row.status}</span>
      </div>
      <h2>{row.title}</h2>
      <p>{row.area.toLocaleString("en-IN")} sq ft · ₹{row.rent.toLocaleString("en-IN")} / month</p>
      {row.pin&&<div className={styles.commute}>
        <a href={route(row.pin)} target="_blank" rel="noreferrer">Directions ↗</a>
        {origin&&<span> · {distance(km(origin,row.pin))} away</span>}
        {nearby(row.pin).slice(0,1).map(s=><div key={s.name}>{s.name} metro · {distance(s.distance)} straight line</div>)}
      </div>}
      <Link className={styles.detailLink} href={"/listings/"+row._id}>{owner && row.status !== "Withdrawn" ? "Details & manage photos" : "View details"} · {row.photos?.length || 0} {row.photos?.length === 1 ? "photo" : "photos"} <ArrowUpRight size={14}/></Link>
      {(admin||owner)&&row.status!=="Withdrawn"&&<ProofPanel key={row._id+row.__v} id={row._id} admin={admin}/>}
      {owner && ["Paused","Leased"].includes(row.status)&&<p>Edit and resubmit for review to list this office again.</p>}
      {owner && row.status==="Approved" && <footer>
        {["Paused","Leased"].map(status=><button key={status} disabled={busy||!!editor} className={styles.secondary} onClick={()=>{
          if(window.confirm("Mark "+row.title+" as "+status+"? This hides it from search and cancels scheduled visits."))
            void save("/"+row._id+"/withdraw","POST","Inventory updated.",{version:row.__v,status});
        }}>{status==="Paused"?"Pause listing":"Mark leased"}</button>)}
      </footer>}
      {owner && row.status !== "Withdrawn" && <footer>
        <button disabled={busy || !!editor} onClick={() => openEditor(row)}>Edit property</button>
        <button className={styles.secondary} disabled={busy || !!editor} onClick={() => {
          if (window.confirm("Withdraw "+row.title+"? Clients will no longer see it. This cannot be undone. Existing enquiries will be retained. Scheduled listing visits will be cancelled.")) {
            void save("/"+row._id+"/withdraw","POST","Property withdrawn.",{version:row.__v});
          }
        }}>Withdraw</button>
      </footer>}
      {row.reviews && <p>★ {row.reviews.average.toFixed(1)} / 5 · {row.reviews.count} verified visit ratings</p>}
      {admin && row.status==="Pending" && (duplicates.get(signature(row))||0)>1 &&
        <p role="alert"><strong>Possible duplicate</strong> · Check the unit and landlord before approving. Another office matches this title, location and area.</p>}
      {admin && row.owner && <p>Landlord · {row.owner.name}<br/>{row.owner.email}</p>}
      {admin && row.status === "Pending" && <footer>
        <button disabled={busy} onClick={() => save("/"+row._id,"PATCH","Listing approved.",{status:"Approved",version:row.__v})}>Approve</button>
        <button className={styles.secondary} disabled={busy} onClick={() => save("/"+row._id,"PATCH","Listing rejected.",{status:"Rejected",version:row.__v})}>Reject</button>
      </footer>}
      {admin && !!row.enquiries?.length && <details open={filter === "With enquiries"}>
        <summary>Client enquiries ({row.enquiries.length})</summary>
        {row.enquiries.map(contact => <p key={contact.email}>{contact.name}<br/><a href={"mailto:"+contact.email}>{contact.email}</a></p>)}
      </details>}
      {client && <footer style={{marginBottom:12}}>
        <Link className={styles.detailLink} href={"/listings/"+row._id+"#book-visit"}>Book site visit</Link>
        <Link href={"/rent-chat?office="+row._id} className={styles.chatLink}>Negotiate rent</Link>
        <button className={styles.secondary} disabled={busy} aria-pressed={!!row.saved} onClick={()=>save("/"+row._id+"/saved","PUT",row.saved?"Removed from saved offices.":"Office saved.",{saved:!row.saved})}>{row.saved?"Unsave":"Save office"}</button>
      </footer>}
      {market && !row.enquired && <small>Enquiries share your name and email with Ricozz.</small>}
      {client && <button disabled={busy || row.enquired} onClick={() => save("/"+row._id+"/enquiries","POST","Enquiry sent to Ricozz.")}>
        {row.enquired ? "Enquiry sent" : "Send enquiry"}
      </button>}
    </article>;
  return <main className={styles.page} data-market={market}>
    {market ? <>
      <CustomerNav rows={rows} logout={signOut} browse={tab=>{
        setFilters(initial);setSearch("");setFilter(tab);setBrowseVersion(n=>n+1);window.scrollTo(0,0);
      }}/>
      <div className={store.hero}>
        <Skyline/><small>RICOZZ · OFFICE RENTALS</small>
        <h1>Find your <em>next office</em></h1>
      </div>
      <div className={store.finder} role="search">
        <select aria-label="Browse city" value={filters.city} onChange={e=>setFilters({...filters,city:e.target.value,locality:""})}>
          <option value="">All cities</option>{cities.map(x=><option key={x}>{x}</option>)}
        </select>
        <select aria-label="Browse locality" value={filters.locality} onChange={e=>setFilters({...filters,locality:e.target.value})}>
          <option value="">All localities</option>
          {Array.from(new Set(rows.filter(x=>!filters.city||filters.city===x.city).map(x=>x.locality).filter(Boolean))).map(x=><option key={x}>{x}</option>)}
        </select>
        <input type="search" aria-label="Search properties" placeholder="Search by office or neighbourhood" value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")document.getElementById("results")?.scrollIntoView();}}/>
        <button onClick={()=>document.getElementById("results")?.scrollIntoView()}><Search size={18}/>Search</button>
      </div>
    </> : <><header>
      <strong><Building2 size={21}/> RICOZZ</strong>
      {(owner || client) && <Link href="/rent-chat">Rent chats</Link>}
      <Link href="/enquiries">{owner ? "Availability & visits" : client ? "My enquiries & visits" : "Manage enquiries"}</Link>
      {admin && <><Link href="/sales">Sales CRM</Link><Link href="/pilot">Pilot operations</Link><Link href="/">Operations</Link><Link href="/users">Users & access</Link><Link href="/crm">CRM</Link></>}
      {client&&!market&&<Link href="/profile">My profile</Link>}
      {client && !market && <Link href="/matching">My matches <ArrowUpRight size={15}/></Link>}
      <Link href="/account">Account security</Link>
      <button className={styles.secondary} onClick={signOut}>Sign out</button>
    </header>
    <div className={styles.heading}>
      <div>
        <small>{owner ? "Landlord" : client ? "Corporate customer" : "Admin"} · {user.name}</small>
        <h1>{owner ? "My properties" : client ? "Find your next office" : "Listing reviews"}</h1>
      </div>
      {owner && !editor && <button disabled={busy} onClick={() => openEditor("new")}><Plus size={18}/>Add property</button>}
    </div>
    </>}
    {!market && <dl>{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{busy ? "…" : value}</dd></div>)}</dl>}
    {admin && <Business revision={reload} />}
    {(admin||owner)&&<aside style={{padding:"16px 0",lineHeight:1.7}}>
      <strong>Filtered inventory</strong> · {visible.length} offices · {visible.reduce((n,r)=>n+r.area,0).toLocaleString("en-IN")} sq ft
      <p>Listed monthly rent ₹{visible.reduce((n,r)=>n+r.rent,0).toLocaleString("en-IN")} · {visible.filter(r=>r.status==="Leased").length} leased · {visible.filter(r=>r.status==="Paused").length} paused</p>
      <button className={styles.secondary} disabled={!visible.length||busy} onClick={()=>{
        const cell=(v:string|number)=>{
          const value=String(v).replace(/[\r\n\t]+/g," ");
          return '"'+(/^[\s]*[=+@-]/.test(value)?"'":"")+value.replaceAll('"','""')+'"';
        };
        const lines=visible.map(r=>[r._id,r.title,r.city,r.locality||"",r.status,r.area,r.rent].map(cell).join(","));
        const file=new Blob(["Office ID,Title,City,Locality,Status,Area sq ft,Monthly INR\r\n"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
        const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download="ricozz-inventory.csv";a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      }}>Export filtered inventory</button>
    </aside>}
    {(client||owner)&&<p style={{marginBlock:16}}><Link style={{textDecoration:"underline"}} href="/portal">{client?"My proposals & broker referrals":"Broker dashboard"} →</Link></p>}
    {client && <p style={{marginBlock:18}}><Link href="/pilot" style={{textDecoration:"underline"}}>Share feedback about your experience →</Link></p>}
    {owner&&!editor&&application&&!busy&&!rows.some(r=>signature(r)===signature({...r,...application}))&&
      <aside><h2>Continue your pilot application</h2><p>{application.title} · {application.city} · {application.area} sq ft</p>
        <button onClick={()=>{openEditor("new");setEditCity(application.city);setDraft(application)}}>Review office draft</button>
        <p>Confirm the details and pin. Submit for review, then add authorised photos and complete identity and ownership review.</p></aside>}
    {owner&&!editor&&<details className={styles.filters}>
      <summary>Start from a property sheet</summary>
      <p><a href="/ricozz-intake.tsv" download>Download spreadsheet template</a>. Copy one authorised row without the header. Paste five cells in order, separated by tabs. Use whole numbers without commas. Keep IDs and contact details out of the listing.</p>
      <form onSubmit={event=>{
        event.preventDefault();
        const cells=String(new FormData(event.currentTarget).get("entry")||"").replace(/[\r\n]+$/,"").split("\t").map(v=>v.trim());
        const [title,city,locality,area,rent]=cells;
        if(cells.length!==5||cells.some(v=>/[\r\n]/.test(v)||/^[=+@-]/.test(v))||title.length<2||title.length>100||city.length<2||city.length>80||locality.length>100||
           !/^[1-9]\d*$/.test(area)||+area>1e8||!/^[1-9]\d*$/.test(rent)||+rent>1e10){
          setIntakeError("Use one row with a name, city, locality, area and monthly rent. Check the numbers and tab spacing.");return;
        }
        if(rows.some(r=>r.status!=="Withdrawn"&&r.title.trim().toLowerCase()===title.toLowerCase()&&r.city.trim().toLowerCase()===city.toLowerCase()&&r.area===+area&&(r.locality||"").trim().toLowerCase()===locality.toLowerCase())){
          setIntakeError("This office matches an existing listing. Check your inventory before adding it again.");return;
        }
        openEditor("new");setEditCity(city);setDraft({title,locality,area:+area,rent:+rent});
      }}>
        <label className={styles.wide}>Property sheet row<textarea required name="entry" maxLength={500} placeholder="Office name · City · Locality · Area (sq ft) · Rent (INR)"/></label>
        <button disabled={busy}>Preview property</button>
        {intakeError&&<p role="alert">{intakeError}</p>}
      </form>
    </details>}
    {editor && owner && <form key={editing?._id || "new"} onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      void save(editing ? "/"+editing._id : "", editing ? "PUT" : "POST", "Submitted for review.", {
        pin: values.get("lat")&&values.get("lng")?{lat:Number(values.get("lat")),lng:Number(values.get("lng"))}:null,
        title: values.get("title"), city: values.get("city"),
        locality: values.get("locality"), furnishing: values.get("furnishing"), description: values.get("description"),
        area: Number(values.get("area")), rent: Number(values.get("rent")),
        ...(editing ? { version: editing.__v } : {}),
      }, form);
    }}>
      <h2>{editing ? "Edit property" : "New property"}</h2>
      {draft&&<p>Preview only. Check the landlord’s permission, unit, current rent and map pin before submitting. Add authorised photos and review evidence separately.</p>}
      {editing && <p>Saving hides this office from clients until Ricozz approves the changes. Existing enquiries stay on file.</p>}
      <label>Property name<input autoFocus name="title" defaultValue={editing?.title??draft?.title} required minLength={2} maxLength={100}/></label>
      <label>City<input name="city" value={editCity} onChange={e=>setEditCity(e.target.value)} required minLength={2} maxLength={80}/></label>
      <label>Area (sq ft)<input name="area" defaultValue={editing?.area??draft?.area} type="number" min={1} max={100000000} required/></label>
      <label>Monthly rent (₹)<input name="rent" defaultValue={editing?.rent??draft?.rent} type="number" min={1} max={10000000000} required/></label>
      <label>Locality<input name="locality" defaultValue={editing?.locality??draft?.locality} maxLength={100}/></label>
      <label>Furnishing<select name="furnishing" defaultValue={editing?.furnishing || ""}><option value="">Unspecified</option>{furnishings.map(item => <option key={item}>{item}</option>)}</select></label>
      <label className={styles.wide}>Description<textarea name="description" maxLength={1500} defaultValue={editing?.description} placeholder="Layout, amenities and transport links. Omit private contact details."/></label>
      <PinEditor city={editCity} initial={editing?.pin}/>
      <p>After saving, open the property details to add photos.</p>
      <footer><button disabled={busy}>{editing ? "Save and resubmit" : "Submit for review"}</button>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => setEditor(null)}>Cancel</button></footer>
    </form>}
    {!market && <div className={styles.tools}>
      <label><Search size={18}/><input type="search" aria-label="Search properties" placeholder={admin ? "Property, city or landlord" : "Search office, locality or city"} value={search} onChange={e => setSearch(e.target.value)}/></label>
      <button className={styles.secondary} disabled={busy || !!editor} onClick={() => setReload(n => n+1)}><RefreshCw size={15}/>Refresh</button>
    </div>
    }
    <details className={styles.filters}>
      <summary>Advanced filters · {visible.length} {visible.length === 1 ? "result" : "results"}</summary>
      <div>
        <label>City<select value={filters.city} onChange={e=>setFilters({...filters,city:e.target.value,locality:""})}><option value="">Any city</option>{cities.map(city=><option key={city}>{city}</option>)}</select></label>
        <label>Furnishing<select value={filters.furnishing} onChange={e=>setFilters({...filters,furnishing:e.target.value})}><option value="">Any furnishing</option>{furnishings.map(item=><option key={item}>{item}</option>)}</select></label>
        {(["minRent","maxRent","minArea","maxArea"] as const).map((key,i) => <label key={key}>
          {["Min rent (₹)","Max rent (₹)","Min area (sq ft)","Max area (sq ft)"][i]}
          <input type="number" min="0" value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}/>
        </label>)}
        {client&&<>
          <label>Distance to metro<select aria-label="Distance to metro" value={filters.metro} onChange={e=>setFilters({...filters,metro:e.target.value})}>
            <option value="">Any distance</option>{[0.5,1,2,3,5,10].map(v=><option key={v} value={v}>Within {v} km</option>)}
          </select></label>
          <label>Distance from me<select aria-label="Distance from me" disabled={!origin} value={filters.radius} onChange={e=>setFilters({...filters,radius:e.target.value})}>
            <option value="">Any distance</option>{[1,2,5,10,20,50].map(v=><option key={v} value={v}>Within {v} km</option>)}
          </select></label>
          <button type="button" onClick={()=>{
            if(origin){setOrigin(null);setFilters({...filters,radius:""});setGps("");return;}
            if(!navigator.geolocation){setGps("Location is unavailable.");return;}
            setGps("Getting location…");
            navigator.geolocation.getCurrentPosition(({coords})=>{
              setOrigin({lat:coords.latitude,lng:coords.longitude});setGps("Location active on this page.");
            },()=>setGps("Location permission unavailable. Metro filters still work."),{timeout:12000});
          }}>{origin?"Clear my location":"Use my location"}</button>
          <p className={styles.wide}>{gps} Straight-line distances only. Distance filters exclude offices without pins. Metro data © <a href="https://bharatlas.com/view/urban_rail_stations">OpenStreetMap via Bharatlas</a> (ODbL).</p>
        </>}
        <label>Sort by<select value={filters.sort} onChange={e=>setFilters({...filters,sort:e.target.value})}>{["Newest","Lowest rent","Highest rent","Largest area","Lowest rent per sq ft"].map(item=><option key={item}>{item}</option>)}</select></label>
        <label><input type="checkbox" checked={filters.photos} onChange={e=>setFilters({...filters,photos:e.target.checked})}/> With photos only</label>
        <button className={styles.secondary} onClick={()=>{setFilters(initial);setSearch("");setFilter("All");}}>Reset filters</button>
      </div>
      {invalidRange && <p role="alert">The minimum cannot exceed the maximum.</p>}
    </details>
    <nav id="results" aria-label="Filter properties">{tabs.map(tab => <button key={tab} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{tab} · {count(tab)}</button>)}{market&&<button aria-label="Refresh offices" onClick={()=>setReload(n=>n+1)}><RefreshCw size={16}/></button>}</nav>
    {client && !market && <p>Sending an enquiry shares your name and email with Ricozz.</p>}
    <p role="status">{busy ? "Updating listings…" : message}</p>
    {!busy && rows.length>0 && !visible.length && <button className={styles.secondary} onClick={()=>{
      setSearch("");setFilters(initial);setFilter("All");setBrowseVersion(n=>n+1);
    }}>Clear search and filters</button>}
    {!busy && !visible.length && <p>{!rows.length && owner ? "Add your first property to submit it for review." : "No properties match this view."}</p>}
    {market && client ? <Shop browseVersion={browseVersion} key={user.id} account={user.id} rows={rows} visible={visible} card={card}/> :
      <section>{visible.map(x=>card(x))}</section>}
  </main>;
}
