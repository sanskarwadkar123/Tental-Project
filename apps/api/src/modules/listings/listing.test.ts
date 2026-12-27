import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose, { Types } from "mongoose";
import { runWithWorkspace } from "../workspaces/workspace-context";
import type { UserRole } from "../users/user.model";
import router from "./listing.routes";

test("listing permissions, ownership, review and client privacy", async t => {
  const workspaceId = new Types.ObjectId().toString();
  const id = new Types.ObjectId().toString();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id, workspaceId, role: req.get("role") as UserRole, workspaceName: "Demo", workspaceSlug: "demo" };
    runWithWorkspace(workspaceId, next);
  }, router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await new Promise(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const call = (role: string, method = "GET", path = "", data?: object) =>
    fetch("http://127.0.0.1:" + address.port + "/" + path, {
      method, headers: { role, "Content-Type": "application/json" }, body: JSON.stringify(data),
    });

  // Stub only database I/O so Mongoose validation and scope hooks still run.
  const collection = mongoose.model("Listing").collection;
  const writes = t.mock.method(collection, "insertOne", async () => ({ acknowledged: true }));
  const updates = t.mock.method(collection, "updateOne", async () => ({ matchedCount: 1 }));
  const reads = t.mock.method(collection, "find", () => ({
    toArray: async () => [{ title: "Studio", enquiries: [id, new Types.ObjectId()] }],
  }));
  assert.equal((await call("Tenant","GET","analytics")).status,403);
  t.mock.method(collection,"findOne",async()=>null);
  t.mock.method(mongoose.model("ListingVisit").collection,"aggregate",()=>({toArray:async()=>[]}));
  const input = { title: "Studio", city: "Pune", area: 2500, rent: 95000, pin:{lat:18.5,lng:73.85} };
  assert.equal((await call("Tenant", "POST", "", input)).status, 403);
  assert.equal((await call("Landlord", "POST", "", { ...input, status: "Approved" })).status, 400);
  assert.equal((await call("Landlord", "POST", "", input)).status, 201);
  const row = writes.mock.calls[0].arguments[0];
  assert.ok(row);
  assert.equal(String(row.owner), id);
  assert.equal(String(row.workspaceId), workspaceId);
  assert.equal(row.status, "Pending");
  assert.equal((await call("Landlord")).status, 200);
  assert.equal(String(reads.mock.calls[0].arguments[0]?.$and?.[0].owner), id);
  const change = { status: "Approved", version: 0 };
  assert.equal((await call("Landlord", "PATCH", id, change)).status, 403);
  assert.equal((await call("Admin", "PATCH", id, change)).status, 409);
  assert.equal((await call("Admin","PATCH",id,{...change,status:"Rejected"})).status,200);
  assert.equal(updates.mock.calls[0].arguments[0]?.$and?.[0].status, "Pending");
  const result = await (await call("Tenant")).json();
  assert.deepEqual(result.data, [{ title: "Studio", saved: false, enquired: true }]);
  assert.equal(reads.mock.calls[1].arguments[0]?.$and?.[0].status, "Approved");
  assert.equal((await call("Tenant", "POST", id + "/enquiries")).status, 200);
  const [filter, update] = updates.mock.calls[1].arguments;
  assert.equal(filter?.$and?.[0].status, "Approved");
  assert.equal(String(filter?.$and?.[1].workspaceId), workspaceId);
  assert.ok(update && !Array.isArray(update));
  assert.equal(String(update?.$addToSet?.enquiries), id);
});
