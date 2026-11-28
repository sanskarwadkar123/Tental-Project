import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import { env } from "../../config/env";
import Client from "../clients/client.model";
import User from "../users/user.model";
import { loginUser } from "../users/auth.service";
import Workspace from "./workspace.model";
import { runWithWorkspace, LEGACY_WORKSPACE_ID } from "./workspace-context";
import { createWorkspaceAccount, verifyWorkspaceRegistration } from "./workspace-registration.service";

test("new workspace owner is verified and business records stay isolated", async () => {
  const mongoUri = env.mongoUri;
  if (!mongoUri) throw new Error("Set MONGODB_URI to an isolated database whose name ends in _test.");
  const databaseName = new URL(mongoUri).pathname.replace(/^\//, "").split("/")[0];
  if (!databaseName.endsWith("_test")) {
    throw new Error("Set MONGODB_URI to an isolated database whose name ends in _test.");
  }

  await mongoose.connect(mongoUri);
  try {
    await Promise.all([Workspace.init(), User.init(), Client.init()]);
    const email = `owner-${Date.now()}@example.test`;
    const password = "WorkspacePassword!2026";
    let sentCode = "";

    const pending = await createWorkspaceAccount(
      { workspaceName: "Northstar Realty", ownerName: "Test Owner", email, password },
      async (_to, _name, _workspace, otp) => { sentCode = otp; },
    );
    assert.equal(pending.email, email);
    assert.match(sentCode, /^\d{6}$/);
    const wrongCode = sentCode === "000000" ? "000001" : "000000";
    assert.equal(await verifyWorkspaceRegistration(email, wrongCode), null);

    const verified = await verifyWorkspaceRegistration(email, sentCode);
    assert.ok(verified?.accessToken);
    assert.equal(verified?.user.role, "Admin");
    assert.equal(verified?.user.workspaceName, "Northstar Realty");

    const owner = await User.findById(verified?.user.id);
    assert.equal(owner?.status, "Active");
    const workspaceAId = String(owner?.workspaceId);
    const workspaceA = await Workspace.findById(workspaceAId);
    assert.equal(workspaceA?.status, "Active");

    const sameEmail = `tenant-${Date.now()}@example.test`;
    const legacyClient = await runWithWorkspace(LEGACY_WORKSPACE_ID, async () => await Client.create({
      name: "Legacy Client",
      company: "Legacy Company",
      email: sameEmail,
      phone: "1234567890",
    }));

    const workspaceB = await Workspace.create({
      name: "Harbor Realty",
      slug: `harbor-${Date.now()}`,
      status: "Active",
    });
    const workspaceBClient = await runWithWorkspace(String(workspaceB._id), async () => await Client.create({
      name: "Harbor Client",
      company: "Harbor Company",
      email: sameEmail,
      phone: "1234567890",
    }));

    const visibleInLegacy = await runWithWorkspace(LEGACY_WORKSPACE_ID, async () => await Client.findOne({ email: sameEmail }));
    const visibleInB = await runWithWorkspace(String(workspaceB._id), async () => await Client.findOne({ email: sameEmail }));
    const crossWorkspaceLookup = await runWithWorkspace(String(workspaceB._id), async () => await Client.findById(legacyClient._id));
    assert.equal(String(visibleInLegacy?._id), String(legacyClient._id));
    assert.equal(String(visibleInB?._id), String(workspaceBClient._id));
    assert.equal(crossWorkspaceLookup, null);

    const login = await loginUser({ email, password });
    assert.equal(login?.user.workspaceId, workspaceAId);
    assert.equal(login?.user.workspaceName, "Northstar Realty");
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
