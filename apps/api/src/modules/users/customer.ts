import type {RequestHandler} from "express";
import {createHmac,randomInt,randomUUID} from "node:crypto";
import {z} from "zod";
import bcrypt from "bcryptjs";
import mongoose,{Schema} from "mongoose";
import User from "./user.model";
import {registerSchema,passwordSchema} from "./user.validation";
import Workspace from "../workspaces/workspace.model";
import Client from "../clients/client.model";
import {runWithWorkspace} from "../workspaces/workspace-context";
import {sendAccountCode} from "./password-reset.mailer";
import {env} from "../../config/env";

const challengeSchema=new Schema({
  _id:String, digest:String, nonce:String, attempts:Number, nextSend:Date,
  expires:{type:Date,expires:0}
},{versionKey:false});
const Challenge=mongoose.models.AccountCode||mongoose.model("AccountCode",challengeSchema);
const contact=z.object({
  company:z.string().trim().min(2).max(150),
  phone:z.string().trim().regex(/^\+?[0-9]{8,15}$/,"Enter a phone number with 8 to 15 digits."),
  registration:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9/-]{5,31}$/,"Enter a valid business registration number.").optional(),
});
const otp=z.string().regex(/^\d{6}$/);
const signup=registerSchema.merge(contact).extend({otp}).strict();
const target=z.object({email:registerSchema.shape.email,purpose:z.enum(["customer","landlord","existing"])}).strict();
function digest(id:string,nonce:string,code:string){
  return createHmac("sha256",env.jwtSecret).update(JSON.stringify(["ricozz-account",id,nonce,code])).digest("hex");
}

export const issueCode:RequestHandler=async(req,res,next)=>{
  try{
    const input=target.safeParse(req.body);
    if(!input.success){res.status(400).json({message:"Check your email address."});return;}
    const {email,purpose}=input.data;
    const _id=purpose+":"+email;
    const code=randomInt(1000000).toString().padStart(6,"0");
    const nonce=randomUUID();
    try{
      await Challenge.findOneAndUpdate({_id,nextSend:{$lte:new Date()}},{
        $set:{nonce,digest:digest(_id,nonce,code),attempts:0,nextSend:new Date(Date.now()+60000),expires:new Date(Date.now()+600000)}
      },{upsert:true});
    }catch(e){
      if((e as {code?:number}).code!==11000)throw e;
      res.status(429).json({message:"Wait 60 seconds before requesting a new code."});return;
    }
    try{
      await sendAccountCode(email,code);
    }catch{
      await Challenge.updateOne({_id,nonce},{$unset:{digest:1}});
      res.status(503).json({message:"Email delivery unavailable. Ask Ricozz for an invitation or try again later."});return;
    }
    res.json({success:true});
  }catch(e){next(e);}
};

async function consume(id:string,code:string){
  const active={_id:id,expires:{$gt:new Date()},attempts:{$lt:5},digest:{$exists:true}};
  const item=await Challenge.findOneAndUpdate(active,{$inc:{attempts:1}},{returnDocument: "after"});
  if(!item)return false;
  const used=await Challenge.deleteOne({_id:id,nonce:item.nonce,expires:{$gt:new Date()},digest:digest(id,item.nonce,code)});
  return used.deletedCount===1;
}
const invalid="Invalid or expired code. Request a new code after five failed attempts.";

export function createAccount(landlord:boolean):RequestHandler{
  return async(req,res,next)=>{
    try{
      const parsed=signup.safeParse(req.body);
      if(!parsed.success){res.status(400).json({message:parsed.error.issues[0].message});return;}
      const {name,email,password,company,phone,registration,otp:code}=parsed.data;
      if(landlord&&!registration){res.status(400).json({message:"Business registration number required for landlord review."});return;}
      if(Buffer.byteLength(password)>72){res.status(400).json({message:"Password must fit in 72 bytes."});return;}
      const workspaceId=process.env.CUSTOMER_WORKSPACE_ID;
      if(!workspaceId||!await Workspace.exists({_id:workspaceId,status:"Active"})){
        res.status(503).json({message:"Registration temporarily unavailable."});return;
      }
      if(!await consume((landlord?"landlord:":"customer:")+email,code)){
        res.status(400).json({message:invalid});return;
      }
      const passwordHash=await bcrypt.hash(password,12);
      await runWithWorkspace(workspaceId,()=>mongoose.connection.transaction(async session=>{
        const user=new User({name,email,passwordHash,role:landlord?"Landlord":"Tenant",marketplace:true,
          status:"Active",emailVerifiedAt:new Date(),companyReview:registration?{company,phone,registration,state:"Pending"}:undefined});
        await user.save({session});
        if(!landlord)await new Client({name,email,company,phone,tenantUser:user._id,status:"Active"}).save({session});
      }));
      res.status(201).json({success:true});
    }catch(e){
      if((e as {code?:number}).code===11000){res.status(409).json({message:"Account already registered. Sign in instead."});return;}
      next(e);
    }
  };
}

