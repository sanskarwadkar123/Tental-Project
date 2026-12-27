import { Router, type Request, type Response, type RequestHandler } from "express";

import { z } from "zod";
import Client from "../clients/client.model";
import User from "../users/user.model";
import { requireRoles } from "../users/auth.middleware";

import { Listing } from "./listing.model";

import {Slot} from "./slot.model";
export {Slot};
import {notify,visitText} from "./notifications";
import {Schema,model} from "mongoose";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
import {Thread} from "./chat.routes";
const oid=Schema.Types.ObjectId;
const pipelineSchema=new Schema({
  listing:{type:oid,required:true},tenant:{type:oid,required:true},
  collectionDue:String,billTo:String,note:String,due:Date,closed:Date,rent:Number,commission:Number,updatedBy:oid,
  payments:[{amount:Number,reference:String,at:Date,by:oid}],
},{timestamps:true,optimisticConcurrency:true});
pipelineSchema.plugin(workspaceScopedPlugin);
pipelineSchema.index({workspaceId:1,listing:1,tenant:1},{unique:true});
export const Pipeline=model("EnquiryProgress",pipelineSchema);
const router = Router();
const admin = ["Admin","Super Admin"] as const;
const staff = [...admin,"Consultant"] as const;
const id = z.string().regex(/^[a-f0-9]{24}$/);
const hour = 3600000;
const active = { status:"Active", role:"Consultant" };
function route(action:(req:Request,res:Response)=>Promise<void>):RequestHandler {
  return (req,res,next) => { action(req,res).catch(error=>{
    if (error.code === 11000) res.status(409).json({message:"Time conflict or existing booking. Refresh and choose another slot."});
    else next(error);
  }); };
}
function fail(res:Response,message="Record unavailable or changed. Refresh and try again.",status=409) {
  res.status(status).json({message});
}
router.get("/",requireRoles(...staff,"Landlord","Tenant"),route(async(req,res)=>{
  const {role,id:me}=req.user!;
  const landlord=role==="Landlord", tenant=role==="Tenant", consultant=role==="Consultant";
  const clients = landlord ? [] : await Client.find(tenant ? {tenantUser:me} : consultant ?
    {assignedConsultant:me} : {tenantUser:{$exists:true}}).select("name company email phone tenantUser assignedConsultant status").lean();
  const people = new Map(clients.map(c=>[String(c.tenantUser),c]));
  const listings=await Listing.find(landlord ? {owner:me} : tenant ? {enquiries:me} :
    consultant ? {enquiries:{$in:clients.map(c=>c.tenantUser).filter(Boolean)}} : {"enquiries.0":{$exists:true}})
    .select("title city status enquiries contacted").sort({createdAt:-1}).lean();
  const consultants = landlord ? [] : await User.find({...active,...(tenant || consultant ?
    {_id:{$in:clients.map(c=>c.assignedConsultant).filter(Boolean)}} : {})}).select("name").lean();
  const slots=await Slot.find({listing:{$in:listings.map(l=>l._id)},
    $or:[{state:"Open",start:{$gt:new Date()}},{state:{$ne:"Open"},...(tenant?{tenant:me}:consultant?{tenant:{$in:clients.map(c=>c.tenantUser).filter(Boolean)}}:{})}]})
    .select("listing tenant start state"+(landlord?"":" feedback rating")).sort({start:1}).lean();
  const grouped=new Map<string,typeof slots>();
  for(const slot of slots){
    const key=String(slot.listing);
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key)!.push(slot);
  }
  const team=new Map(consultants.map(c=>[String(c._id),c]));
  const progress=landlord||tenant ? [] : await Pipeline.find({listing:{$in:listings.map(l=>l._id)},
    ...(consultant?{tenant:{$in:clients.map(c=>c.tenantUser).filter(Boolean)}}:{})})
    .select("listing tenant note due closed rent __v"+(consultant?"":" commission payments collectionDue billTo")).lean();
  const byPair=new Map(progress.map(p=>[String(p.listing)+String(p.tenant),p]));
  const data = listings.flatMap(l=>{
    const times=grouped.get(String(l._id))||[];
    const hidden = tenant && l.status!=="Approved";
    if (hidden && !times.some(s=>String(s.tenant)===me)) return [];
    const base={listing:l._id,title:hidden ? "Unavailable listing" : l.title,city:hidden ? "" : l.city,status:hidden ? "Unavailable" : l.status};
    const contacts=landlord ? [""] : l.enquiries.map(String).filter(t=>tenant ? t===me : !consultant || people.has(t));
    return contacts.map(t=>{
      const client=people.get(t);
      const assigned=team.get(String(client?.assignedConsultant));
      return {...base, ...(landlord ? {} : {
        tenant:t, contacted:l.contacted?.some(v=>String(v)===t) || false,
        consultant:assigned?.name, linked:!!client && client.status!=="Inactive",
        ...(!tenant ? {client,progress:byPair.get(String(l._id)+t)} : {}),
      }), slots:times.filter(s=>landlord || (s.state==="Open" ? l.status==="Approved" : String(s.tenant)===t))
        .map(s=>({id:s._id,start:s.start,state:s.state,...(!landlord ? {feedback:s.feedback,rating:s.rating} : {})}))};
    });
  });
  res.set("Cache-Control","private, no-store").json({data,consultants:tenant || consultant ? [] : consultants});
}));

