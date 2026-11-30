import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose, { type Model } from "mongoose";

import app from "../../app";
import { env } from "../../config/env";
import Client from "../clients/client.model";
import DocumentModel from "../documents/document.model";
import Engagement from "../engagements/engagement.model";
import FinancialAnalysis from "../financial-analysis/financial-analysis.model";
import Lease from "../leases/lease.model";
import Match from "../matching/match.model";
import Negotiation from "../negotiations/negotiation.model";
import Proposal from "../proposals/proposal.model";
import Property from "../properties/property.model";
import Requirement from "../requirements/requirement.model";
import SiteVisit from "../site-visits/site-visit.model";
import Activity from "../tasks-activities/activity.model";
import Task from "../tasks-activities/task.model";
import User from "../users/user.model";
import Workspace from "./workspace.model";
import { createWorkspaceAccount } from "./workspace-registration.service";
import { runWithWorkspace } from "./workspace-context";
import { connectDatabase } from "../../database/connect";

type Fixture = {
  workspace: InstanceType<typeof Workspace>;
  admin: InstanceType<typeof User>;
  client: InstanceType<typeof Client>;
  requirement: InstanceType<typeof Requirement>;
  proposal: InstanceType<typeof Proposal>;
  negotiation: InstanceType<typeof Negotiation>;
  lease: InstanceType<typeof Lease>;
  siteVisit: InstanceType<typeof SiteVisit>;
  financialAnalysis: InstanceType<typeof FinancialAnalysis>;
  match: InstanceType<typeof Match>;
  task: InstanceType<typeof Task>;
  activity: InstanceType<typeof Activity>;
  headers: Record<string, string>;
};

