import proof,{verified} from "./proof";
import alerts,{notify,visitText} from "./notifications";
import instant from "./instant";
import Client from "../clients/client.model";
import {getCurrentWorkspaceId} from "../workspaces/workspace-context";
import chatRoutes, {Thread} from "./chat.routes";
import { Router, type Request, type Response, type RequestHandler } from "express";
import { Listing } from "./listing.model";
import {Types} from "mongoose";
import sharp from "sharp";
import multer from "multer";
import { z } from "zod";
import { requireRoles } from "../users/auth.middleware";
import visits, { Slot } from "./visits.routes";

import {entrancePin} from "./pin";
const submission = z.object({
  title: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  pin: entrancePin,
  locality: z.string().trim().max(100).optional(),
  description: z.string().trim().max(1500).optional(),
  furnishing: z.enum(["Furnished", "Semi-furnished", "Unfurnished", ""]).optional(),
  area: z.number().int().positive().max(100000000),
  rent: z.number().int().positive().max(10000000000),
}).strict();
const version = z.number().int().nonnegative();
const edit = submission.extend({ version });
const withdraw = z.object({ version, status:z.enum(["Paused","Leased","Withdrawn"]).optional() }).strict();
const decision = z.object({ version, status: z.enum(["Approved", "Rejected"]) }).strict();
const router = Router();
router.get("/analytics",requireRoles("Admin","Super Admin"),handle(async (_req,res)=>{
  if(!getCurrentWorkspaceId()){ res.sendStatus(403); return; }
  const since=new Date(Date.now()-30*86400000);
  const [inventory, visits, deals]=await Promise.all([
    Listing.aggregate([{$group:{_id:null,
      saves:{$sum:{$size:{$ifNull:["$savedBy",[]]}}},
      leads:{$sum:{$size:{$ifNull:["$enquiries",[]]}}},
      contacted:{$sum:{$size:{$setIntersection:[{$ifNull:["$contacted",[]]},{$ifNull:["$enquiries",[]]}]}}}
    }}]),
    Slot.aggregate([{$match:{start:{$gte:since,$lte:new Date()},state:"Completed"}},
      {$group:{_id:null,total:{$sum:1},rating:{$avg:"$rating"}}}]),
    Thread.aggregate([{$group:{_id:null,total:{$sum:1},agreements:{$sum:{$cond:[{$gt:["$agreed",0]},1,0]}}}}])
  ]);
  const i=inventory[0],v=visits[0],t=deals[0];
  res.json({data:{saves:i?.saves??0,leads:i?.leads??0,contacted:i?.contacted??0,
    visits:v?.total??0,rating:v?.rating??null,chats:t?.total??0,agreements:t?.agreements??0}});
}));
router.use("/alerts",alerts);
router.use("/instant",instant);
router.use("/visits", visits);
router.use("/chat", chatRoutes);
const fields = "title city area rent status createdAt __v pin locality furnishing description photos._id";

function handle(action: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => { action(req, res).catch(next); };
}
router.param("id", (_req, res, next, id) => {
  if (/^[a-f0-9]{24}$/i.test(id)) next();
  else res.status(400).json({ message: "Invalid listing ID." });
});

router.use("/:id/proof",proof);
const viewers = requireRoles("Admin", "Super Admin", "Tenant", "Landlord");
function visibility(req: Request) {
  const { role, id } = req.user!;
  return role === "Landlord" ? { owner: id } : role === "Tenant" ? { status: "Approved" as const } : {};
}

router.get(["/", "/:id"], viewers, handle(async (req, res) => {
  const { role, id } = req.user!;
  const scope = { ...visibility(req), ...(req.params.id ? { _id: req.params.id } : {}) };
  function send(rows: unknown[]) {
    if (req.params.id && !rows.length) {
      res.status(404).json({ message: "This property is unavailable." });
      return;
    }
    res.set("Cache-Control", "private, no-store").json({ data: req.params.id ? rows[0] : rows });
  }
  const query = Listing.find(scope).sort({ createdAt: -1 }).select(fields);
  if (role === "Tenant") {
    // Read at most the caller's membership, even on popular listings.
    const membership={$elemMatch:{$eq:new Types.ObjectId(id)}};
    const rows = await query.select({enquiries:membership,savedBy:membership}).lean();
    const reviews=await Slot.aggregate([{$match:{listing:{$in:rows.map(x=>x._id)},state:"Completed",rating:{$gte:1}}},
      {$group:{_id:"$listing",average:{$avg:"$rating"},count:{$sum:1}}}]);
    const ratings=new Map(reviews.map(x=>[String(x._id),{average:x.average,count:x.count}]));
    send(rows.map(({ enquiries, savedBy, ...row }) => ({
      ...row, reviews:ratings.get(String(row._id)), saved: !!savedBy?.some(value => String(value) === id), enquired: !!enquiries?.some(value => String(value) === id),
    })));
    return;
  }
  if (role !== "Landlord") {
    query.select("owner enquiries").populate("owner enquiries", "name email");
  }
  send(await query.lean());
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 4 * 1024 * 1024, fields: 1, fieldSize: 16 },
}).single("photo");

