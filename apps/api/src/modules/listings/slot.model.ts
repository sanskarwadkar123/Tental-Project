import {Schema,model} from "mongoose";
import {workspaceScopedPlugin} from "../workspaces/workspace-context";
const oid = Schema.Types.ObjectId;
const schema = new Schema({
  listing: { type: oid, required: true },
  owner: { type: oid, required: true },
  start: { type: Date, required: true },
  state: { type: String, enum: ["Open","Scheduled","Completed","Cancelled"], default: "Open" },
  reserved: { type: Boolean, default: true },
  tenant: oid, consultant: oid, client: oid,
  rating: Number, feedback: String,
}, { timestamps: true });
schema.plugin(workspaceScopedPlugin);
// Fixed hourly slots allow database-level conflict checks across listings.
schema.index({workspaceId:1,owner:1,start:1},{unique:true,partialFilterExpression:{reserved:true}});
for (const person of ["consultant","tenant"]) {
  schema.index({workspaceId:1,[person]:1,start:1},{unique:true,partialFilterExpression:{state:"Scheduled"}});
}
schema.index({workspaceId:1,listing:1,tenant:1},{unique:true,partialFilterExpression:{state:"Scheduled"}});
schema.index({workspaceId:1,listing:1,state:1,start:1});
schema.index({workspaceId:1,state:1,start:1});
for(const person of ["tenant","owner","consultant"]){
  schema.index({workspaceId:1,[person]:1,state:1,start:1},{partialFilterExpression:{state:"Scheduled"}});
}
export const Slot = model("ListingVisit",schema);
