import {Router} from "express";
import mongoose from "mongoose";
import {z} from "zod";
import {Slot} from "./slot.model";
import {Listing} from "./listing.model";
import User from "../users/user.model";
import Client from "../clients/client.model";
import {requireRoles} from "../users/auth.middleware";
import {notify,visitText} from "./notifications";

const router=Router();
const id=z.string().regex(/^[a-f0-9]{24}$/);
const active={role:"Consultant",status:"Active"};
class Conflict extends Error {}
router.get("/:listing",requireRoles("Tenant"),async(req,res,next)=>{
  try{
    const listing=req.params.listing;
    if(!id.safeParse(listing).success||!await Listing.exists({_id:listing,status:"Approved"})){
      res.status(404).json({message:"Office unavailable."});return;
    }
    const tenant=req.user!.id;
    const [client,scheduled,options]=await Promise.all([
      Client.findOne({tenantUser:tenant,status:{$ne:"Inactive"}}).select("assignedConsultant"),
      Slot.findOne({tenant,listing,state:"Scheduled"}).select("start"),
      Slot.find({listing,state:"Open",start:{$gt:new Date()}}).select("start").sort({start:1}).lean()
    ]);
    if(scheduled||!client||!options.length){
      res.set("Cache-Control","private, no-store").json({data:[],scheduled,linked:!!client});return;
    }
    const assigned=client.assignedConsultant;
    const team=client?await User.find({...active,...(assigned?{_id:assigned}:{})}).select("_id").lean():[];
    const busy=await Slot.find({state:"Scheduled",start:{$in:options.map(s=>s.start)},$or:[{tenant},{consultant:{$in:team.map(c=>c._id)}}]}).select("tenant start consultant").lean();
    const data=scheduled?[]:options.filter(s=>{
      const taken=busy.filter(v=>+v.start===+s.start);
      return !taken.some(v=>String(v.tenant)===tenant)&&team.some(c=>!taken.some(v=>String(v.consultant)===String(c._id)));
    });
    res.set("Cache-Control","private, no-store").json({data,scheduled,linked:!!client});
  }catch(e){next(e);}
});

router.post("/",requireRoles("Tenant"),async(req,res,next)=>{
  const parsed=z.object({listing:id,slot:id}).strict().safeParse(req.body);
  if(!parsed.success){res.status(400).json({message:"Choose a visit time."});return;}
  const {slot,listing}=parsed.data,tenant=req.user!.id;
  try{
    const booking=await mongoose.connection.transaction(async session=>{
      const available=await Slot.findOne({_id:slot,listing,state:"Open",start:{$gt:new Date()}}).session(session);
      if(!available)throw new Conflict("Slot unavailable. Choose another time.");
      const client=await Client.findOne({tenantUser:tenant,status:{$ne:"Inactive"}}).session(session);
      if(!client)throw new Conflict("Contact Ricozz to link your customer profile first.");
      const taken=await Slot.find({start:available.start,state:"Scheduled"}).select("consultant").session(session);
      const agent=await User.findOne({...active,_id:{$nin:taken.map(v=>v.consultant),...(client.assignedConsultant?{$eq:client.assignedConsultant}:{})}})
        .sort({_id:1}).session(session);
      if(!agent)throw new Conflict("No available consultant. Choose another time or contact Ricozz.");
      const office=await Listing.findOneAndUpdate({_id:listing,status:"Approved",owner:available.owner},
        {$addToSet:{enquiries:tenant}},{session}).select("title");
      if(!office)throw new Conflict("Office no longer available.");
      await Client.updateOne({_id:client._id},{$set:{assignedConsultant:agent._id}},{session});
      const result=await Slot.updateOne({_id:slot,state:"Open",start:{$gt:new Date()}},
        {$set:{state:"Scheduled",tenant,client:client._id,consultant:agent._id}},{session});
      if(!result.matchedCount)throw new Conflict("Slot unavailable.");
      return {owner:available.owner,agent:agent._id,start:available.start,title:office.title};
    });
    await notify([tenant,booking.owner,booking.agent],visitText("Visit booked · "+booking.title,booking.start),true);
    res.json({success:true,start:booking.start});
  }catch(e){
    if(e instanceof Conflict||(e as {code?:number}).code===11000){
      res.status(409).json({message:e instanceof Conflict?e.message:"Conflicting visit. Refresh and choose another time."});return;
    }
    next(e);
  }
});
export default router;
