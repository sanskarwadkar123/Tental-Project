import type { RequestHandler } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "./user.model";
import { registerSchema } from "./user.validation";
import Workspace from "../workspaces/workspace.model";
import Client from "../clients/client.model";
import { runWithWorkspace } from "../workspaces/workspace-context";

const signup = registerSchema.extend({
  company: z.string().trim().min(2).max(150),
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/, "Enter a valid phone number with 8 to 15 digits."),
}).strict();

export const createCustomer: RequestHandler = async (req,res,next) => {
  try {
    const parsed = signup.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({message:parsed.error.issues[0].message});
      return;
    }
    const {name,email,password,company,phone} = parsed.data;
    if (Buffer.byteLength(password)>72) {
      res.status(400).json({message:"Please use a password of up to 72 bytes."});
      return;
    }
    const workspaceId = process.env.CUSTOMER_WORKSPACE_ID;
    if (!workspaceId || !await Workspace.exists({_id:workspaceId,status:"Active"})) {
      res.status(503).json({message:"Registration is temporarily unavailable."});
      return;
    }
    const passwordHash = await bcrypt.hash(password,12);
    await runWithWorkspace(workspaceId, () => mongoose.connection.transaction(async session => {
      const customer = new User({name,email,passwordHash,role:"Tenant",marketplace:true,status:"Active"});
      await customer.save({session});
      await new Client({name,email,company,phone,tenantUser:customer._id,status:"Active"}).save({session});
    }));
    res.status(201).json({success:true});
  } catch(error) {
    if ((error as {code?:number}).code===11000) {
      res.status(409).json({message:"Unable to register these details. If you have an account, sign in."});
      return;
    }
    next(error);
  }
};
