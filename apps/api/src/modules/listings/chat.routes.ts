import {notify} from "./notifications";
import { Router, type RequestHandler, type Request, type Response } from "express";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { requireRoles } from "../users/auth.middleware";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";
import { Listing } from "./listing.model";

const schema = new Schema({
  listing: {type:Schema.Types.ObjectId,required:true},
  tenant: {type:Schema.Types.ObjectId,required:true},
  revision: {type:Number,required:true},
  rent: {type:Number,required:true},
  messages: [{sender:String,action:String,text:String,amount:Number,at:Date}],
  offer: Number, proposer: String, agreed: Number,
}, {timestamps:true,optimisticConcurrency:true});
schema.plugin(workspaceScopedPlugin);
schema.index({workspaceId:1,listing:1,tenant:1,revision:1},{unique:true});
export const Thread=model("OfficeConversation",schema);
const router=Router();
const id=z.string().regex(/^[a-f0-9]{24}$/);
const input=z.object({
  listing:id, thread:id.optional(), revision:z.number().int().nonnegative(),
  version:z.number().int().nonnegative(), action:z.enum(["message","offer","accept","decline"]),
  text:z.string().trim().min(1).max(1000).optional(), amount:z.number().int().positive().optional(),
}).strict();
const minimum=(rent:number)=>Math.ceil(rent*965/1000);
function handle(fn:(req:Request,res:Response)=>Promise<void>):RequestHandler {
  return (req,res,next)=>{fn(req,res).catch(error=>{
    if(error.name==="VersionError" || error.code===11000) {
      res.status(409).json({message:"Conversation changed. Refresh and try again."});
    } else next(error);
  });};
}
router.use(requireRoles("Tenant","Landlord"));
router.get("/",handle(async(req,res)=>{
  const {id:me,role}=req.user!;
  const owner=role==="Landlord";
  const offices=await Listing.find({status:"Approved",...(owner?{owner:me}:{})}).select("title city rent __v").lean();
  const threads=await Thread.find({listing:{$in:offices.map(o=>o._id)},...(owner?{}:{tenant:me})}).sort({updatedAt:-1}).lean();
  const data=threads.map(t=>({
    id:t._id,listing:t.listing,revision:t.revision,version:t.__v,rent:t.rent,
    messages:t.messages,offer:t.offer,proposer:t.proposer,agreed:t.agreed,
  }));
  res.set("Cache-Control","no-store").json({data,offices:offices.map(o=>({...o,minimum:minimum(o.rent)}))});
}));
router.post("/",handle(async(req,res)=>{
  const parsed=input.safeParse(req.body);
  if(!parsed.success){res.status(400).json({message:"Check the message or offer."});return;}
  const {listing,thread,revision,version,action,text,amount}=parsed.data;
  const {id:me,role}=req.user!;
  const office=await Listing.findOne({_id:listing,status:"Approved",__v:revision,...(role==="Landlord"?{owner:me}:{})}).select("rent owner title");
  if(!office){res.status(409).json({message:"This listing has changed or is unavailable."});return;}
  const chat=thread ? await Thread.findOne({_id:thread,listing,revision,...(role==="Tenant"?{tenant:me}:{})})
    : role==="Tenant" ? new Thread({listing,revision,tenant:me,rent:office.rent}) : null;
  if(!chat || (chat.__v??0)!==version || chat.rent!==office.rent || chat.agreed || chat.messages.length>=500){
    res.status(409).json({message:"Conversation changed or closed. Refresh before continuing."});return;
  }
  let price:number|undefined;
  if(action==="offer"){
    if(!amount || amount<minimum(office.rent) || amount>office.rent){
      res.status(400).json({message:"Offers must be within 3.5% below the listed monthly rent and cannot exceed it."});return;
    }
    price=chat.offer=amount;
    chat.proposer=role;
  } else if(action==="accept" || action==="decline"){
    if(!chat.offer || chat.proposer===role || amount!==chat.offer || amount<minimum(office.rent)){
      res.status(409).json({message:"Only the other party can respond to the current offer."});return;
    }
    price=chat.offer;
    if(action==="accept") chat.agreed=price;
    chat.offer=undefined;
    chat.proposer=undefined;
  } else if(!text || amount!==undefined){
    res.status(400).json({message:"Enter a message. Use Make offer for prices."});return;
  }
  chat.messages.push({sender:role,action,text,amount:price,at:new Date()});
  await chat.save();
  await notify([role==="Tenant"?office.owner:chat.tenant],
    ({message:"New rent message",offer:"New rent offer",accept:"Rent accepted",decline:"Offer declined"})[action]+" · "+office.title,
    false,"/rent-chat?thread="+chat.id);
  res.status(201).json({id:chat.id});
}));
export default router;
