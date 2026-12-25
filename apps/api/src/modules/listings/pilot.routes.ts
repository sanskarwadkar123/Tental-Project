import {Router,type RequestHandler} from "express";
import mongoose from "mongoose";
import {randomBytes,createHash} from "node:crypto";
import {z} from "zod";
import {Application,Feedback} from "./pilot.model";
import {Listing} from "./listing.model";
import User from "../users/user.model";
import Client from "../clients/client.model";
import Invitation from "../users/invitation.model";
import Workspace from "../workspaces/workspace.model";
import {requireRoles} from "../users/auth.middleware";
import {runWithWorkspace,runWithoutWorkspace} from "../workspaces/workspace-context";

const router=Router();
const admin=requireRoles("Admin","Super Admin");
const id=z.string().regex(/^[0-9a-f]{24}$/);
const line=(max:number)=>z.string().trim().min(2).max(max).regex(/^[^\r\n]+$/);
const base=z.object({name:line(100),company:line(150),city:line(80),
  email:z.string().trim().email().max(254).toLowerCase(),phone:z.string().trim().regex(/^\+?[0-9]{8,15}$/),consent:z.literal(true)});
const application=z.discriminatedUnion("role",[
  base.extend({role:z.literal("Tenant")}).strict(),
  base.extend({role:z.literal("Landlord"),authority:z.literal(true),office:z.object({
    title:line(100),locality:line(100),area:z.number().int().positive().max(100000000),
    rent:z.number().int().positive().max(10000000000)
  }).strict()}).strict()
]);
class Conflict extends Error {}
function safe(fn:RequestHandler):RequestHandler{
  return (req,res,next)=>{Promise.resolve(fn(req,res,next)).catch(e=>{
    if(e instanceof Conflict||e.code===11000||e.name==="VersionError"){
      res.status(409).json({message:e instanceof Conflict?e.message:"Record changed. Refresh and try again."});return;
    }
    next(e);
  });};
}
export const apply=safe(async(req,res)=>{
  const parsed=application.safeParse(req.body);
  if(!parsed.success){res.status(400).json({message:"Check the contact details, permission and office values."});return;}
  const ws=process.env.CUSTOMER_WORKSPACE_ID;
  if(!ws||!await Workspace.exists({_id:ws,status:"Active"})){res.status(503).json({message:"Pilot intake unavailable."});return;}
  await runWithWorkspace(ws,async()=>{
    try{
      await Application.create({...parsed.data,consentAt:new Date()});
    }catch(e){if((e as {code?:number}).code!==11000)throw e;}
  });
  res.status(202).json({success:true});
});

router.get("/manage",admin,safe(async(_req,res)=>{
  const [applications,feedback]=await Promise.all([
    Application.find().sort({createdAt:-1}).lean(),Feedback.find().sort({updatedAt:-1}).lean()
  ]);
  const users=await User.find({$or:[{pilotApplication:{$in:applications.map(a=>a._id)}},
    {_id:{$in:feedback.filter(f=>f.contact).map(f=>f.author)}}]}).select("name email +pilotApplication +companyReview").lean();
  const offices=await Listing.find({owner:{$in:users.filter(u=>u.pilotApplication).map(u=>u._id)}}).select("owner status title").lean();
  const people=new Map(users.map(u=>[String(u._id),u]));
  const joined=new Map(users.map(u=>[String(u.pilotApplication),u]));
  res.json({applications:applications.map(a=>{
    const u=joined.get(String(a._id));
    return {...a,state:u?"Joined":a.state==="Invited"&&a.expires&&a.expires<=new Date()?"Expired":a.state,
      review:u?.companyReview?.state,properties:u?offices.filter(l=>String(l.owner)===String(u._id)).map(l=>({title:l.title,status:l.status})):[]};
  }),feedback:feedback.map(({author,participant,contact,...f})=>({...f,pilot:!!participant,
    contactEmail:contact?people.get(String(author))?.email:undefined}))});
}));

