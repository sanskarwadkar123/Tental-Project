import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "../../config/env";
import {Application} from "../listings/pilot.model";
import Client from "../clients/client.model";
import User, { type UserRole } from "./user.model";
import Invitation from "./invitation.model";
import {
  LEGACY_WORKSPACE_ID,
  runWithWorkspace,
  runWithoutWorkspace,
} from "../workspaces/workspace-context";

// ============================================
// CREATE INVITATION
// ============================================

interface CreateInvitationInput {
  email: string;
  role: UserRole;
  clientId?: string;
  invitedBy: string;
}

export async function createInvitation(input: CreateInvitationInput) {
  const client = input.role === "Tenant" && input.clientId
    ? await Client.findById(input.clientId)
    : null;

  if (input.role === "Tenant" && !client) throw new Error("Client not found.");
  if (input.role !== "Tenant" && input.clientId) throw new Error("Only Tenant invitations can be linked to a client.");
  if (client && client.email.toLowerCase() !== input.email.toLowerCase()) {
    throw new Error("Tenant invitation email must match the selected client's email.");
  }
  if (client?.tenantUser) throw new Error("This client already has a linked tenant account.");

  const existingUser = await runWithoutWorkspace(async () => await User.findOne({ email: input.email }));

  if (existingUser) {
    throw new Error("An account with this email already exists.");
  }

  const activeInvitation = await Invitation.findOne({
    email: input.email,
    acceptedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (activeInvitation) {
    throw new Error("An active invitation already exists for this email.");
  }

  // Generate a cryptographically secure invitation token.
  const rawToken = randomBytes(32).toString("hex");

  // Store only the SHA-256 hash of the token.
  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  // Invitation expires after 24 hours.
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const invitation = await Invitation.create({
    email: input.email,
    role: input.role,
    ...(client ? { client: client._id } : {}),
    invitedBy: input.invitedBy,
    tokenHash,
    expiresAt,
  });

  return {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      ...(invitation.client ? { client: invitation.client } : {}),
      expiresAt: invitation.expiresAt,
    },
    token: rawToken,
  };
}

// ============================================
// ACCEPT INVITATION
// ============================================

interface AcceptInvitationInput {
  token: string;
  name: string;
  password: string;
}

export async function getInvitationDetails(token: string) {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const invitation = await Invitation.findOne({
    tokenHash,
    acceptedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("email role expiresAt");

  if (!invitation) return null;
  return {
    email: invitation.email,
    role: invitation.role ?? "Tenant",
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptInvitation(input: AcceptInvitationInput) {
  // Hash the submitted token to find the stored invitation.
  const tokenHash = createHash("sha256")
    .update(input.token)
    .digest("hex");

  const now = new Date();

  const invitation = await Invitation.findOne({
    tokenHash,
    acceptedAt: null,
    expiresAt: { $gt: now },
  });

  if (!invitation) {
    return {
      success: false as const,
      message: "Invitation is invalid, expired, or already used.",
    };
  }

  const workspaceId = invitation.workspaceId?.toString() ?? LEGACY_WORKSPACE_ID;
  return runWithWorkspace(workspaceId, async () => {

    // Ensure that this email does not already have an account.
    const existingUser = await runWithoutWorkspace(async () => await User.findOne({
      email: invitation.email,
    }));

    if (existingUser) {
      return {
        success: false as const,
        message: "An account with this email already exists.",
      };
    }

    const role = invitation.role ?? "Tenant";
    if (role === "Tenant") {
      const client = invitation.client ? await Client.findById(invitation.client) : null;
      if (!client || client.tenantUser) {
        return {
          success: false as const,
          message: "This client cannot be linked to a tenant account.",
        };
      }
    }

    // Atomically claim the invitation to prevent reuse.
    const claimedInvitation = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        acceptedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: { acceptedAt: now },
      },
      {
        returnDocument: "after",
      }
    );

    if (!claimedInvitation) {
      return {
        success: false as const,
        message: "Invitation is invalid, expired, or already used.",
      };
    }

    let createdUserId: string | undefined;

    try {
      // Hash the tenant's password.
      const passwordHash = await bcrypt.hash(input.password, 12);

      // Only a reviewed landlord application can carry approval into activation.
      const pilot=await Application.findOne({invite:invitation._id,email:invitation.email,role,state:"Invited"});
      const user = await User.create({
        ...(pilot?{marketplace:true,pilotApplication:pilot._id}:{}),
          ...(role==="Landlord"&&pilot?.registration&&pilot.reviewedBy&&pilot.reviewedAt&&
            String(pilot.reviewedBy)===String(invitation.invitedBy)?{companyReview:{
              company:pilot.company,phone:pilot.phone,registration:pilot.registration,state:"Approved",
              reviewer:pilot.reviewedBy,reviewedAt:pilot.reviewedAt,note:"Approved during landlord registration."
            }}:{}),
        name: input.name,
        email: invitation.email,
        passwordHash,
        role,
        status: "Active",
        emailVerifiedAt: now,
      });

      createdUserId = user.id;

      // Link the newly created user to the client.
      if (role === "Tenant") {
        const linkedClient = await Client.findOneAndUpdate(
          {
            _id: invitation.client,
            tenantUser: { $in: [null] },
          },
          {
            $set: { tenantUser: user._id },
          },
          {
            returnDocument: "after",
          }
        );

        if (!linkedClient) {
          throw new Error("Client could not be linked to the tenant account.");
        }
      }

      // Generate JWT access token.
      const accessToken = jwt.sign(
        { sub: user.id, ver: user.tokenVersion },
        env.jwtSecret,
        {
          expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
        }
      );

      return {
        success: true as const,
        message: "Invitation accepted and account created successfully.",
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
        },
      };
    } catch (error) {
      // Remove partially created account if linking fails.
      if (createdUserId) {
        await User.findByIdAndDelete(createdUserId);
      }

      // Restore invitation availability after a failed attempt.
      await Invitation.updateOne(
        {
          _id: claimedInvitation._id,
          acceptedAt: now,
        },
        {
          $set: { acceptedAt: null },
        }
      );

      throw error;
    }
  });
}
