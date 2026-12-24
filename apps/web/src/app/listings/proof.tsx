import {useEffect,useState} from "react";
import {apiFetch} from "@/lib/api";
import {request} from "./data";

type Proof={state:string;_id?:string;__v?:number;reason?:string;expires?:string};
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
      <p>Identity applies across your listings. Ownership covers this property only. Use a masked ID and a redacted deed or authority letter. Hide ID numbers, signatures and bank details. JPG or PNG up to 3 MB. Pilot testing only.</p>
      {Object.entries(labels).map(([kind,title])=>{
        const row=rows[kind];
        if(!row)return null;
        const path=base+"/"+kind;
        const state=row.expires&&Date.parse(row.expires)<Date.now()?"Expired":row.state;
        return <div key={kind} style={{paddingBlock:12,borderTop:"1px solid #ccc"}}>
          <strong>{title} · {state}</strong>
          {row.reason&&<p>{row.reason}</p>}
          {!admin && ["Missing","Rejected","Expired"].includes(state) && <form onSubmit={e=>{
            e.preventDefault();const form=new FormData(e.currentTarget);
            void run(()=>request(path,"POST",form));
          }}>
            <label>{title} image<input type="file" accept="image/jpeg,image/png" required name="file"/></label>
            <button disabled={busy}>Submit {kind}</button>
          </form>}
          {admin && state==="Pending" && <div>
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