router.post("/assign",requireRoles(...admin),route(async(req,res)=>{
  const input=z.object({listing:id,tenant:id,consultant:id}).strict().safeParse(req.body);
  if(!input.success) return fail(res,"Invalid assignment.",400);
  const {listing,tenant,consultant}=input.data;
  if(!await Listing.exists({_id:listing,enquiries:tenant}) || !await User.exists({_id:consultant,...active})) return fail(res);
  if(await Slot.exists({tenant,state:"Scheduled",consultant:{$ne:consultant}}))
    return fail(res,"Complete or cancel the client's scheduled listing visits before reassignment.");
  const result=await Client.updateOne({tenantUser:tenant,status:{$ne:"Inactive"}},{$set:{assignedConsultant:consultant}});
  if(!result.matchedCount) return fail(res,"Link an active client record in CRM first.");
  if(result.modifiedCount)await notify([tenant,consultant],"Consultant assigned to your enquiries");
  res.json({success:true});
}));

router.post("/collection",requireRoles(...admin),route(async(req,res)=>{
  const parsed=z.object({listing:id,tenant:id,version:z.number().int().nonnegative(),collectionDue:z.string().date(),
    billTo:z.string().trim().min(2).max(150).regex(/^[^\r\n]+$/)}).strict().safeParse(req.body);
  if(!parsed.success)return fail(res,"Check payer and due date.",400);
  const {listing,tenant,version,collectionDue,billTo}=parsed.data;
  const record=await Pipeline.findOne({listing,tenant,__v:version});
  if(!record?.closed||record.payments.reduce((n,p)=>n+(p.amount||0),0)>=(record.commission||0))return fail(res);
  record.set({collectionDue,billTo,updatedBy:req.user!.id});
  try{await record.save()}catch(e){if(e instanceof Error&&e.name==="VersionError")return fail(res);throw e}
  res.json({success:true});
}));
router.post("/payment",requireRoles(...admin),route(async(req,res)=>{
  const input=z.object({listing:id,tenant:id,version:z.number().int().nonnegative(),
    amount:z.number().int().positive().max(1000000000),reference:z.string().trim().regex(/^[a-zA-Z0-9_-]{3,64}$/)}).strict().safeParse(req.body);
  if(!input.success)return fail(res,"Enter whole rupees and a 3–64 character receipt reference.",400);
  const {listing,tenant,amount,version}=input.data;
  const reference=input.data.reference.toUpperCase();
  const record=await Pipeline.findOne({listing,tenant});
  if(!record?.closed||record.__v!==version)return fail(res);
  const received=record.payments.reduce((n,p)=>n+(p.amount??0),0);
  if(record.payments.some(p=>p.reference===reference)||received+amount>(record.commission??0))
    return fail(res,"Duplicate reference or payment above the outstanding balance.");
  record.payments.push({amount,reference,by:req.user!.id,at:new Date()});
  try{await record.save();}catch(e){
    if(e instanceof Error && e.name==="VersionError")return fail(res);
    throw e;
  }
  res.json({success:true});
}));

