import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "../../config/env";
import Client from "../clients/client.model";
import User from "./user.model";
import Invitation from "./invitation.model";

// ============================================
// CREATE INVITATION
// ============================================

interface CreateInvitationInput {
  clientId: string;
  invitedBy: string;
}

export async function createInvitation(input: CreateInvitationInput) {
  const client = await Client.findById(input.clientId);

  if (!client) {
    throw new Error("Client not found.");
  }

  if (client.tenantUser) {
    throw new Error("This client already has a linked tenant account.");
  }

  const existingUser = await User.findOne({
    email: client.email,
  });

  if (existingUser) {
    throw new Error("An account with this client email already exists.");
  }

  const activeInvitation = await Invitation.findOne({
    client: client._id,
    acceptedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (activeInvitation) {
    throw new Error("An active invitation already exists for this client.");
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
    email: client.email,
    client: client._id,
    invitedBy: input.invitedBy,
    tokenHash,
    expiresAt,
  });

  return {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      client: invitation.client,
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

  // Ensure that this email does not already have an account.
  const existingUser = await User.findOne({
    email: invitation.email,
  });

  if (existingUser) {
    return {
      success: false as const,
      message: "An account with this email already exists.",
    };
  }

  // Verify that the associated client still exists and is unlinked.
  const client = await Client.findById(invitation.client);

  if (!client || client.tenantUser) {
    return {
      success: false as const,
      message: "This client cannot be linked to a tenant account.",
    };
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
      new: true,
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

    // Create a Tenant account using the invitation's email.
    const user = await User.create({
      name: input.name,
      email: invitation.email,
      passwordHash,
      role: "Tenant",
      status: "Active",
    });

    createdUserId = user.id;

    // Link the newly created user to the client.
    const linkedClient = await Client.findOneAndUpdate(
      {
        _id: invitation.client,
        tenantUser: { $in: [null] },
      },
      {
        $set: { tenantUser: user._id },
      },
      {
        new: true,
      }
    );

    if (!linkedClient) {
      throw new Error("Client could not be linked to the tenant account.");
    }

    // Generate JWT access token.
    const accessToken = jwt.sign(
      { sub: user.id },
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
}