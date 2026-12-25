import {Router,type RequestHandler} from "express";
import mongoose,{Schema,model} from "mongoose";
import {z} from "zod";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
import {requireRoles} from "../users/auth.middleware";
import User from "../users/user.model";
import {Listing} from "../listings/listing.model";
import {Pipeline} from "../listings/visits.routes";
import Requirement from "../requirements/requirement.model";
import Engagement from "../engagements/engagement.model";

const stages=["Research","Contacted","Qualified","Viewing","Negotiating","Won","Lost"] as const;
const kinds=["Owner","Leasing","Corporate"] as const;
const oid=Schema.Types.ObjectId;
const schema=new Schema({
  company:String,kind:{type:String,enum:kinds},city:String,locality:String,site:String,
  contact:String,source:String,evidence:String,key:{type:String,required:true},
  stage:{type:String,enum:stages,default:"Research"},assigned:oid,due:String,notes:String,
  need:{city:String,locality:String,minArea:Number,maxArea:Number,maxRent:Number},
  history:[{at:Date,by:oid,stage:String,note:String}]
},{timestamps:true,optimisticConcurrency:true});
schema.plugin(workspaceScopedPlugin);
schema.index({workspaceId:1,key:1},{unique:true});
schema.index({workspaceId:1,assigned:1,stage:1});
const Lead=model("SalesLead",schema);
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
  const inventory=await Listing.find({status:"Approved"}).select("title locality city area rent").lean();
  const revenue=staff?undefined:await Pipeline.find({closed:{$exists:true}}).select("closed rent commission payments.amount payments.at").lean();
  res.json({leads,team,requirements,inventory,revenue});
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
  lead.stage=v.stage;lead.due=v.due;lead.notes=v.notes;
  lead.history.push({at:new Date(),by:me.id,stage:v.stage,note:v.notes});
  await lead.save();
  res.json({success:true});
}));
export default router;