router.post("/progress",requireRoles(...staff),route(async(req,res)=>{
  const base=z.object({listing:id,tenant:id,version:z.number().int().min(-1)});
  const input=z.discriminatedUnion("action",[
    base.extend({action:z.literal("follow"),due:z.string().datetime(),note:z.string().trim().min(1).max(500)}).strict(),
    base.extend({action:z.literal("close"),commission:z.number().int().min(0).max(1000000000)}).strict()
  ]).safeParse(req.body);
  if(!input.success)return fail(res,"Check the follow-up or commission.",400);
  const body=input.data;
  const {listing,tenant,version}=body;
  if(req.user!.role==="Consultant" && (body.action==="close" ||
    !await Client.exists({tenantUser:tenant,assignedConsultant:req.user!.id})))return fail(res,"Access denied.",403);
  const office=await Listing.findOne({_id:listing,enquiries:tenant}).select("rent status __v");
  if(!office)return fail(res);
  const record=await Pipeline.findOne({listing,tenant}) ?? new Pipeline({listing,tenant});
  if(record.closed || version!==(record.isNew?-1:record.__v))return fail(res);
  if(body.action==="close"){
    const deal=await Thread.findOne({listing,tenant,revision:office.__v,rent:office.rent}).select("agreed");
    if(office.status!=="Approved"||!deal?.agreed || deal.agreed<Math.ceil(office.rent*0.965) || deal.agreed>office.rent)
      return fail(res,"A current accepted price is required before closing.");
    record.rent=deal.agreed;
    record.commission=body.commission;
    record.closed=new Date();
    record.due=undefined;
  }else{
    if(Date.parse(body.due)<=Date.now())return fail(res,"Choose a future follow-up.",400);
    record.note=body.note;
    record.due=new Date(body.due);
  }
  record.set("updatedBy",req.user!.id);
  try{await record.save();}catch(e){
    if(e instanceof Error && (e.name==="VersionError"||("code" in e && e.code===11000)))return fail(res);
    throw e;
  }
  res.json({success:true});
}));

router.post("/contact",requireRoles(...staff),route(async(req,res)=>{
  const input=z.object({listing:id,tenant:id}).strict().safeParse(req.body);
  if(!input.success) return fail(res,"Invalid enquiry.",400);
  const {listing,tenant}=input.data;
  if(req.user!.role==="Consultant" && !await Client.exists({tenantUser:tenant,assignedConsultant:req.user!.id})) return fail(res);
  const result=await Listing.updateOne({_id:listing,enquiries:tenant},{$addToSet:{contacted:tenant}},{timestamps:false});
  if(!result.matchedCount) return fail(res);
  const office=await Listing.findById(listing).select("title");
  if(result.modifiedCount&&office)await notify([tenant],"Ricozz marked your enquiry as contacted · "+office.title,true);
  res.json({success:true});
}));

router.post("/availability",requireRoles("Landlord"),route(async(req,res)=>{
  const input=z.object({listing:id,start:z.string().datetime()}).strict().safeParse(req.body);
  if(!input.success) return fail(res,"Choose a date and time.",400);
  const start=new Date(input.data.start);
  const delta=start.getTime()-Date.now();
  if(!Number.isFinite(delta) || delta<=0 || delta>90*24*hour || (start.getTime()+5.5*hour)%hour!==0)
    return fail(res,"Choose a future hour in IST within 90 days.",400);
  const owner=req.user!.id, listing=input.data.listing;
  if(!await Listing.exists({_id:listing,owner,status:"Approved"})) return fail(res);
  await Slot.create({owner,listing,start});
  const office=await Listing.findById(listing).select("title enquiries");
  if(office?.enquiries.length)await notify(office.enquiries,visitText("New visit slot · "+office.title,start));
  res.status(201).json({success:true});
}));

