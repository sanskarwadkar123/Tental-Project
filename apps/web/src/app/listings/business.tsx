import {useEffect,useState} from "react";
import {request} from "./data";

type Metrics = {saves:number;leads:number;contacted:number;visits:number;rating:number|null;chats:number;agreements:number};
const rate=(n:number,total:number)=>total ? Math.round(n/total*100)+"%" : "—";

export function Business({revision}:{revision:number}){
  const [data,setData]=useState<Metrics|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    request("/analytics").then(result=>{
      if(typeof result.data?.leads!=="number")throw Error();
      if(active){setData(result.data);setFailed(false);}
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false};
  },[revision]);
  return <section aria-label="Business analytics">
    <h2>Business analytics</h2>
    {failed ? <p role="alert">Metrics unavailable. Use Refresh to retry.</p> : !data ? <p>Loading metrics…</p> : <>
      <dl style={{rowGap:20}}>
        {[
          ["Saved offices",data.saves],["Enquiries contacted",rate(data.contacted,data.leads)],
          ["Agreed prices",data.agreements],["Chat agreement rate",rate(data.agreements,data.chats)],
          ["Visits · 30 days",data.visits],["Rating · 30 days",data.rating===null?"—":data.rating.toFixed(1)+"/5"]
        ].map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
      </dl>
      <p>{data.contacted} of {data.leads} enquiries contacted · {data.agreements} of {data.chats} chats reached a price agreement. Visits and ratings cover completed appointments in the last 30 days.</p>
    </>}
  </section>;
}