router.param("photo", (_req, res, next, value) => {
  if (/^[a-f0-9]{24}$/i.test(value)) next();
  else res.status(400).json({ message: "Invalid photo ID." });
});

router.get("/:id/photos/:photo", viewers, handle(async (req, res) => {
  const listing = await Listing.findOne({
    ...visibility(req), _id: req.params.id, "photos._id": req.params.photo,
  }).select("photos.$");
  const photo = listing?.photos[0];
  const bytes = req.query.size === "small" ? photo?.thumbnail : photo?.image;
  if (!bytes) {
    res.status(404).json({ message: "Photo unavailable." });
    return;
  }
  res.set("Cache-Control", "private, no-store").type("image/jpeg").send(bytes);
}));

// Keep the image and its review state in one atomic update. Eight bounded
// images plus thumbnails fit within the MongoDB document size limit.
router.post("/:id/photos", requireRoles("Landlord"), upload, handle(async (req, res) => {
  const file = req.file;
  const revision = z.coerce.number().int().nonnegative().safeParse(req.body?.version);
  if (!revision.success || !file || !["image/jpeg","image/png","image/webp"].includes(file.mimetype)) {
    res.status(400).json({ message: "Select a JPEG, PNG or WebP image." });
    return;
  }
  const filter = { _id: req.params.id, owner: req.user!.id, __v: revision.data,
    status: { $ne: "Withdrawn" as const }, "photos.7": { $exists: false } };
  if (!await Listing.exists(filter)) {
    res.status(409).json({ message: "Listing changed, unavailable or already has eight photos. Refresh the page." });
    return;
  }
  let image: Buffer, thumbnail: Buffer;
  try {
    const source = sharp(file.buffer, { limitInputPixels: 25000000, failOn: "warning" });
    const meta = await source.metadata();
    if (!["jpeg","png","webp"].includes(meta.format) || "image/"+meta.format !== file.mimetype || (meta.pages || 1) > 1) {
      throw new Error("Unsupported format");
    }
    image = await source.rotate().resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer();
    thumbnail = await sharp(image).resize(480, 300, { withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
    if (image.length + thumbnail.length > 1600000) throw new Error("Image too large");
  } catch {
    res.status(400).json({ message: "Use a valid still image up to 25 megapixels. Try a smaller photo." });
    return;
  }
  const result = await Listing.updateOne(filter, {
    $push: { photos: { image, thumbnail } }, $set: { status: "Pending" }, $inc: { __v: 1 },
  });
  if (!result.matchedCount) {
    res.status(409).json({ message: "Listing changed. Refresh and try again." });
    return;
  }
  res.status(201).json({ version: revision.data + 1 });
}));

router.delete("/:id/photos/:photo", requireRoles("Landlord"), handle(async (req, res) => {
  const parsed = withdraw.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Refresh the page before removing photos." });
    return;
  }
  const result = await Listing.updateOne({
    _id: req.params.id, owner: req.user!.id, __v: parsed.data.version,
    status: { $ne: "Withdrawn" }, "photos._id": req.params.photo,
  }, { $pull: { photos: { _id: req.params.photo } }, $set: { status: "Pending" }, $inc: { __v: 1 } });
  if (!result.matchedCount) {
    res.status(409).json({ message: "Photo unavailable or listing changed. Refresh and try again." });
    return;
  }
  res.json({ success: true });
}));

router.post("/", requireRoles("Landlord"), handle(async (req, res) => {
  const parsed = submission.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues.some(i=>i.path[0]==="pin")?"Select the exact office entrance on the map.":"Check the property name, city, area and monthly rent." });
    return;
  }
  const listing = await Listing.create({ ...parsed.data, owner: req.user!.id });
  res.status(201).json({ id: listing.id });
}));