export const account:RequestHandler=async(req,res,next)=>{
  try{
    const id=req.user!.id;
    const user=await User.findById(id).select("email emailVerifiedAt +companyReview");
    if(!user){res.sendStatus(401);return;}
    res.set("Cache-Control","no-store");
    if(req.method==="GET"){
      res.json({verified:!!user.emailVerifiedAt,review:user.companyReview});return;
    }
    if(req.path==="/account/verify"){
      const code=otp.safeParse(req.body?.otp);
      if(!code.success||!await consume("existing:"+user.email,code.data)){res.status(400).json({message:invalid});return;}
      await User.updateOne({_id:id},{$set:{emailVerifiedAt:new Date()}});
    }else{
      const input=contact.required().strict().safeParse(req.body);
      if(!user.emailVerifiedAt||!input.success||!["Tenant","Landlord"].includes(req.user!.role)){
        res.status(400).json({message:"Verify email and check company, phone and registration number."});return;
      }
      const updated=await User.updateOne({_id:id,"companyReview.state":{$nin:["Pending","Approved"]}},
        {$set:{companyReview:{...input.data,state:"Pending"}}});
      if(!updated.matchedCount){res.status(409).json({message:"Already submitted."});return;}
    }
    res.json({success:true});
  }catch(e){next(e);}
};

export const review:RequestHandler=async(req,res,next)=>{
  try{
    if(req.method==="GET"){
      const data=await User.find({"companyReview.state":"Pending",emailVerifiedAt:{$ne:null},status:"Active"})
        .select("name email role +companyReview").sort({updatedAt:1}).limit(100);
      res.set("Cache-Control","no-store").json({data});return;
    }
    const input=z.object({id:z.string().regex(/^[a-f0-9]{24}$/),state:z.enum(["Approved","Rejected"]),
      registration:z.string(),note:z.string().trim().min(3).max(240)}).strict().safeParse(req.body);
    if(!input.success||input.data.id===req.user!.id){res.status(400).json({message:"Check the decision and review note."});return;}
    const {id,state,note,registration}=input.data;
    const result=await User.updateOne({_id:id,status:"Active",emailVerifiedAt:{$ne:null},"companyReview.state":"Pending","companyReview.registration":registration},
      {$set:{"companyReview.state":state,"companyReview.note":note,"companyReview.reviewer":req.user!.id,"companyReview.reviewedAt":new Date()}});
    if(!result.matchedCount){res.status(409).json({message:"Review changed. Reload before deciding."});return;}
    res.json({success:true});
  }catch(e){next(e);}
};

export const changePassword:RequestHandler=async(req,res,next)=>{
  try{
    const input=z.object({current:z.string().min(1).max(128),password:passwordSchema}).strict().safeParse(req.body);
    if(!input.success||Buffer.byteLength(input.data.password)>72){
      res.status(400).json({message:"Use 12–72 bytes with uppercase, lowercase, number and symbol."});return;
    }
    const {current,password}=input.data;
    const user=await User.findById(req.user!.id).select("+passwordHash +tokenVersion");
    if(!user||!await bcrypt.compare(current,user.passwordHash)||await bcrypt.compare(password,user.passwordHash)){
      res.status(400).json({message:"Check your current password and choose a different new password."});return;
    }
    const updated=await User.updateOne({_id:user.id,passwordHash:user.passwordHash},{
      $set:{passwordHash:await bcrypt.hash(password,12)},$inc:{tokenVersion:1},
      $unset:{passwordResetTokenHash:1,passwordResetExpiresAt:1,passwordResetOtpHash:1,passwordResetOtpExpiresAt:1}
    });
    if(!updated.matchedCount){res.sendStatus(409);return;}
    res.json({success:true});
  }catch(e){next(e);}
};
