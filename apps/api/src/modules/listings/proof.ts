import {Router,type RequestHandler} from "express";
import {Schema,model} from "mongoose";
import {createHash,createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import sharp from "sharp";
import multer from "multer";
import {z} from "zod";
import {Listing} from "./listing.model";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
import {requireRoles} from "../users/auth.middleware";
import {env} from "../../config/env";

const schema=new Schema({
  subject:{type:String,required:true},state:{type:String,enum:["Pending","Approved","Rejected"],required:true},
  inPerson:Boolean,reviewRef:String,file:{type:Buffer,select:false},reason:String,reviewer:Schema.Types.ObjectId,expires:Date
},{timestamps:true,optimisticConcurrency:true});
schema.plugin(workspaceScopedPlugin);
schema.index({workspaceId:1,subject:1},{unique:true});
schema.index({expires:1},{expireAfterSeconds:0});
const Proof=model("OfficeProof",schema);
function fileKey(){
  const hex=process.env.KYC_FILE_KEY;
  if(hex && /^[a-f0-9]{64}$/i.test(hex))return Buffer.from(hex,"hex");
  if(env.nodeEnv==="production" || process.env.VERCEL)throw Error("Proof encryption unavailable");
  return createHash("sha256").update("local-test-"+env.jwtSecret).digest();
}
export async function subjects(id:string,owner?:string,version?:number){
  if(!/^[a-f0-9]{24}$/.test(id))return;
  const l=await Listing.findOne({_id:id,...(version!==undefined?{__v:version}:{}),...(owner?{owner}:{})}).select("owner title city locality pin area").lean();
  if(!l)return;
  return proofKeys(l,id);
}
export function proofKeys(l:{owner:unknown;title:string;city:string;locality?:string|null;pin?:{lat:number;lng:number}|null;area:number},id:string){
  const fingerprint=createHash("sha256").update(JSON.stringify([l.title,l.city,l.locality,l.pin?.lat,l.pin?.lng,l.area])).digest("hex");
  return {identity:"identity/"+l.owner,ownership:"ownership/"+l.owner+"/"+id+"/"+fingerprint};
}
export async function approvedSubjects(keys:string[]){
  return new Set(await Proof.distinct("subject",{subject:{$in:keys},state:"Approved",$or:[{expires:null},{expires:{$gt:new Date()}}]}));
}
export async function verified(id:string,version:number){
  const keys=await subjects(id,undefined,version);
  if(!keys)return false;
  const rows=await Proof.find({subject:{$in:Object.values(keys)},state:"Approved"}).select("subject").lean();
  return Object.values(keys).every(k=>rows.some(row=>row.subject===k));
}
function safe(fn:RequestHandler):RequestHandler{
  return (req,res,next)=>{Promise.resolve(fn(req,res,next)).catch(next);};
}
const router=Router({mergeParams:true});
const upload=multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:3*1024*1024,fields:0}}).single("file");
router.use(requireRoles("Landlord","Admin","Super Admin"),safe(async(req,res,next)=>{
  const keys=await subjects(String(req.params.id),req.user!.role==="Landlord"?req.user!.id:undefined);
  if(!keys){res.status(404).json({message:"Proof unavailable."});return;}
  res.locals.keys=keys;
  next();
}));
router.get("/",safe(async(_req,res)=>{
  const data:Record<string,unknown>={};
  for(const [kind,subject] of Object.entries(res.locals.keys)){
    const row=await Proof.findOne({subject:String(subject)}).select("state reason __v expires inPerson").lean();
    data[kind]=row??{state:"Missing"};
  }
  res.json({data});
}));
router.param("kind",(_req,res,next,kind)=>{
  if(kind!=="identity"&&kind!=="ownership"){res.status(404).json({message:"Proof unavailable."});return;}
  res.locals.subject=res.locals.keys[kind];next();
});
router.post("/:kind",requireRoles("Landlord"),upload,safe(async(req,res)=>{
  const subject=res.locals.subject;
  const existing=await Proof.findOne({subject});
  if(existing && existing.state!=="Rejected" && (!existing.expires||existing.expires>new Date())){
    res.status(409).json({message:"Already submitted. Refresh the review."});return;
  }
  if(req.is("application/json")&&req.body?.inPerson===true){
    const row=existing??new Proof({subject});
    row.set({state:"Pending",inPerson:true,file:undefined,reason:undefined,reviewer:undefined,
      reviewRef:undefined,expires:new Date(Date.now()+7*86400000)});
    await row.save();
    res.json({success:true});return;
  }
  let image:Buffer;
  try{
    if(!req.file)throw Error();
    const input=sharp(req.file.buffer,{limitInputPixels:24000000});
    const meta=await input.metadata();
    if(!["png","jpeg"].includes(meta.format)||!meta.width||!meta.height||Math.min(meta.width,meta.height)<300)throw Error();
    image=await input.rotate().resize(2200,2200,{fit:"inside",withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
  }catch{res.status(400).json({message:"Use a clear JPG or PNG, at least 300 pixels on each side."});return;}
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",fileKey(),iv);
  cipher.setAAD(Buffer.from(req.user!.workspaceId+":"+subject));
  const body=Buffer.concat([cipher.update(image),cipher.final()]);
  const row=existing??new Proof({subject});
  row.set({state:"Pending",inPerson:false,reviewRef:undefined,reason:undefined,reviewer:undefined,expires:new Date(Date.now()+7*86400000),
    file:Buffer.concat([iv,cipher.getAuthTag(),body])});
  await row.save();
  res.json({success:true});
}));
router.get("/:kind",requireRoles("Admin","Super Admin"),safe(async(req,res)=>{
  const row=await Proof.findOne({subject:res.locals.subject,state:"Pending",expires:{$gt:new Date()}}).select("+file");
  if(!row?.file){res.status(404).json({message:"Proof unavailable."});return;}
  const f=row.file,dec=createDecipheriv("aes-256-gcm",fileKey(),f.subarray(0,12));
  dec.setAAD(Buffer.from(req.user!.workspaceId+":"+row.subject));
  dec.setAuthTag(f.subarray(12,28));
  res.type("image/jpeg").send(Buffer.concat([dec.update(f.subarray(28)),dec.final()]));
}));
router.patch("/:kind",requireRoles("Admin","Super Admin"),safe(async(req,res)=>{
  const parsed=z.object({id:z.string().regex(/^[a-f0-9]{24}$/),version:z.number().int().nonnegative(),
    reviewRef:z.string().trim().regex(/^RV-[A-Za-z0-9-]{4,30}$/).optional(),state:z.enum(["Approved","Rejected"]),reason:z.string().trim().max(180)}).strict().safeParse(req.body);
  if(!parsed.success || (parsed.data.state==="Rejected"&&!parsed.data.reason)){
    res.status(400).json({message:"Provide a reason for rejection."});return;
  }
  const {id,state,version,reason,reviewRef}=parsed.data;
  const mode=state==="Approved" ? {inPerson:reviewRef?true:{$ne:true}} : {};
  const result=await Proof.updateOne({...mode,_id:id,subject:res.locals.subject,state:"Pending",__v:version,expires:{$gt:new Date()}},
    {$set:{state,reviewRef,reason:state==="Rejected"?reason:"",reviewer:req.user!.id},$unset:{file:1,expires:1},$inc:{__v:1}});
  if(!result.modifiedCount){res.status(409).json({message:"Review changed or expired."});return;}
  res.json({success:true});
}));
export default router;