router.post("/decision",admin,safe(async(req,res)=>{
  const parsed=z.object({id,version:z.number().int().nonnegative(),action:z.enum(["Invite","Decline"]),checked:z.boolean()}).strict().safeParse(req.body);
  if(!parsed.success||(!parsed.data.checked&&parsed.data.action==="Invite")){
    res.status(400).json({message:"Verify contact details and authority before inviting."});return;
  }
  const input=parsed.data;
  const token=randomBytes(32).toString("hex");
  const expiresAt=new Date(Date.now()+86400000);
  await mongoose.connection.transaction(async session=>{
    const a=await Application.findOne({_id:input.id,__v:input.version}).session(session);
    if(!a||a.state==="Declined"||await User.exists({pilotApplication:a._id}).session(session))
      throw new Conflict("Request no longer available.");
    a.set({reviewedBy:req.user!.id,reviewedAt:new Date()});
    if(a.invite){
      const old=await Invitation.findById(a.invite).session(session);
      if(old?.acceptedAt)throw new Conflict("Invitation already accepted.");
      if(old)await Invitation.updateOne({_id:a.invite},{$set:{expiresAt:new Date()}}).session(session);
    }
    if(input.action==="Decline"){a.state="Declined";await a.save({session});return;}
    if(await runWithoutWorkspace(()=>User.exists({email:a.email}).session(session).exec())||
       await Invitation.exists({email:a.email,acceptedAt:null,expiresAt:{$gt:new Date()}}).session(session))
      throw new Conflict("An account or another active invitation exists. Check Users & access.");
    let client;
    if(a.role==="Tenant"){
      client=await Client.findOne({email:a.email}).session(session);
      if(client && (!a.invite||client.tenantUser||client.status==="Inactive"||client.company!==a.company))
        throw new Conflict("Existing client record. Review the CRM before inviting.");
      if(!client)client=await new Client({name:a.name,email:a.email,phone:a.phone,company:a.company,status:"Active"}).save({session});
    }
    const invite=await new Invitation({email:a.email,role:a.role,client:client?._id,invitedBy:req.user!.id,
      tokenHash:createHash("sha256").update(token).digest("hex"),expiresAt}).save({session});
    a.set({state:"Invited",invite:invite._id,expires:expiresAt});
    await a.save({session});
  });
  res.json(input.action==="Invite"?{token,expiresAt}:{success:true});
}));

router.get("/office",requireRoles("Landlord"),safe(async(req,res)=>{
  const u=await User.findById(req.user!.id).select("+pilotApplication");
  const a=u?.pilotApplication?await Application.findById(u.pilotApplication).select("city office").lean():null;
  res.json({data:a?.office?{...a.office,city:a.city}:null});
}));
router.post("/feedback",requireRoles("Tenant"),safe(async(req,res)=>{
  const parsed=z.object({topic:z.enum(["Search","Enquiry","Negotiation","Visit","Overall"]),
    rating:z.number().int().min(1).max(5),comment:z.string().trim().min(5).max(1000),contact:z.boolean()}).strict().safeParse(req.body);
  if(!parsed.success){res.status(400).json({message:"Choose a rating and enter 5–1000 characters."});return;}
  const author=req.user!.id;
  const u=await User.findById(author).select("+pilotApplication");
  const filter={author,topic:parsed.data.topic};
  await Feedback.findOneAndUpdate(filter,{$set:{...parsed.data,participant:u?.pilotApplication,state:"New"},
    $unset:{handledBy:1,handledAt:1},$inc:{__v:1}},{upsert:true});
  res.json({success:true});
}));
router.get("/feedback",requireRoles("Tenant"),safe(async(req,res)=>{
  res.json({data:await Feedback.find({author:req.user!.id}).select("topic rating comment contact state updatedAt").lean()});
}));
router.post("/triage",admin,safe(async(req,res)=>{
  const parsed=z.object({id,version:z.number().int().nonnegative(),state:z.enum(["Reviewing","Resolved"])}).strict().safeParse(req.body);
  if(!parsed.success){res.sendStatus(400);return;}
  const {id:key,version,state}=parsed.data;
  const r=await Feedback.updateOne({_id:key,__v:version},{$set:{state,handledBy:req.user!.id,handledAt:new Date()},$inc:{__v:1}});
  if(!r.modifiedCount)throw new Conflict("Feedback changed. Refresh before reviewing.");
  res.json({success:true});
}));
export default router;
