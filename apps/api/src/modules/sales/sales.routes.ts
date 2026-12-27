import {deliverTransactionalEmail,isTransactionalEmailConfigured} from "../users/password-reset.mailer";
import {Router,type RequestHandler} from "express";
import mongoose from "mongoose";
import {z} from "zod";
import {Review,Commercial,Lead,stages,kinds,Broker,Referral,indiaDay} from "./sales.model";
import {requireRoles} from "../users/auth.middleware";
import User from "../users/user.model";
import {Listing} from "../listings/listing.model";
import {Pipeline} from "../listings/visits.routes";
import Requirement from "../requirements/requirement.model";
import Engagement from "../engagements/engagement.model";

const router=Router();
const admin=requireRoles("Super Admin","Admin");
router.use(requireRoles("Super Admin","Admin","Consultant"));
const id=z.string().regex(/^[a-f0-9]{24}$/);
const line=(max:number)=>z.string().trim().max(max).regex(/^[^\r\n]*$/);
const source=line(500).refine(x=>{try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}},"Use an HTTPS source link");
const entry=z.object({
  company:line(150).min(2),kind:z.enum(kinds),city:line(80).min(2),
  locality:line(120).default(""),site:line(150).default(""),contact:line(240).default(""),
  source:z.union([source,z.literal("")]).default(""),evidence:line(500).default("")
}).strict();
const need=z.object({city:line(80).min(2),locality:line(120),minArea:z.number().int().positive(),
  maxArea:z.number().int().positive(),maxRent:z.number().int().positive()}).strict().refine(v=>v.minArea<=v.maxArea);
const change=z.object({version:z.number().int().nonnegative(),stage:z.enum(stages),assigned:z.union([id,z.literal("")]).optional(),
  due:z.union([z.string().date(),z.literal("")]),notes:z.string().trim().max(1000),need:need.nullable().optional()}).strict();
const normal=(s:string)=>s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const safe=(fn:RequestHandler):RequestHandler=>(req,res,next)=>{
  Promise.resolve(fn(req,res,next)).catch(e=>{
    if(e?.name==="VersionError"||e?.code===11000){res.status(409).json({message:"Data changed. Refresh and retry."});return}
    next(e);
  });
};
router.get("/",safe(async(req,res)=>{
  const me=req.user!,staff=me.role==="Consultant";
  const leads=await Lead.find(staff?{assigned:me.id}:{}).sort({updatedAt:-1}).lean();
  const team=staff?[]:await User.find({role:"Consultant",status:"Active"}).select("name").lean();
  const engagement=staff?{$in:await Engagement.distinct("_id",{assignedConsultant:me.id})}:undefined;
  const requirements=await Requirement.find({status:"Active",propertyType:"Office",...(staff?{engagement}:{})})
    .select("title preferredLocation minimumArea maximumArea minimumBudget maximumBudget").lean();
  const inventory=await Listing.find({status:"Approved"}).select("title locality city area rent furnishing description photos._id").lean();
  const revenue=staff?undefined:await Pipeline.find({closed:{$exists:true}}).select("closed rent commission collectionDue billTo payments.amount payments.at").lean();
  const brokers=staff?undefined:await Broker.find().sort({name:1}).lean();
  const referrals=staff?undefined:await Referral.find().sort({createdAt:-1}).lean();
  const reviews=staff?undefined:await Review.find().sort({name:1}).lean();
  const documents=staff?undefined:await Commercial.find().sort({updatedAt:-1}).lean();
  res.json({channels:staff?undefined:channels(me.workspaceId),reviews,documents,leads,team,requirements,inventory,revenue,brokers,referrals});
}));

