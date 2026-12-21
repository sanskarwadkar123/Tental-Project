function stamp(ms:number){
  return new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d+Z/,"Z");
}
export function calendar(slot:{id:string;start:string},title:string){
  const start=Date.parse(slot.start);
  const safe=title.replace(/\\/g,"\\\\").replace(/[\r\n]+/g," ").replace(/[,;]/g,c=>"\\"+c);
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Ricozz//Visits//EN",
    "BEGIN:VEVENT","UID:"+slot.id+"@ricozz-offices.vercel.app","DTSTAMP:"+stamp(Date.now()),
    "DTSTART:"+stamp(start),"DTEND:"+stamp(start+3600000),
    "SUMMARY:Ricozz site visit - "+safe,"URL:"+location.origin+"/enquiries",
    ...[24,1].flatMap(hours=>["BEGIN:VALARM","TRIGGER:-PT"+hours+"H","ACTION:DISPLAY","DESCRIPTION:Ricozz site visit","END:VALARM"]),
    "END:VEVENT","END:VCALENDAR",""];
  const fold=(s:string)=>{
    let bytes=0,out="";
    for(const c of s){
      const n=new TextEncoder().encode(c).length;
      if(bytes+n>74){out+="\r\n ";bytes=1;}
      out+=c;bytes+=n;
    }
    return out;
  };
  const url=URL.createObjectURL(new Blob([lines.map(fold).join("\r\n")],{type:"text/calendar;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download="Ricozz-visit.ics";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
