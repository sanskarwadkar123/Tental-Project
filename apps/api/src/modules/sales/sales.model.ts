import {Schema,model} from "mongoose";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
export const stages=["Research","Contacted","Qualified","Viewing","Negotiating","Won","Lost"] as const;
export const kinds=["Owner","Leasing","Corporate"] as const;
const oid=Schema.Types.ObjectId;
const schema=new Schema({
  company:String,kind:{type:String,enum:kinds},city:String,locality:String,site:String,
  contact:String,source:String,evidence:String,key:{type:String,required:true},
  stage:{type:String,enum:stages,default:"Research"},assigned:oid,due:String,notes:String,
  need:{city:String,locality:String,minArea:Number,maxArea:Number,maxRent:Number},
  blocked:Boolean,
  outreach:[{permission:Boolean,days:Number,channel:String,target:String,body:String,action:String,at:Date,by:oid}],
  history:[{at:Date,by:oid,stage:String,note:String}]
},{timestamps:true,optimisticConcurrency:true});
schema.plugin(workspaceScopedPlugin);
schema.index({workspaceId:1,key:1},{unique:true});
schema.index({workspaceId:1,assigned:1,stage:1});
schema.index({workspaceId:1,due:1,assigned:1});
export const Lead=model("SalesLead",schema);

const broker=new Schema({name:String,contact:String,key:String},{timestamps:true});
broker.plugin(workspaceScopedPlugin);
broker.index({workspaceId:1,key:1},{unique:true});
export const Broker=model("SalesBroker",broker);
const referral=new Schema({lead:oid,broker:oid,fee:Number,reference:String,paidAt:Date,by:oid},{timestamps:true});
referral.plugin(workspaceScopedPlugin);
referral.index({workspaceId:1,lead:1},{unique:true});
referral.index({workspaceId:1,reference:1},{unique:true,partialFilterExpression:{reference:{$type:"string"}}});
export const Referral=model("BrokerReferral",referral);
export const indiaDay=(ms:number)=>new Date(ms+19800000).toISOString().slice(0,10);