router.post("/book",requireRoles(...staff,"Tenant"),route(async(req,res)=>{
  const input=z.object({slot:id,tenant:id}).strict().safeParse(req.body);
  if(!input.success) return fail(res,"Invalid booking.",400);
  const {tenant,slot}=input.data;
  if(req.user!.role==="Tenant" && req.user!.id!==tenant) return fail(res);
  const client=await Client.findOne({tenantUser:tenant,status:{$ne:"Inactive"}});
  const consultant=client?.assignedConsultant;
  if(!consultant || (req.user!.role==="Consultant" && String(consultant)!==req.user!.id) ||
     !await User.exists({_id:consultant,...active})) return fail(res,"An active CRM consultant must be assigned first.");
  const available=await Slot.findOne({_id:slot,state:"Open",start:{$gt:new Date()}});
  if(!available || !await Listing.exists({_id:available.listing,status:"Approved",enquiries:tenant})) return fail(res);
  const result=await Slot.updateOne({_id:slot,state:"Open",start:{$gt:new Date()}},
    {$set:{state:"Scheduled",tenant,consultant,client:client._id}});
  if(!result.matchedCount) return fail(res);
  if (!await Listing.exists({_id:available.listing,status:"Approved"}) ||
      !await Client.exists({_id:client._id,assignedConsultant:consultant,tenantUser:tenant})) {
    await Slot.updateOne({_id:slot,state:"Scheduled"},{$set:{state:"Cancelled",reserved:false}});
    return fail(res);
  }
  const office=await Listing.findById(available.listing).select("title");
  await notify([tenant,consultant,available.owner],visitText("Visit booked · "+(office?.title||"Office"),available.start),true);
  res.json({success:true});
}));

router.post("/update",requireRoles(...staff,"Landlord","Tenant"),route(async(req,res)=>{
  const input=z.discriminatedUnion("action",[
    z.object({slot:id,action:z.literal("cancel")}),
    z.object({slot:id,action:z.literal("remove")}),
    z.object({slot:id,action:z.literal("complete")}),
    z.object({slot:id,action:z.literal("feedback"),rating:z.number().int().min(1).max(5),feedback:z.string().trim().min(1).max(1500)}),
  ]).safeParse(req.body);
  if(!input.success) return fail(res,"Check the visit details.",400);
  const action=input.data, {role,id:me}=req.user!;
  const visit=await Slot.findById(action.slot);
  if(!visit || (role==="Tenant" && String(visit.tenant)!==me) ||
    (role==="Landlord" && String(visit.owner)!==me) ||
    (role==="Consultant" && !await Client.exists({_id:visit.client,assignedConsultant:me}))) return fail(res);
  const filter={_id:visit._id,state:visit.state};
  if(action.action==="remove" && role==="Landlord" && visit.state==="Open"){
    if(!(await Slot.deleteOne(filter)).deletedCount) return fail(res);
  } else if(action.action==="cancel" && visit.state==="Scheduled"){
    if(!(await Slot.updateOne(filter,{$set:{state:"Cancelled",reserved:false}})).matchedCount) return fail(res);
  } else if(action.action==="complete" && role!=="Tenant" && role!=="Landlord" && visit.state==="Scheduled"){
    if(visit.start.getTime()>Date.now()) return fail(res,"The visit has not started.");
    if(!(await Slot.updateOne(filter,{$set:{state:"Completed",reserved:false}})).matchedCount) return fail(res);
  } else if(action.action==="feedback" && role==="Tenant" && visit.state==="Completed"){
    if(!(await Slot.updateOne({...filter,rating:{$exists:false}},{$set:{rating:action.rating,feedback:action.feedback}})).matchedCount)
      return fail(res,"Feedback has already been submitted.");
  } else return fail(res);
  if(action.action!=="remove"){
    const office=await Listing.findById(visit.listing).select("title");
    const title=({cancel:"Visit cancelled",complete:"Visit completed",feedback:"Visit feedback received"})[action.action];
    await notify(action.action==="feedback"?[visit.consultant]:[visit.owner,visit.tenant,visit.consultant],
      visitText(title+" · "+(office?.title||"Office"),visit.start),true);
  }
  res.json({success:true});
}));
export default router;