const mongoDatabaseName = (uri: string) =>
  new URL(uri).pathname.replace(/^\//, "").split("/")[0];

function authHeaders(userId: string): Record<string, string> {
  const token = jwt.sign({ sub: userId, ver: 0 }, env.jwtSecret);
  return { Authorization: `Bearer ${token}` };
}

async function createFixture(label: string, suffix: string): Promise<Fixture> {
  const workspace = await Workspace.create({
    name: `${label} Workspace`,
    slug: `${label.toLowerCase()}-${suffix}`,
    status: "Active",
  });
  const admin = await User.create({
    name: `${label} Admin`,
    email: `${label.toLowerCase()}-${suffix}@example.test`,
    passwordHash: await bcrypt.hash("TestOnlyPassword!2026", 4),
    role: "Admin",
    status: "Active",
    workspaceId: workspace._id,
  });

  const records = await runWithWorkspace(String(workspace._id), async () => {
    const client = await Client.create({
      name: `${label} Client`,
      company: `${label} Company`,
      email: `${label.toLowerCase()}-client-${suffix}@example.test`,
      phone: "9876543210",
    });
    const engagement = await Engagement.create({
      title: `${label} Engagement`,
      client: client._id,
      engagementType: "Office Leasing",
      assignedConsultant: `${label} Consultant`,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      status: "Active",
    });
    const property = await Property.create({
      propertyName: `${label} Property`,
      propertyType: "Office",
      address: `1 ${label} Road`,
      locality: "Andheri",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400001",
      carpetArea: 1500,
      monthlyRent: 100000,
      furnishingStatus: "Unfurnished",
      amenities: [],
      status: "Available",
      landlordName: "Test Landlord",
      landlordPhone: "9876543210",
    });
    const requirement = await Requirement.create({
      title: `${label} Requirement`,
      client: client._id,
      engagement: engagement._id,
      propertyType: "Office",
      preferredLocation: "Andheri, Mumbai",
      minimumArea: 1000,
      maximumArea: 2000,
      minimumBudget: 50000,
      maximumBudget: 200000,
      employeeCount: 20,
      status: "Active",
    });
    const proposal = await Proposal.create({
      title: `${label} Proposal`,
      proposalNumber: "SHARED-PROPOSAL-001",
      client: client._id,
      engagement: engagement._id,
      requirement: requirement._id,
      property: property._id,
      monthlyRent: 100000,
      securityDeposit: 300000,
      maintenanceCharges: 5000,
      leaseDurationMonths: 36,
      lockInPeriodMonths: 12,
      rentFreePeriodMonths: 0,
      rentEscalationPercentage: 5,
      brokerageFee: 100000,
      validUntil: new Date("2027-12-31T00:00:00.000Z"),
      status: "Sent",
    });
    const negotiation = await Negotiation.create({
      title: `${label} Negotiation`,
      negotiationNumber: "SHARED-NEGOTIATION-001",
      client: client._id,
      engagement: engagement._id,
      proposal: proposal._id,
      status: "Submitted",
      currentTerms: {
        monthlyRent: 100000,
        securityDeposit: 300000,
        maintenanceCharges: 5000,
        leaseDurationMonths: 36,
        lockInPeriodMonths: 12,
        rentFreePeriodMonths: 0,
        rentEscalationPercentage: 5,
        brokerageFee: 100000,
      },
    });
    const lease = await Lease.create({
      title: `${label} Lease`,
      leaseNumber: "SHARED-LEASE-001",
      negotiation: negotiation._id,
      client: client._id,
      engagement: engagement._id,
      proposal: proposal._id,
      property: property._id,
      finalTerms: negotiation.currentTerms.toObject(),
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2029-01-01T00:00:00.000Z"),
      status: "Active",
    });
    const siteVisit = await SiteVisit.create({
      property: property._id,
      requirement: requirement._id,
      client: client._id,
      engagement: engagement._id,
      assignedConsultant: `${label} Consultant`,
      visitDate: new Date("2027-01-01T00:00:00.000Z"),
      startTime: "10:00",
      durationMinutes: 60,
      status: "Scheduled",
    });
    const financialAnalysis = await FinancialAnalysis.create({
      title: `${label} Analysis`,
      client: client._id,
      engagement: engagement._id,
      requirement: requirement._id,
      properties: [property._id],
      leaseDurationMonths: 36,
      lockInPeriodMonths: 12,
      rentFreePeriodMonths: 0,
      rentEscalationPercentage: 5,
      escalationFrequencyMonths: 12,
      brokerageFee: 100000,
      additionalOneTimeCharges: 0,
      status: "Completed",
    });
    const match = await Match.create({
      requirement: requirement._id,
      property: property._id,
      matchScore: 88,
      scoreBreakdown: { location: 90, propertyType: 90, area: 80, budget: 90 },
      status: "Suggested",
    });
    const task = await Task.create({
      title: `${label} Task`,
      assignedTo: `${label} Consultant`,
      priority: "Medium",
      dueDate: new Date("2027-01-01T00:00:00.000Z"),
      relatedTo: "Client",
      relatedId: client._id,
    });
    const activity = await Activity.create({
      type: "Note",
      subject: `${label} Activity`,
      activityDate: new Date("2026-11-01T00:00:00.000Z"),
      performedBy: `${label} Consultant`,
      relatedTo: "Client",
      relatedId: client._id,
      task: task._id,
    });
    return {
      client,
      requirement,
      proposal,
      negotiation,
      lease,
      siteVisit,
      financialAnalysis,
      match,
      task,
      activity,
    };
  });

  return { workspace, admin, ...records, headers: authHeaders(String(admin._id)) };
}

test("HTTP endpoints enforce workspace boundaries, role access, edge scopes, and onboarding limits", async () => {
  const mongoUri = env.mongoUri;
  if (!mongoUri) throw new Error("Set MONGODB_URI to a disposable database ending in _test.");
  assert.match(mongoDatabaseName(mongoUri), /_test$/, "Refusing to run against a non-test database.");

  await connectDatabase();
  const models: Model<any>[] = [
    Client,
    Requirement,
    SiteVisit,
    FinancialAnalysis,
    Match,
    DocumentModel,
    Proposal,
    Negotiation,
    Lease,
    Task,
    Activity,
    User,
    Workspace,
  ];
  const storageDirectory = path.resolve(process.cwd(), "storage", "documents");
  await fs.mkdir(storageDirectory, { recursive: true });
  const existingFiles = new Set(await fs.readdir(storageDirectory));
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));

  try {
    await Promise.all(models.map(model => model.init()));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const api = `http://127.0.0.1:${address.port}/api/v1`;
    const suffix = `${Date.now()}${Math.floor(Math.random() * 10000)}`;

    const [alpha, beta] = await Promise.all([
      createFixture("Alpha", suffix),
      createFixture("Beta", suffix),
    ]);

    const compoundIndexes: Array<[Model<any>, string, string]> = [
      [Proposal, "workspaceId", "proposalNumber"],
      [Negotiation, "workspaceId", "negotiationNumber"],
      [Lease, "workspaceId", "leaseNumber"],
    ];
    for (const [model, firstField, secondField] of compoundIndexes) {
      const indexes = await model.collection.indexes();
      assert.ok(indexes.some(index =>
        index.unique === true &&
        index.key[firstField] === 1 &&
        index.key[secondField] === 1
      ), `${model.modelName} needs a unique ${firstField}/${secondField} compound index`);
    }
    const workspaceCompoundModels = [
      Proposal,
      Negotiation,
      Lease,
      Requirement,
      SiteVisit,
      FinancialAnalysis,
      Match,
      DocumentModel,
      Task,
      Activity,
    ];
    for (const model of workspaceCompoundModels) {
      const indexes = await model.collection.indexes();
      assert.ok(indexes.some(index =>
        index.key.workspaceId === 1 && Object.keys(index.key).length > 1
      ), `${model.modelName} needs a workspace-prefixed compound query index`);
    }
    for (const model of models.filter(model => model.schema.path("workspaceId"))) {
      const indexes = await model.collection.indexes();
      assert.ok(indexes.some(index => index.key.workspaceId === 1), `${model.modelName} needs a workspaceId index`);
    }

    // Identical business identifiers are valid in different workspaces, while
    // the compound unique indexes still reject duplicates inside one workspace.
    assert.equal(alpha.proposal.proposalNumber, beta.proposal.proposalNumber);
    assert.equal(alpha.negotiation.negotiationNumber, beta.negotiation.negotiationNumber);
    assert.equal(alpha.lease.leaseNumber, beta.lease.leaseNumber);
    await assert.rejects(
      runWithWorkspace(String(alpha.workspace._id), async () => Proposal.create({
        title: "Duplicate Alpha Proposal",
        proposalNumber: alpha.proposal.proposalNumber,
        client: alpha.client._id,
        engagement: alpha.requirement.engagement,
        requirement: alpha.requirement._id,
        property: alpha.lease.property,
        monthlyRent: 100000,
        securityDeposit: 300000,
        leaseDurationMonths: 36,
        lockInPeriodMonths: 12,
        validUntil: new Date("2027-12-31T00:00:00.000Z"),
      })),
      (error: unknown) => Boolean((error as { code?: number }).code === 11000),
    );
    await assert.rejects(
      runWithWorkspace(String(alpha.workspace._id), async () => Negotiation.create({
        title: "Duplicate Alpha Negotiation",
        negotiationNumber: alpha.negotiation.negotiationNumber,
        client: alpha.client._id,
        engagement: alpha.requirement.engagement,
        proposal: alpha.proposal._id,
        currentTerms: alpha.negotiation.currentTerms.toObject(),
      })),
      (error: unknown) => Boolean((error as { code?: number }).code === 11000),
    );
    await assert.rejects(
      runWithWorkspace(String(alpha.workspace._id), async () => {
        const otherNegotiation = await Negotiation.create({
          title: "Alternate Alpha Negotiation",
          negotiationNumber: `ALPHA-ALT-${suffix}`,
          client: alpha.client._id,
          engagement: alpha.requirement.engagement,
          proposal: alpha.proposal._id,
          currentTerms: alpha.negotiation.currentTerms.toObject(),
        });
        return Lease.create({
          title: "Duplicate Alpha Lease Number",
          leaseNumber: alpha.lease.leaseNumber,
          negotiation: otherNegotiation._id,
          client: alpha.client._id,
          engagement: alpha.requirement.engagement,
          proposal: alpha.proposal._id,
          property: alpha.lease.property,
          finalTerms: alpha.lease.finalTerms.toObject(),
          startDate: new Date("2026-01-01T00:00:00.000Z"),
          endDate: new Date("2029-01-01T00:00:00.000Z"),
        });
      }),
      (error: unknown) => Boolean((error as { code?: number }).code === 11000),
    );

    const routeCases: Array<{ route: string; alphaId: string; betaId: string }> = [
      { route: "/requirements", alphaId: String(alpha.requirement._id), betaId: String(beta.requirement._id) },
      { route: "/site-visits", alphaId: String(alpha.siteVisit._id), betaId: String(beta.siteVisit._id) },
      { route: "/financial-analysis", alphaId: String(alpha.financialAnalysis._id), betaId: String(beta.financialAnalysis._id) },
      { route: "/proposals", alphaId: String(alpha.proposal._id), betaId: String(beta.proposal._id) },
      { route: "/negotiations", alphaId: String(alpha.negotiation._id), betaId: String(beta.negotiation._id) },
      { route: "/leases", alphaId: String(alpha.lease._id), betaId: String(beta.lease._id) },
      { route: "/tasks", alphaId: String(alpha.task._id), betaId: String(beta.task._id) },
      { route: "/activities", alphaId: String(alpha.activity._id), betaId: String(beta.activity._id) },
    ];
    for (const { route, alphaId, betaId } of routeCases) {
      const response = await fetch(`${api}${route}`, { headers: alpha.headers });
      assert.equal(response.status, 200, `${route} should be readable in Alpha`);
      const body = await response.json() as { data: Array<{ _id: string }> };
      const ids = body.data.map(record => record._id);
      assert.ok(ids.includes(alphaId), `${route} omitted its Alpha record`);
      assert.ok(!ids.includes(betaId), `${route} leaked a Beta record`);
    }

    const resourceDetails: Array<[string, string]> = [
      ["/requirements", String(beta.requirement._id)],
      ["/site-visits", String(beta.siteVisit._id)],
      ["/financial-analysis", String(beta.financialAnalysis._id)],
      ["/proposals", String(beta.proposal._id)],
      ["/negotiations", String(beta.negotiation._id)],
      ["/leases", String(beta.lease._id)],
      ["/tasks", String(beta.task._id)],
      ["/activities", String(beta.activity._id)],
    ];
    for (const [route, id] of resourceDetails) {
      assert.equal((await fetch(`${api}${route}/${id}`, { headers: alpha.headers })).status, 404,
        `${route}/${id} should conceal a record from another workspace`);
    }

    for (const fixture of [alpha, beta]) {
      const matchResponse = await fetch(`${api}/matching/requirements/${fixture.requirement._id}`, {
        headers: fixture.headers,
      });
      assert.equal(matchResponse.status, 200);
      const matches = await matchResponse.json() as { data: Array<{ _id: string }> };
      assert.ok(matches.data.some(match => match._id === String(fixture.match._id)));
    }
    assert.equal(
      (await fetch(`${api}/matching/requirements/${beta.requirement._id}`, { headers: alpha.headers })).status,
      404,
    );

    const reportAdmin = await fetch(`${api}/reports/overview`, { headers: alpha.headers });
    assert.equal(reportAdmin.status, 200, "workspace Admin should be able to read report overview");
    const [tenant, consultant] = await Promise.all([
      User.create({
        name: "Zero Client Tenant",
        email: `tenant-zero-${suffix}@example.test`,
        passwordHash: "test",
        role: "Tenant",
        status: "Active",
        workspaceId: alpha.workspace._id,
      }),
      User.create({
        name: "Property Consultant",
        email: `consultant-property-${suffix}@example.test`,
        passwordHash: "test",
        role: "Consultant",
        status: "Active",
        workspaceId: alpha.workspace._id,
      }),
    ]);
    assert.equal((await fetch(`${api}/reports/overview`, { headers: authHeaders(String(tenant._id)) })).status, 403);
    assert.equal((await fetch(`${api}/reports/overview`, { headers: authHeaders(String(consultant._id)) })).status, 403);

    const propertyOnlyRecords = await runWithWorkspace(String(alpha.workspace._id), async () => {
      const assignedProperty = await Property.create({
        propertyName: "Standalone Consultant Property",
        propertyType: "Office",
        address: "2 Standalone Road",
        locality: "Powai",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400076",
        carpetArea: 900,
        monthlyRent: 60000,
        furnishingStatus: "Unfurnished",
        amenities: [],
        status: "Available",
        landlordName: "Test Landlord",
        landlordPhone: "9876543210",
        assignedConsultant: String(consultant._id),
      });
      const unassignedProperty = await Property.create({
        propertyName: "Unassigned Property",
        propertyType: "Office",
        address: "3 Standalone Road",
        locality: "Powai",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400076",
        carpetArea: 900,
        monthlyRent: 60000,
        furnishingStatus: "Unfurnished",
        amenities: [],
        status: "Available",
        landlordName: "Test Landlord",
        landlordPhone: "9876543210",
      });
      const task = await Task.create({
        title: "Standalone assigned-property task",
        assignedTo: "Property Consultant",
        priority: "High",
        dueDate: new Date("2027-02-01T00:00:00.000Z"),
        relatedTo: "Property",
        relatedId: assignedProperty._id,
      });
      await Task.create({
        title: "Unassigned-property task",
        assignedTo: "Someone Else",
        priority: "Low",
        dueDate: new Date("2027-02-02T00:00:00.000Z"),
        relatedTo: "Property",
        relatedId: unassignedProperty._id,
      });
      const activity = await Activity.create({
        type: "Note",
        subject: "Standalone assigned-property activity",
        activityDate: new Date("2026-11-20T00:00:00.000Z"),
        performedBy: "Property Consultant",
        relatedTo: "Property",
        relatedId: assignedProperty._id,
        task: task._id,
      });
      await Activity.create({
        type: "Note",
        subject: "Unassigned-property activity",
        activityDate: new Date("2026-11-21T00:00:00.000Z"),
        performedBy: "Someone Else",
        relatedTo: "Property",
        relatedId: unassignedProperty._id,
      });
      return { task, activity };
    });
    const consultantHeaders = authHeaders(String(consultant._id));
    const consultantTasks = await fetch(`${api}/tasks`, { headers: consultantHeaders }).then(r => r.json()) as { data: Array<{ _id: string }> };
    assert.deepEqual(consultantTasks.data.map(task => task._id), [String(propertyOnlyRecords.task._id)]);
    const consultantActivities = await fetch(`${api}/activities`, { headers: consultantHeaders }).then(r => r.json()) as { data: Array<{ _id: string }> };
    assert.deepEqual(consultantActivities.data.map(activity => activity._id), [String(propertyOnlyRecords.activity._id)]);
    const emptyTenantActivities = await fetch(`${api}/activities`, { headers: authHeaders(String(tenant._id)) });
    assert.equal(emptyTenantActivities.status, 200);
    assert.deepEqual((await emptyTenantActivities.json() as { data: unknown[] }).data, []);

    const injectedStatus = await fetch(`${api}/tasks?status%5B%24ne%5D=Cancelled`, { headers: alpha.headers });
    assert.equal(injectedStatus.status, 200, "operator-shaped status query must not become a Mongo filter");
    const injectedBody = await injectedStatus.json() as { data: Array<{ _id: string }> };
    assert.ok(injectedBody.data.every(task => task._id !== String(beta.task._id)));

    const hostileSearch = encodeURIComponent("(a+)+$");
    for (const route of ["/tasks", "/activities"]) {
      const response = await fetch(`${api}${route}?search=${hostileSearch}`, {
        headers: alpha.headers,
        signal: AbortSignal.timeout(3000),
      });
      assert.equal(response.status, 200, `${route} should safely escape regex input`);
    }

    const makeUpload = (clientId: string) => {
      const form = new FormData();
      form.set("file", new Blob(["%PDF-1.4\nworkspace scoped test"], { type: "application/pdf" }), "workspace.pdf");
      form.set("title", "Workspace scoped test document");
      form.set("category", "Other");
      form.set("relatedTo", "Client");
      form.set("relatedId", clientId);
      return form;
    };
    const uploaded = await fetch(`${api}/documents`, {
      method: "POST",
      headers: alpha.headers,
      body: makeUpload(String(alpha.client._id)),
    });
    assert.equal(uploaded.status, 201);
    const uploadedDocument = await uploaded.json() as { data: { _id: string; storagePath?: string } };
    assert.ok(!uploadedDocument.data.storagePath);
    const alphaDocumentList = await fetch(`${api}/documents`, { headers: alpha.headers }).then(r => r.json()) as { data: Array<{ _id: string }> };
    assert.ok(alphaDocumentList.data.some(document => document._id === uploadedDocument.data._id));
    const betaDocumentList = await fetch(`${api}/documents`, { headers: beta.headers }).then(r => r.json()) as { data: Array<{ _id: string }> };
    assert.ok(!betaDocumentList.data.some(document => document._id === uploadedDocument.data._id));
    const ownDocument = await fetch(`${api}/documents/${uploadedDocument.data._id}`, { headers: alpha.headers });
    assert.equal(ownDocument.status, 200);
    const foreignDocument = await fetch(`${api}/documents/${uploadedDocument.data._id}`, { headers: beta.headers });
    assert.equal(foreignDocument.status, 404);
    const ownDownload = await fetch(`${api}/documents/${uploadedDocument.data._id}/download`, { headers: alpha.headers });
    assert.equal(ownDownload.status, 200);
    assert.match(ownDownload.headers.get("content-type") ?? "", /application\/pdf/);
    const foreignDownload = await fetch(`${api}/documents/${uploadedDocument.data._id}/download`, { headers: beta.headers });
    assert.equal(foreignDownload.status, 404);
    const foreignUpload = await fetch(`${api}/documents`, {
      method: "POST",
      headers: beta.headers,
      body: makeUpload(String(alpha.client._id)),
    });
    assert.equal(foreignUpload.status, 404, "an upload cannot attach to another workspace's client");

    const registerInvalid = await fetch(`${api}/workspaces/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    assert.equal(registerInvalid.status, 400);
    let sentCode = "";
    const pendingEmail = `http-verify-${suffix}@example.test`;
    if (env.devEmailCapture) {
      const registrationResponse = await fetch(`${api}/workspaces/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceName: "HTTP Verification Workspace",
          ownerName: "HTTP Owner",
          email: pendingEmail,
          password: "WorkspacePassword!2026",
        }),
      });
      assert.equal(registrationResponse.status, 202);
      const mailbox = await fetch(`${api}/_dev/mailbox`).then(r => r.json()) as {
        data: Array<{ to: string; text: string }>;
      };
      const registrationMessage = mailbox.data.find(message => message.to === pendingEmail);
      assert.ok(registrationMessage, "workspace signup should deliver a captured verification email");
      sentCode = registrationMessage.text.match(/\b\d{6}\b/)?.[0] ?? "";
      assert.match(sentCode, /^\d{6}$/);
      await User.updateOne(
        { email: pendingEmail },
        { $set: { emailVerificationOtpLastSentAt: new Date(Date.now() - 61_000) } },
      );
      const resendResponse = await fetch(`${api}/workspaces/resend-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail }),
      });
      assert.equal(resendResponse.status, 202);
      const resentMailbox = await fetch(`${api}/_dev/mailbox`).then(r => r.json()) as {
        data: Array<{ to: string; text: string }>;
      };
      const resentMessage = resentMailbox.data.find(message => message.to === pendingEmail);
      assert.ok(resentMessage, "resend endpoint should deliver a fresh captured email");
      const resentCode = resentMessage.text.match(/\b\d{6}\b/)?.[0] ?? "";
      assert.match(resentCode, /^\d{6}$/);
      const oldCodeResponse = await fetch(`${api}/workspaces/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail, otp: sentCode }),
      });
      assert.equal(oldCodeResponse.status, 400, "resending should invalidate the previous verification code");
      sentCode = resentCode;
    } else {
      await createWorkspaceAccount(
        { workspaceName: "HTTP Verification Workspace", ownerName: "HTTP Owner", email: pendingEmail, password: "WorkspacePassword!2026" },
        async (_email, _name, _workspaceName, otp) => { sentCode = otp; },
      );
    }
    const verifiedWorkspace = await fetch(`${api}/workspaces/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: pendingEmail, otp: sentCode }),
    });
    assert.equal(verifiedWorkspace.status, 200);
    const verifiedBody = await verifiedWorkspace.json() as { user: { role: string; workspaceName: string } };
    assert.equal(verifiedBody.user.role, "Admin");
    assert.equal(verifiedBody.user.workspaceName, "HTTP Verification Workspace");
    assert.equal((await fetch(`${api}/workspaces/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: pendingEmail, otp: sentCode }),
    })).status, 400, "a workspace verification code must be one-time");

    const verifyLoopLimit = env.devEmailCapture ? 18 : 19;
    for (let index = 1; index < verifyLoopLimit; index += 1) {
      const response = await fetch(`${api}/workspaces/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "missing-verification@example.test", otp: "000000" }),
      });
      assert.equal(response.status, 400);
    }
    assert.equal((await fetch(`${api}/workspaces/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "missing-verification@example.test", otp: "000000" }),
    })).status, 429);

    const duplicateRegistration = {
      workspaceName: "Existing Workspace Attempt",
      ownerName: "Alpha Admin",
      email: alpha.admin.email,
      password: "WorkspacePassword!2026",
    };
    const duplicateResponse = await fetch(`${api}/workspaces/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(duplicateRegistration),
    });
    assert.ok([202, 503].includes(duplicateResponse.status), "duplicate signup must not reveal account existence");
    const registerLoopLimit = env.devEmailCapture ? 3 : 4;
    for (let index = 1; index < registerLoopLimit; index += 1) {
      assert.equal((await fetch(`${api}/workspaces/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "invalid" }),
      })).status, 400);
    }
    assert.equal((await fetch(`${api}/workspaces/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid" }),
    })).status, 429);

    const unknownEmail = `no-user-${suffix}@example.test`;
    const unknownResendResponse = await fetch(`${api}/workspaces/resend-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unknownEmail }),
    });
    assert.ok([202, 503].includes(unknownResendResponse.status));
    const resendLoopLimit = env.devEmailCapture ? 4 : 5;
    for (let index = 1; index < resendLoopLimit; index += 1) {
      const response = await fetch(`${api}/workspaces/resend-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unknownEmail }),
      });
      assert.ok([202, 503].includes(response.status));
    }
    assert.equal((await fetch(`${api}/workspaces/resend-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unknownEmail }),
    })).status, 429);

    const forgotPassword = async () => fetch(`${api}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unknownEmail }),
    });
    for (let index = 0; index < 5; index += 1) {
      assert.ok([202, 503].includes((await forgotPassword()).status));
    }
    assert.equal((await forgotPassword()).status, 429);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
    const currentFiles = await fs.readdir(storageDirectory);
    for (const file of currentFiles) {
      if (!existingFiles.has(file)) {
        await fs.unlink(path.join(storageDirectory, file)).catch(() => undefined);
      }
    }
  }
});
