import Client from "../clients/client.model";
import { Slot } from "./visits.routes";
import sharp from "sharp";
import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import app from "../../app";
import { env } from "../../config/env";
import { connectDatabase } from "../../database/connect";
import User from "../users/user.model";
import Workspace from "../workspaces/workspace.model";

test("pilot from submission to admin follow-up in isolated MongoDB", async t => {
  assert.match(env.mongoUri || "", /^mongodb:\/\/127\.0\.0\.1:\d+\/pilot_[a-f0-9]+_test$/);
  await connectDatabase();
  t.after(async () => { await mongoose.disconnect(); });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await new Promise(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  const other = await Workspace.create({ name: "Second", slug: "second", status: "Active" });
  async function actor(role: string, name: string, workspaceId?: string) {
    const user = await User.create({ role, name, email: name+"@example.org", passwordHash: "disabled", workspaceId });
    return session(jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: "5m" }));
  }
  function session(token: string) {
    return async (method = "GET", path = "listings", body?: object, expected: number | "race" = 200) => {
      const response = await fetch("http://127.0.0.1:"+port+"/api/v1/"+path, {
        method, headers: { Authorization: "Bearer "+token, ...(body instanceof FormData ? {} : {"Content-Type": "application/json"}) },
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
      if (response.headers.get("content-type") === "image/jpeg") {
        assert.equal(response.status, expected);
        assert.match(response.headers.get("cache-control") || "", /no-store/);
        return Buffer.from(await response.arrayBuffer());
      }
      const result = await response.json();
      if (expected==="race") return response.status;
      assert.equal(response.status, expected, path + " " + result.message);
      return result;
    };
  }

  const admin = await actor("Admin", "admin");
  const email = "owner@example.org";
  const password = "Pilot!" + new mongoose.Types.ObjectId().toString() + "9";
  const invitation = await admin("POST", "invitations", { email, role: "Landlord" }, 201);
  const guest = session("");
  await guest("POST", "auth/accept-invitation", { token: invitation.token, name: "Office owner", password }, 201);
  const login = await guest("POST", "auth/login", { email, password });
  assert.equal(login.user.role, "Landlord");
  const owner = session(login.accessToken);
  const client = await actor("Tenant", "client");
  const second = await actor("Landlord", "second");
  const external = await actor("Admin", "external", other.id);
  await owner("GET", "clients", undefined, 403);
  const { id } = await owner("POST", "listings", { title: "Office", city: "Pune", area: 800, rent: 42000 }, 201);
  const path = "listings/"+id;
  assert.equal((await owner()).data.length, 1);
  for (const account of [client, second, external]) assert.deepEqual((await account()).data, []);
  await client("POST", path+"/enquiries", undefined, 404);
  await external("PATCH", path, { status: "Approved", version: 0 }, 409);
  await admin("PATCH", path, { status: "Approved", version: 0 });
  await client("POST", path+"/enquiries");
  await client("POST", path+"/enquiries");
  const listing = (await client()).data[0];
  assert.equal(listing.enquired, true);
  assert.ok(!listing.owner && !listing.enquiries);
  assert.ok(!(await owner()).data[0].enquiries);
  const reviewed = (await admin()).data[0];
  assert.equal(reviewed.owner.email, "owner@example.org");
  assert.deepEqual(reviewed.enquiries.map((item: { email: string }) => item.email), ["client@example.org"]);
  const board = "listings/visits";
  const consultant = await actor("Consultant","agent");
  const outsider = await actor("Consultant","outsider");
  const tenant = (await User.findOne({name:"client"})).id;
  const agent = (await User.findOne({name:"agent"})).id;
  const crm = await Client.create({name:"Client",company:"Pilot",email:"client@example.org",phone:"1234567890",tenantUser:tenant,status:"Active"});
  const start = new Date(Math.ceil(Date.now()/3600000)*3600000+5400000).toISOString();
  const availability = {listing:id,start};
  await second("POST",board+"/availability",availability,409);
  await owner("POST",board+"/availability",availability,201);
  await owner("POST",board+"/availability",availability,409);
  const slot = (await client("GET",board)).data[0].slots[0].id;
  await client("POST",board+"/book",{slot,tenant},409);
  await external("POST",board+"/assign",{listing:id,tenant,consultant:agent},409);
  await admin("POST",board+"/assign",{listing:id,tenant,consultant:agent});
  assert.equal(String((await Client.findById(crm.id)).assignedConsultant),agent);
  assert.deepEqual((await outsider("GET",board)).data,[]);
  assert.equal((await consultant("GET",board)).data[0].client.company,"Pilot");
  await consultant("POST",board+"/contact",{listing:id,tenant});
  await outsider("POST",board+"/book",{slot,tenant},409);
  const race = await Promise.all([client("POST",board+"/book",{slot,tenant},"race"),
    consultant("POST",board+"/book",{slot,tenant},"race")]);
  assert.deepEqual(race.sort(),[200,409]);
  await consultant("POST",board+"/book",{slot,tenant},409);
  await consultant("POST",board+"/update",{slot,action:"complete"},409);
  await Slot.updateOne({_id:slot},{$set:{start:new Date(Date.now()-7200000)}});
  await consultant("POST",board+"/update",{slot,action:"complete"});
  const review={slot,action:"feedback",rating:5,feedback:"Good transport access"};
  await client("POST",board+"/update",review);
  await client("POST",board+"/update",review,409);
  assert.equal((await admin("GET",board)).data[0].slots[0].rating,5);
  assert.equal((await owner("GET",board)).data[0].slots[0].feedback,undefined);
  await owner("POST",board+"/availability",availability,201);
  const nextSlot=(await client("GET",board)).data[0].slots[1].id;
  await consultant("POST",board+"/book",{slot:nextSlot,tenant});
  await client("POST",board+"/update",{slot:nextSlot,action:"cancel"});
  assert.equal((await owner("GET",board)).data[0].slots[1].state,"Cancelled");
  const changes = { title: "Studio", city: "Mumbai", area: 1200, rent: 80000, version: 1 };
  await second("PUT", path, changes, 409);
  await second("POST", path+"/withdraw", { version: 1 }, 409);
  await client("PUT", path, changes, 403);
  await admin("POST", path+"/withdraw", { version: 1 }, 403);
  await owner("PUT", path, { ...changes, status: "Approved" }, 400);
  await owner("PUT", path, changes);
  assert.deepEqual((await client()).data, []);
  const pending = (await admin()).data[0];
  assert.equal(pending.status, "Pending");
  assert.equal(pending.rent, 80000);
  assert.equal(pending.__v, 2);
  await owner("PUT", path, { ...changes, version: 2, rent: 82000 });
  await admin("PATCH", path, { status: "Approved", version: 2 }, 409);
  await admin("PATCH", path, { status: "Rejected", version: 3 });
  await owner("PUT", path, { ...changes, version: 4 });
  await admin("PATCH", path, { status: "Approved", version: 5 });
  assert.equal((await client()).data[0].title, "Studio");
  await owner("POST",board+"/availability",availability,201);
  const openSlot=(await client("GET",board)).data[0].slots.find((entry:{state:string})=>entry.state==="Open");
  await client("POST",board+"/book",{slot:openSlot.id,tenant});
  await owner("POST", path+"/withdraw", { version: 6 });
  assert.equal((await Slot.findById(openSlot.id))?.state,"Cancelled");
  assert.deepEqual((await client()).data, []);
  await client("POST", path+"/enquiries", undefined, 404);
  await owner("PUT", path, { ...changes, version: 7 }, 409);
  assert.equal((await owner()).data[0].status, "Withdrawn");
  assert.equal((await admin()).data[0].enquiries.length, 1);

  const gallery = await owner("POST", "listings", { title: "Suite", city: "Pune", area: 900, rent: 45000,
    locality: "Baner", furnishing: "Furnished", description: "Corner office" }, 201);
  const item = "listings/"+gallery.id;
  const png = await sharp({create:{width:900,height:600,channels:3,background:"red"}}).png().toBuffer();
  function photoForm(bytes: Buffer, version: number) {
    const data = new FormData();
    data.set("photo", new Blob([new Uint8Array(bytes)], {type:"image/png"}), "office.png");
    data.set("version", String(version));
    return data;
  }
  await owner("POST", item+"/photos", photoForm(Buffer.from("bad"),0), 400);
  await second("POST", item+"/photos", photoForm(png,0), 409);
  await owner("POST", item+"/photos", photoForm(png,0), 201);
  const details = (await owner("GET",item)).data;
  assert.equal(details.locality, "Baner");
  assert.deepEqual(Object.keys(details.photos[0]), ["_id"]);
  const photo = item+"/photos/"+details.photos[0]._id;
  await client("GET",item,undefined,404);
  for (const account of [second, external, client]) await account("GET",photo,undefined,404);
  const full = await admin("GET",photo);
  assert.equal((await sharp(full).metadata()).width,900);
  await admin("PATCH",item,{version:1,status:"Approved"});
  const small = await client("GET",photo+"?size=small");
  assert.equal((await sharp(small).metadata()).width,480);
  await second("DELETE",photo,{version:2},409);
  await owner("POST",item+"/photos",photoForm(png,2),201);
  await client("GET",photo,undefined,404);
  assert.equal((await owner("GET",item)).data.photos.length,2);
  await owner("DELETE",photo,{version:3});
  await owner("GET",photo,undefined,404);
  assert.equal((await owner("GET",item)).data.photos.length,1);
});
