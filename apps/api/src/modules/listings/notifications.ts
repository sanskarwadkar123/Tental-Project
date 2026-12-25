import {Lead,indiaDay} from "../sales/sales.model";
import {Router} from "express";
import {Schema,model} from "mongoose";
import push from "web-push";
import {z} from "zod";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
import {requireRoles} from "../users/auth.middleware";
import User from "../users/user.model";
import {Slot} from "./slot.model";
import {Listing} from "./listing.model";

const oid=Schema.Types.ObjectId;
const noticeSchema=new Schema({
  recipient:{type:oid,required:true},text:{type:String,required:true},href:{type:String,required:true},
  at:{type:Date,default:Date.now,expires:60*86400}
});
noticeSchema.plugin(workspaceScopedPlugin);
noticeSchema.index({workspaceId:1,recipient:1,at:-1});
const Notice=model("ListingAlert",noticeSchema);
const deviceSchema=new Schema({
  recipient:{type:oid,required:true},version:Number,endpoint:{type:String,required:true,unique:true},
  auth:{type:String,required:true},p256dh:{type:String,required:true},expires:{type:Date,expires:0}
});
deviceSchema.plugin(workspaceScopedPlugin);
const Device=model("ListingDevice",deviceSchema);
const publicKey=process.env.VAPID_PUBLIC_KEY?.trim();
const privateKey=process.env.VAPID_PRIVATE_KEY?.trim();
const fmt=new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"});
export const visitText=(action:string,start:Date)=>action+" · "+fmt.format(start)+" IST";

export async function notify(ids:unknown[],text:string,admins=false,href="/enquiries"){
  try{
    const recipients=ids.filter(Boolean).map(String);
    const users=await User.find({status:"Active",$or:[{_id:{$in:recipients}},
      ...(admins?[{role:{$in:["Admin","Super Admin"]}}]:[])]}).select("_id +tokenVersion").lean();
    if(!users.length)return;
    await Notice.create(users.map(u=>({recipient:u._id,text,href})));
    if(!publicKey||!privateKey)return;
    const devices=await Device.find({recipient:{$in:users.map(u=>u._id)},expires:{$gt:new Date()}}).lean();
    await Promise.all(devices.map(async d=>{
      if(!users.some(u=>String(u._id)===String(d.recipient)&&u.tokenVersion===d.version))return;
      try{
        await push.sendNotification({endpoint:d.endpoint,keys:{auth:d.auth,p256dh:d.p256dh}},
          JSON.stringify({href}),{TTL:300,timeout:3500,vapidDetails:{subject:"https://ricozz-offices.vercel.app",publicKey,privateKey}});
      }catch(error){
        const code=(error as {statusCode?:number}).statusCode;
        if(code===404||code===410)await Device.deleteOne({_id:d._id});
        else console.warn("Browser notification delivery failed",code);
      }
    }));
  }catch{console.error("Unable to dispatch listing alerts");}
}

const router=Router();
router.use(requireRoles("Tenant","Landlord","Admin","Super Admin","Consultant"));
router.get("/",async(req,res,next)=>{
  try{
    const {id,role}=req.user!;
    const now=new Date(),hour=3600000;
    const person=role==="Tenant"?"tenant":role==="Landlord"?"owner":role==="Consultant"?"consultant":"";
    const [user,events,slots]=await Promise.all([
      User.findById(id).select("_id +alertsReadAt").lean(),
      Notice.find({recipient:id,at:{$lte:now}}).sort({at:-1}).limit(50).lean(),
      person?Slot.find({[person]:id,state:"Scheduled",start:{$gt:now,$lte:new Date(+now+24*hour)}}).select("listing start updatedAt").sort({start:1}).lean():[]
    ]);
    const data=events.map(e=>({id:String(e._id),text:e.text,href:e.href,at:e.at}));
    const offices=slots.length?await Listing.find({_id:{$in:slots.map(s=>s.listing)},status:"Approved"}).select("title").lean():[];
    for(const s of slots){
      const remaining=+s.start-+now;
      const window=remaining<=hour?1:24;
      const office=offices.find(o=>String(o._id)===String(s.listing));
      data.push({id:String(s._id)+"-"+window,href:"/enquiries",
        text:visitText((office?.title||"Site visit")+" · Within "+window+"h",s.start),
        at:new Date(Math.max(+s.updatedAt,+s.start-window*hour))});
    }
    if(["Admin","Super Admin","Consultant"].includes(role)){
      const due=await Lead.find({due:{$gt:"",$lte:indiaDay(+now)},blocked:{$ne:true},stage:{$nin:["Won","Lost"]},
        ...(role==="Consultant"?{assigned:id}:{})}).select("company site due updatedAt").sort({due:1}).limit(50).lean();
      for(const lead of due){
        const at=new Date(Math.max(+lead.updatedAt,Date.parse(lead.due+"T00:00:00+05:30")));
        data.push({id:"lead-"+lead._id+"-"+lead.due,text:"Follow up · "+lead.company+" "+(lead.site||"")+" · "+lead.due,
          href:"/sales?lead="+lead._id,at});
      }
    }
    data.sort((a,b)=>+b.at-+a.at);
    res.set("Cache-Control","private, no-store").json({data,now,readAt:user?.alertsReadAt??null,publicKey:privateKey?publicKey:undefined});
  }catch(e){next(e);}
});
router.post("/read",async(req,res,next)=>{
  try{
    const at=z.string().datetime().safeParse(req.body?.at);
    if(!at.success||Date.parse(at.data)>Date.now()){res.status(400).json({message:"Invalid date."});return;}
    await User.updateOne({_id:req.user!.id},{$max:{alertsReadAt:new Date(at.data)}});
    res.json({success:true});
  }catch(e){next(e);}
});
const subscription=z.object({
  endpoint:z.string().max(2048).regex(/^https:\/\/(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\/[a-zA-Z0-9_:/=.?&%-]+$/),
  keys:z.object({auth:z.string().regex(/^[\w-]{22}$/),p256dh:z.string().regex(/^[\w-]{87}$/)})
});
router.post("/device",async(req,res,next)=>{
  try{
    const input=subscription.safeParse(req.body);
    if(!input.success||!publicKey||!privateKey){res.status(400).json({message:"Browser push unavailable on this device."});return;}
    const {endpoint,keys}=input.data,recipient=req.user!.id;
    const user=await User.findById(recipient).select("_id +tokenVersion");
    await Device.findOneAndUpdate({endpoint,recipient},{$set:{...keys,version:user?.tokenVersion,expires:new Date(Date.now()+90*86400000)}},{upsert:true});
    res.json({success:true});
  }catch(e){next(e);}
});
router.delete("/device",async(req,res,next)=>{
  try{
    if(typeof req.body?.endpoint==="string")await Device.deleteOne({recipient:req.user!.id,endpoint:req.body.endpoint});
    res.json({success:true});
  }catch(e){next(e);}
});
export default router;
