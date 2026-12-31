import {Schema,model} from "mongoose";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
const oid=Schema.Types.ObjectId;
const application=new Schema({
  name:{type:String,required:true},email:{type:String,required:true},phone:String,
  company:String,city:String,role:{type:String,enum:["Tenant","Landlord"],required:true},
  office:{pin:{type:new Schema({lat:Number,lng:Number},{_id:false}),default:undefined},title:String,locality:String,area:Number,rent:Number},
  registration:String,campaign:String,availableFrom:String,
  request:{type:new Schema({locality:String,minArea:Number,maxRent:Number,visit:String},{_id:false}),default:undefined},
  consentAt:Date,reviewedBy:oid,reviewedAt:Date,invite:oid,expires:Date,
  state:{type:String,default:"New",enum:["New","Invited","Declined"]}
},{timestamps:true,optimisticConcurrency:true});
application.plugin(workspaceScopedPlugin);
application.index({workspaceId:1,email:1},{unique:true});
export const Application=model("PilotApplication",application);

const response=new Schema({
  author:{type:oid,required:true},participant:oid,topic:String,rating:Number,comment:String,
  contact:Boolean,handledBy:oid,handledAt:Date,
  state:{type:String,enum:["New","Reviewing","Resolved"],default:"New"}
},{timestamps:true,optimisticConcurrency:true});
response.plugin(workspaceScopedPlugin);
response.index({workspaceId:1,author:1,topic:1},{unique:true});
export const Feedback=model("PilotFeedback",response);