router.post("/import",admin,safe(async(req,res)=>{
  const parsed=z.object({rows:z.array(entry).min(1).max(500),preview:z.boolean()}).strict().safeParse(req.body);
  if(!parsed.success){
    const issue=parsed.error.issues[0],row=issue.path[1];
    res.status(400).json({message:(typeof row==="number"?"Row "+(Number(row)+2)+" · "+String(issue.path[2]??"columns")+" — ":"")+issue.message});return;
  }
  const unique=new Map<string,z.infer<typeof entry>>();
  for(const row of parsed.data.rows){
    const key=JSON.stringify([row.kind,row.company,row.city,row.site].map(normal));
    if(!unique.has(key))unique.set(key,row);
  }
  let inserted=0;
  await mongoose.connection.transaction(async session=>{
    const existing=new Set(await Lead.find({key:{$in:Array.from(unique.keys())}}).session(session).distinct("key"));
    const fresh=Array.from(unique,([key,row])=>({...row,key})).filter(r=>!existing.has(r.key));
    if(!parsed.data.preview&&fresh.length)await Lead.insertMany(fresh,{session});
    inserted=fresh.length;
  });
  res.json({count:inserted,skipped:parsed.data.rows.length-inserted,preview:parsed.data.preview});
}));

router.patch("/:id",safe(async(req,res)=>{
  const parsed=change.safeParse(req.body);
  if(!parsed.success||!id.safeParse(req.params.id).success){res.status(400).json({message:"Check stage, date, area range and rent."});return}
  const v=parsed.data,me=req.user!,staff=me.role==="Consultant";
  if(staff&&v.assigned!==undefined){res.status(403).json({message:"Only an admin can assign leads."});return}
  const lead=await Lead.findOne({_id:req.params.id,...(staff?{assigned:me.id}:{})});
  if(!lead||lead.__v!==v.version){res.status(409).json({message:"Lead changed or unavailable. Reload before editing."});return}
  if(v.assigned&&!await User.exists({_id:v.assigned,status:"Active",role:"Consultant"})){res.status(400).json({message:"Invalid consultant or requirement."});return}
  if(v.need&&lead.kind!=="Corporate"){res.status(400).json({message:"Invalid consultant or requirement."});return}
  if(v.assigned!==undefined)lead.set("assigned",v.assigned||undefined);
  if(v.need!==undefined)lead.set("need",v.need||undefined);
  lead.stage=v.stage;lead.due=lead.blocked||["Won","Lost"].includes(v.stage)?"":v.due;lead.notes=v.notes;
  lead.history.push({at:new Date(),by:me.id,stage:v.stage,note:v.notes});
  await lead.save();
  res.json({success:true});
}));
router.post("/brokers",admin,safe(async(req,res)=>{
  const input=z.object({name:line(120).min(2),contact:line(160).min(5)}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Enter the broker name and business contact."});return;}
  const broker=await Broker.create({...input.data,key:normal(input.data.contact)});
  res.json({id:broker.id});
}));
router.post("/referrals",admin,safe(async(req,res)=>{
  const input=z.object({broker:id,lead:id,fee:z.number().int().min(0).max(1e9)}).strict().safeParse(req.body);
  if(!input.success||!await Broker.exists({_id:input.data.broker})||!await Lead.exists({_id:input.data.lead})){
    res.status(400).json({message:"Select a workspace broker, lead and agreed fee."});return;
  }
  const referral=await Referral.create({...input.data,by:req.user!.id});
  res.json({id:referral.id});
}));
router.post("/settle",admin,safe(async(req,res)=>{
  const input=z.object({id,reference:z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,64}$/)}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Use a unique payment reference of 3–64 letters, digits, hyphens or underscores."});return}
  const row=await Referral.findById(input.data.id);
  if(!row||!await Lead.exists({_id:row.lead,stage:"Won"})){
    res.status(409).json({message:"Only a won lead can be settled."});return;
  }
  const result=await Referral.updateOne({_id:row._id,paidAt:null},{$set:{reference:input.data.reference,paidAt:new Date(),by:req.user!.id}});
  if(!result.modifiedCount){res.status(409).json({message:"Already settled."});return}
  res.json({success:true});
}));
router.post("/:id/outreach",safe(async(req,res)=>{
  const parsed=z.object({version:z.number().int().nonnegative(),action:z.enum(["Draft","Sent","Replied","Stop"]),
    channel:z.enum(["WhatsApp","Email"]),target:line(254),body:z.string().trim().max(1500),
    days:z.number().int().min(1).max(60),permission:z.boolean()}).strict().safeParse(req.body);
  if(!id.safeParse(req.params.id).success||!parsed.success){res.status(400).json({message:"Check the outreach details."});return}
  const v=parsed.data,me=req.user!;
  const lead=await Lead.findOne({_id:req.params.id,...(me.role==="Consultant"?{assigned:me.id}:{})});
  if(!lead||lead.__v!==v.version||lead.blocked){res.status(409).json({message:"Lead unavailable, changed or opted out."});return}
  if(v.action!=="Stop"&&(!v.body||!(v.channel==="Email"?z.string().email().safeParse(v.target).success:/^[1-9]\d{7,14}$/.test(v.target)))){
    res.status(400).json({message:"Provide a valid recipient and message."});return
  }
  if(v.action==="Sent"){
    if(!v.permission||["Lost","Won"].includes(lead.stage)){res.status(409).json({message:"Confirm consent and use an open lead."});return}
    if(lead.stage==="Research")lead.stage="Contacted";
    lead.due=indiaDay(Date.now()+v.days*86400000);
  }
  if(v.action==="Replied"||v.action==="Stop")lead.due="";
  if(v.action==="Stop")lead.blocked=true;
  lead.outreach.push({...v,at:new Date(),by:me.id});
  await lead.save();
  res.json({success:true});
}));
router.post("/intake",admin,safe(async(req,res)=>{
  const input=z.array(z.object({category:z.enum(["Partner","Office","Corporate"]),name:line(180).min(2),source,reference:line(500)}).strict()).min(1).max(150).safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Invalid intake rows."});return}
  let count=0;
  await mongoose.connection.transaction(async session=>{
    const rows=new Map(input.data.map(r=>[r.category+"-"+normal(r.name),r]));
    const keys=await Review.find({key:{$in:[...rows.keys()]}}).session(session).distinct("key");
    keys.forEach(k=>rows.delete(k));
    count=rows.size;
    if(count)await Review.insertMany([...rows].map(([key,r])=>({...r,key,state:"Pending"})),{session});
  });
  res.json({count});
}));
router.post("/review",admin,safe(async(req,res)=>{
  const input=z.object({id,version:z.number().int(),state:z.enum(["Confirmed","Rejected","Pending"]),note:line(500).min(12)}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Include a dated evidence reference or reason."});return}
  const v=input.data,row=await Review.findById(v.id);
  if(!row||row.__v!==v.version){res.status(409).json({message:"Reload review."});return}
  row.state=v.state;row.log.push({state:v.state,note:v.note,at:new Date(),by:req.user!.id});
  await row.save();res.json({success:true});
}));
const terms=z.object({landlord:line(180).min(2),rent:z.number().int().positive().max(1e10),deposit:z.number().int().min(0).max(1e11),
  start:z.string().date(),end:z.string().date(),details:z.string().trim().min(5).max(4000)}).strict().refine(v=>v.end>v.start);
router.post("/documents",admin,safe(async(req,res)=>{
  const input=z.object({lead:id,office:id,type:z.enum(["Proposal","LOI","Lease"]),terms}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Check commercial terms and date range."});return}
  const v=input.data;
  const tenant=await Lead.findOne({_id:v.lead,kind:"Corporate"}),place=await Listing.findOne({_id:v.office,status:"Approved"});
  if(!tenant||!place){res.status(400).json({message:"Select a corporate lead and approved office."});return}
  const row=await Commercial.create({...v,tenant:tenant.company,site:[place.title,place.locality,place.city].filter(Boolean).join(", "),
    area:place.area,state:"Draft",log:[{state:"Draft",terms:v.terms,by:req.user!.id,at:new Date()}]});
  res.json({id:row.id});
}));
const transitions:Record<string,string[]>={Draft:["Draft","Review","Cancelled"],Review:["Draft","Approved","Cancelled"],Approved:["Shared","Draft","Cancelled"],Shared:["Accepted","Declined","Draft","Cancelled"],Accepted:["Signed","Cancelled"]};
router.post("/documents/change",admin,safe(async(req,res)=>{
  const input=z.object({id,version:z.number().int(),state:line(20),proof:z.union([source,z.literal("")]),terms:terms.optional()}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Check dates, terms and HTTPS evidence link."});return}
  const v=input.data,row=await Commercial.findById(v.id);
  if(!row||row.__v!==v.version||!transitions[row.state!]?.includes(v.state)||!!v.terms!==(v.state==="Draft")||
    (v.state==="Signed"&&row.type==="Proposal")||(["Signed","Accepted","Shared"].includes(v.state)&&!v.proof)){
    res.status(409).json({message:"Check revision, stage and evidence link."});return}
  row.state=v.state;
  if(row.recipient&&["Accepted","Signed","Declined"].includes(v.state)){res.status(409).json({message:"The customer must respond in the portal."});return}
  if(v.terms){row.terms=v.terms;row.recipient=undefined;}
  row.log.push({state:v.state,proof:v.proof,terms:v.terms,at:new Date(),by:req.user!.id});
  await row.save();res.json({success:true});
}));
const cfg=process.env;
function channels(workspace:string){
  const enabled=workspace===cfg.RICOZZ_OUTREACH_WORKSPACE;
  return {Email:enabled&&isTransactionalEmailConfigured()&&!!cfg.RICOZZ_VERIFIED_FROM&&cfg.RICOZZ_VERIFIED_FROM===cfg.SMTP_FROM&&!/resend\.dev/i.test(cfg.SMTP_FROM||""),
    WhatsApp:enabled&&!!cfg.WA_TOKEN&&/^\d+$/.test(cfg.WA_PHONE_ID||"")&&/^v\d+\.0$/.test(cfg.WA_VERSION||"")&&!!cfg.WA_TEMPLATE&&!!cfg.WA_LANGUAGE};
}
router.post("/deliver",admin,safe(async(req,res)=>{
  const input=z.object({id,version:z.number().int(),permission:z.literal(true)}).strict().safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Consent required."});return}
  const v=input.data,lead=await Lead.findOne({_id:v.id,__v:v.version,blocked:{$ne:true},stage:{$nin:["Won","Lost"]}});
  const draft=lead?.outreach.at(-1);
  if(!lead||draft?.action!=="Draft"||!draft.body||!draft.target){res.status(409).json({message:"Save a new draft on an open lead first."});return}
  const email=draft.channel==="Email";
  if(!channels(req.user!.workspaceId)[email?"Email":"WhatsApp"]){res.status(503).json({message:"Provider setup pending."});return}
  const event=lead.outreach.create({action:"Submitting",body:draft.body,target:draft.target,channel:draft.channel,days:draft.days,at:new Date(),permission:true,by:req.user!.id});
  lead.outreach.push(event);
  await lead.save();
  try{
    if(email){
      await deliverTransactionalEmail(draft.target,"Ricozz | Office leasing",draft.body,"<p>"+draft.body.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("\n","<br>")+"</p>");
    }else{
      const r=await fetch("https://graph.facebook.com/"+cfg.WA_VERSION+"/"+cfg.WA_PHONE_ID+"/messages",{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
        headers:{Authorization:"Bearer "+cfg.WA_TOKEN,"Content-Type":"application/json"},
        body:JSON.stringify({messaging_product:"whatsapp",to:draft.target,type:"template",template:{name:cfg.WA_TEMPLATE,language:{code:cfg.WA_LANGUAGE},
          components:[{type:"body",parameters:[{type:"text",text:draft.body}]}]}})});
      if(!r.ok||!(await r.json()).messages?.[0]?.id)throw Error("Provider failed");
    }
  }catch{
    await Lead.updateOne({_id:lead._id,"outreach._id":event._id},{$set:{"outreach.$.action":"Check delivery"},$inc:{__v:1}});
    res.status(502).json({message:"Delivery unconfirmed. Check provider history before retrying."});return;
  }
  await Lead.updateOne({_id:lead._id,"outreach._id":event._id},{$set:{"outreach.$.action":"Submitted"},$inc:{__v:1}});
  await Lead.updateOne({_id:lead._id,__v:lead.__v+1,blocked:{$ne:true}},{$set:{due:indiaDay(Date.now()+(draft.days||3)*86400000),...(lead.stage==="Research"?{stage:"Contacted"}:{})},$inc:{__v:1}});
  res.json({success:true});
}));
export default router;
