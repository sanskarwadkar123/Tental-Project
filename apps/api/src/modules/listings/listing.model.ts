import { Schema, model } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";
const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  title: { type: String, required: true },
  city: { type: String, required: true },
  area: { type: Number, required: true },
  rent: { type: Number, required: true },
  status: { type: String, enum: ["Pending", "Approved", "Rejected", "Paused", "Leased", "Withdrawn"], default: "Pending" },
  pin: {type: new Schema({lat:{type:Number,required:true,min:-90,max:90},lng:{type:Number,required:true,min:-180,max:180}}, {_id:false}),default:undefined},
  locality: String, description: String, furnishing: String,
  photos: [{ image: Buffer, thumbnail: Buffer }],
  approvedRent: Number,
  savedBy: [Schema.Types.ObjectId],
  contacted: [Schema.Types.ObjectId],
  enquiries: [{ type: Schema.Types.ObjectId, ref: "User" }],
}, { timestamps: true });
schema.plugin(workspaceScopedPlugin);
schema.index({ workspaceId: 1, status: 1, createdAt: -1 });
schema.index({ workspaceId: 1, owner: 1 });
schema.index({workspaceId:1,enquiries:1,createdAt:-1});
schema.index({workspaceId:1,owner:1,createdAt:-1});
export const Listing = model("Listing", schema);