// A stale review must never publish details the admin has not seen.
router.put("/:id", requireRoles("Landlord"), handle(async (req, res) => {
  const parsed = edit.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.issues.some(i=>i.path[0]==="pin")?"Select the exact office entrance on the map.":"Check the listing details and reload if necessary." });
    return;
  }
  const { version, ...details } = parsed.data;
  const previous=await Listing.findOne({_id:req.params.id,owner:req.user!.id,__v:version,status:"Approved"})
    .select("rent").lean();
  const result = await Listing.updateOne(
    { _id: req.params.id, owner: req.user!.id, __v: version, status: { $ne: "Withdrawn" } },
    { $set: { ...details, ...(previous?{approvedRent:previous.rent}:{}), status: "Pending" }, $inc: { __v: 1 } },
  );
  if (!result.matchedCount) {
    res.status(409).json({ message: "Listing changed or unavailable. Refresh before editing." });
    return;
  }
  res.json({ success: true });
}));

router.post("/:id/withdraw", requireRoles("Landlord"), handle(async (req, res) => {
  const parsed = withdraw.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Refresh before withdrawing this listing." });
    return;
  }
  const result = await Listing.updateOne(
    { _id: req.params.id, owner: req.user!.id, __v: parsed.data.version, status: { $ne: "Withdrawn" } },
    { $set: { status: parsed.data.status??"Withdrawn" }, $inc: { __v: 1 } },
  );
  if (!result.matchedCount) {
    res.status(409).json({ message: "Listing changed or unavailable. Refresh before withdrawing." });
    return;
  }
  const cancelled=await Slot.find({listing:req.params.id,state:"Scheduled"}).lean();
  await Slot.updateMany({listing:req.params.id,state:{$in:["Open","Scheduled"]}},
    {$set:{state:"Cancelled",reserved:false}});
  for(const slot of cancelled)await notify([slot.owner,slot.tenant,slot.consultant],visitText("Visit cancelled · office unavailable",slot.start),true);
  res.json({ success: true });
}));

router.patch("/:id", requireRoles("Admin", "Super Admin"), handle(async (req, res) => {
  const parsed = decision.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Choose approve or reject." });
    return;
  }
  if(parsed.data.status==="Approved"){
    const pending=await Listing.findOne({_id:req.params.id,status:"Pending",__v:parsed.data.version}).select("pin").lean();
    if(!pending||!entrancePin.safeParse(pending.pin).success){
      res.status(409).json({message:"Check the revision and require the landlord to provide an exact entrance pin before approval."});return;
    }
  }
  if(parsed.data.status==="Approved" && !await verified(String(req.params.id),parsed.data.version)){
    res.status(409).json({message:"Approve landlord identity and current ownership proof before publishing."});return;
  }
  const approved=parsed.data.status==="Approved" ? await Listing.findOne({_id:req.params.id,status:"Pending",__v:parsed.data.version})
    .select("approvedRent rent savedBy title").lean() : null;
  const result = await Listing.updateOne({ _id: req.params.id, status: "Pending", __v: parsed.data.version }, { $set: {status: parsed.data.status,...(approved?{approvedRent:approved.rent}:{})}, $inc: {__v: 1} });
  if (!result.matchedCount) {
    res.status(409).json({ message: "The listing changed. Review the latest details. Refresh the page." });
    return;
  }
  if(approved?.approvedRent && approved.rent<approved.approvedRent && approved.savedBy.length){
    await notify(approved.savedBy,"Price drop · "+approved.title+" · ₹"+approved.rent.toLocaleString("en-IN")+"/month",false,"/listings/"+approved._id);
  }
  res.json({ success: true });
}));

router.post("/:id/enquiries", requireRoles("Tenant"), handle(async (req, res) => {
  const result = await Listing.updateOne(
    { _id: req.params.id, status: "Approved" },
    { $addToSet: { enquiries: req.user!.id } },
    { timestamps:false },
  );
  if (!result.matchedCount) {
    res.status(404).json({ message: "This listing is unavailable." });
    return;
  }
  if(result.modifiedCount){
    const office=await Listing.findById(req.params.id).select("owner title");
    const client=await Client.findOne({tenantUser:req.user!.id}).select("assignedConsultant");
    if(office)await notify([req.user!.id,office.owner,client?.assignedConsultant],"New enquiry · "+office.title,true);
  }
  res.json({ success: true });
}));
router.put("/:id/saved", requireRoles("Tenant"), handle(async (req,res)=>{
  const parsed=z.object({saved:z.boolean()}).strict().safeParse(req.body);
  if(!parsed.success){res.status(400).json({message:"Choose save or remove."});return;}
  const result=await Listing.updateOne({_id:req.params.id,status:"Approved"},
    parsed.data.saved ? {$addToSet:{savedBy:req.user!.id}} : {$pull:{savedBy:req.user!.id}});
  if(!result.matchedCount){res.status(404).json({message:"Listing unavailable."});return;}
  res.json({success:true});
}));
export default router;
