import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type UserRole =
  | "Super Admin"
  | "Admin"
  | "Manager"
  | "Consultant"
  | "Analyst"
  | "Landlord"
  | "Tenant";

export type UserStatus = "Active" | "Inactive";

export interface IUser {
  name: string;
  email: string;
  pilotApplication?: Types.ObjectId;
  marketplace?: boolean;
  companyReview?: {company:string;registration:string;phone:string;state:string;reviewer?:Types.ObjectId;reviewedAt?:Date;note?:string};
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  workspaceId: Types.ObjectId;
  customerProfile?:{displayName:string;city:string;locality:string;minArea:number;maxRent:number;furnishing:string};
  emailVerifiedAt?: Date;
  emailVerificationOtpHash?: string;
  emailVerificationOtpExpiresAt?: Date;
  emailVerificationOtpAttempts?: number;
  emailVerificationOtpLastSentAt?: Date;
  alertsReadAt?: Date;
  lastLoginAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  passwordResetOtpHash?: string;
  passwordResetOtpExpiresAt?: Date;
  passwordResetOtpAttempts?: number;
  passwordResetOtpLastSentAt?: Date;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
    },
    companyReview: {
      type:new Schema({
        company:String,registration:String,phone:String,
        state:{type:String,enum:["Pending","Approved","Rejected"],required:true},
        reviewer:{type:Schema.Types.ObjectId,ref:"User"}, reviewedAt:Date, note:String,
      },{_id:false}), select:false
    },
    pilotApplication:{type:Schema.Types.ObjectId,immutable:true,select:false},
    marketplace: {type:Boolean, immutable:true},
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: [
        "Super Admin",
        "Admin",
        "Manager",
        "Consultant",
        "Analyst",
        "Landlord",
        "Tenant",
      ],
      required: true,
      default: "Tenant",
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    customerProfile:{type:new Schema({displayName:String,city:String,locality:String,minArea:Number,maxRent:Number,furnishing:String},{_id:false}),select:false,default:undefined},
    emailVerifiedAt: { type: Date },
    emailVerificationOtpHash: { type: String, select: false },
    emailVerificationOtpExpiresAt: { type: Date, select: false },
    emailVerificationOtpAttempts: { type: Number, select: false, default: 0 },
    emailVerificationOtpLastSentAt: { type: Date, select: false },
    alertsReadAt:{type:Date,select:false},
    lastLoginAt: {
      type: Date,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    passwordResetOtpHash: {
      type: String,
      select: false,
    },
    passwordResetOtpExpiresAt: {
      type: Date,
      select: false,
    },
    passwordResetOtpAttempts: {
      type: Number,
      select: false,
      default: 0,
    },
    passwordResetOtpLastSentAt: {
      type: Date,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.plugin(workspaceScopedPlugin);

const User = models.User || model<IUser>("User", userSchema);

export default User;
