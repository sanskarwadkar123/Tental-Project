import {Router,type RequestHandler} from "express";
import {z} from "zod";
import {createPublicKey,verify} from "node:crypto";
import {Broker,Commercial,Referral,Lead} from "./sales.model";
import User from "../users/user.model";
import {requireRoles} from "../users/auth.middleware";

const portal=Router();
const admin=requireRoles("Admin","Super Admin");
const id=z.string().regex(/^[a-f0-9]{24}$/);
const handle=(fn:RequestHandler):RequestHandler=>(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  Promise.resolve(fn(req,res,next)).catch(e=>{
    if(e.name==="VersionError"||e.code===11000){res.status(409).json({message:"Record changed. Refresh before continuing."});return}
    next(e);
  });
};
const account=z.object({id,email:z.string().trim().email().toLowerCase(),version:z.number().int().nonnegative()}).strict();
portal.post("/publish",admin,handle(async(req,res)=>{
  const input=account.safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Check customer email."});return}
  const v=input.data;
  const user=await User.findOne({email:v.email,status:"Active",role:"Tenant",emailVerifiedAt:{$ne:null}});
  const row=await Commercial.findOne({_id:v.id,state:"Approved",__v:v.version});
  if(!row||!user){res.status(409).json({message:"Select an approved revision and verified customer in this workspace."});return}
  row.recipient=user._id;row.state="Shared";
  row.log.push({state:"Shared",at:new Date(),by:req.user!.id,recipient:user._id});
  await row.save();res.json({success:true});
}));
portal.post("/broker",admin,handle(async(req,res)=>{
  const input=account.extend({email:z.union([account.shape.email,z.literal("")])}).safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Check broker email."});return}
  const v=input.data;
  const user=v.email?await User.findOne({email:v.email,status:"Active",role:{$in:["Tenant","Landlord"]},emailVerifiedAt:{$ne:null}}):null;
  const broker=await Broker.findOne({_id:v.id,__v:v.version});
  if(!broker||(v.email&&!user)){res.status(409).json({message:"Check broker and verified portal account."});return}
  broker.account=user?user._id:undefined;
  await broker.save();res.json({success:true});
}));
portal.use(requireRoles("Tenant","Landlord"));
const profileText=z.string().trim().max(80).regex(/^[^\r\n]*$/);
const prefs=z.object({displayName:profileText.min(2),city:profileText,locality:profileText,
  minArea:z.number().int().min(0).max(100000000),maxRent:z.number().int().min(0).max(10000000000),
  furnishing:z.enum(["","Furnished","Semi-furnished","Unfurnished"])}).strict();
portal.get("/profile",requireRoles("Tenant"),handle(async(req,res)=>{
  const u=await User.findById(req.user!.id).select("name email emailVerifiedAt +customerProfile +companyReview").lean();
  if(!u){res.sendStatus(404);return}
  res.json({name:u.name,email:u.email,verified:!!u.emailVerifiedAt,company:u.companyReview?.company,
    review:u.companyReview?.state,preferences:u.customerProfile});
}));
portal.put("/profile",requireRoles("Tenant"),handle(async(req,res)=>{
  const input=prefs.safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Check your preferred name, area and budget."});return}
  const result=await User.updateOne({_id:req.user!.id,role:"Tenant"},{$set:{customerProfile:input.data}});
  if(!result.matchedCount){res.sendStatus(404);return}
  res.json({preferences:input.data});
}));
portal.get("/",handle(async(req,res)=>{
  const me=req.user!;
  const broker=await Broker.findOne({account:me.id});
  const referrals=broker?await Referral.find({broker:broker._id}).lean():[];
  const leads=await Lead.find({_id:{$in:referrals.map(r=>r.lead)}}).select("stage").lean();
  const docs=me.role==="Tenant"?await Commercial.find({recipient:me.id,state:{$in:["Shared","Accepted","Signed","Declined","Cancelled"]}})
    .select("tenant site type area terms state signature __v").lean():[];
  res.json({broker:broker?.name,referrals:referrals.map(r=>({id:r._id,fee:r.fee,paidAt:r.paidAt,stage:leads.find(l=>l._id.equals(r.lead!))?.stage})),
    documents:docs.map(d=>({...d,payload:JSON.stringify({id:d._id,version:d.__v,recipient:me.id,type:d.type,tenant:d.tenant,site:d.site,area:d.area,terms:d.terms})}))});
}));
const response=z.object({id,version:z.number().int(),action:z.enum(["Accept","Decline","Sign"]),name:z.string().trim().min(2).max(100),consent:z.literal(true),
  key:z.string().max(300).optional(),signature:z.string().max(128).optional()}).strict();
portal.post("/respond",requireRoles("Tenant"),handle(async(req,res)=>{
  const input=response.safeParse(req.body);
  if(!input.success){res.status(400).json({message:"Confirm your name and decision."});return}
  const v=input.data,me=req.user!;
  const d=await Commercial.findOne({_id:v.id,recipient:me.id,state:v.action==="Sign"?"Accepted":"Shared",__v:v.version});
  if(!d){res.status(409).json({message:"This revision is no longer available."});return}
  if(v.action==="Sign"){
    const payload=JSON.stringify({id:d._id,version:d.__v,recipient:me.id,type:d.type,tenant:d.tenant,site:d.site,area:d.area,terms:d.terms});
    const text=JSON.stringify([payload,v.name,"Sign"]);
    let ok=false;
    try{
      const key=createPublicKey({key:Buffer.from(v.key!,"base64"),type:"spki",format:"der"});
      ok=key.asymmetricKeyDetails?.namedCurve==="prime256v1"&&verify("sha256",Buffer.from(text),{key,dsaEncoding:"ieee-p1363"},Buffer.from(v.signature!,"base64"));
    }catch{ok=false}
    if(!ok){res.status(400).json({message:"Signature validation failed. Reload and retry."});return}
    d.signature={text,key:v.key,value:v.signature,name:v.name,at:new Date(),account:me.id};
  }
  d.state=v.action==="Sign"?"Signed":v.action==="Accept"?"Accepted":"Declined";
  d.log.push({state:d.state,by:me.id,at:new Date(),name:v.name});
  await d.save();res.json({success:true});
}));
export default portal;
