import {useEffect,useState} from "react";
import {apiFetch} from "@/lib/api";
import {request} from "./data";

type Proof={state:string;inPerson?:boolean;_id?:string;__v?:number;reason?:string;expires?:string};
const labels={identity:"Landlord identity",ownership:"Property ownership"};
export function ProofPanel({id,admin}:{id:string;admin:boolean}){
  const base="/"+id+"/proof";
  const [open,show]=useState(false);
  const [rows,set]=useState<Record<string,Proof>>({});
  const [message,say]=useState("");
  const [busy,lock]=useState(false);
  const [preview,view]=useState<{kind:string;url:string}>();
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview]);
  async function run(action?:()=>Promise<unknown>){
    lock(true);say("");view(undefined);
    try{
      if(action)await action();
      set((await request(base)).data);
    }catch(e){say(e instanceof Error?e.message:"Review unavailable.");}
    finally{lock(false);}
  }
  return <details onToggle={e=>{
    show(e.currentTarget.open);
    if(e.currentTarget.open)void run();else view(undefined);
  }}>
    <summary style={{cursor:"pointer",paddingBlock:12,fontWeight:600}}>Identity &amp; ownership review</summary>
    {open && <>
      <p>Identity applies across your listings. Ownership covers this property only. For real offices, request an in-person check. Show originals directly to the reviewer. Never upload real IDs, deeds or payment details. Image uploads are for synthetic tests only.</p>
      {Object.entries(labels).map(([kind,title])=>{
        const row=rows[kind];
        if(!row)return null;
        const path=base+"/"+kind;
        const state=row.expires&&Date.parse(row.expires)<Date.now()?"Expired":row.state;
        return <div key={kind} style={{paddingBlock:12,borderTop:"1px solid #ccc"}}>
          <strong>{title} · {state}</strong>
          {row.inPerson&&state==="Pending"&&<p>In-person check requested. Arrange a review through your invitation contact within seven days.</p>}
          {!admin && ["Missing","Rejected","Expired"].includes(state) && <button disabled={busy} onClick={()=>void run(()=>request(path,"POST",{inPerson:true}))}>Request in-person {kind} check</button>}
          {row.reason&&<p>{row.reason}</p>}
          {!admin && ["Missing","Rejected","Expired"].includes(state) && <form onSubmit={e=>{
            e.preventDefault();const form=new FormData(e.currentTarget);
            void run(()=>request(path,"POST",form));
          }}>
            <label>{title} image<input type="file" accept="image/jpeg,image/png" required name="file"/></label>
            <button disabled={busy}>Submit {kind}</button>
          </form>}
          {admin&&state==="Pending"&&row.inPerson&&<form onSubmit={e=>{
            e.preventDefault();
            const reason=String(new FormData(e.currentTarget).get("note")||"").trim();
            const state=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
            if(state==="Approved"&&!/^RV-[A-Za-z0-9-]{4,30}$/.test(reason)){say("Enter a reference such as RV-1234.");return}
            if(state==="Approved"&&!window.confirm("Confirm you checked the original "+title+" evidence in person and matched it to this applicant and property."))return;
            void run(()=>request(path,"PATCH",{id:row._id,version:row.__v,state,reason:state==="Rejected"?reason:"",...(state==="Approved"?{reviewRef:reason}:{})}));
          }}>
            <label>Review reference (RV-1234) or rejection reason. No ID numbers.<input name="note" required maxLength={180}/></label>
            <button disabled={busy} value="Approved">Confirm in-person check</button>
            <button disabled={busy} value="Rejected">Reject request</button>
          </form>}
          {admin && state==="Pending" && !row.inPerson && <div>
            <button disabled={busy} onClick={async()=>{
              lock(true);say("");view(undefined);
              try{
                const r=await apiFetch(process.env.NEXT_PUBLIC_API_URL+"/listings"+path,{cache:"no-store"});
                if(!r.ok)throw Error();
                view({kind,url:URL.createObjectURL(await r.blob())});
              }catch{say("Could not load the proof. Refresh and try again.");}finally{lock(false);}
            }}>Inspect {kind}</button>
            {preview?.kind===kind&&<form onSubmit={e=>{
              e.preventDefault();
              const state=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
              const reason=String(new FormData(e.currentTarget).get("reason")||"");
              if(!state||!window.confirm(state+" · "+title+"? The image will be removed."))return;
              void run(()=>request(path,"PATCH",{state,reason,id:row._id,version:row.__v}));
            }}>
              <a href={preview.url} target="_blank" rel="noreferrer"><img style={{width:"100%",height:"auto"}} alt={title} src={preview.url}/></a>
              <label>Reason if rejected<input name="reason" maxLength={180}/></label>
              <button disabled={busy} value="Approved">Verify {kind}</button>
              <button disabled={busy} value="Rejected">Reject {kind}</button>
            </form>}
          </div>}
        </div>
      })}
      {busy&&<p>Checking…</p>}
      {message&&<p role="alert">{message}</p>}
    </>}
  </details>;
}
