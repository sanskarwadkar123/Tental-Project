import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createHmac } from "node:crypto";

import app from "../../app";
import { env } from "../../config/env";
import Client from "../clients/client.model";
import DocumentModel from "./document.model";
import Match from "../matching/match.model";
import Requirement from "../requirements/requirement.model";
import Engagement from "../engagements/engagement.model";
import Task from "../tasks-activities/task.model";
import Activity from "../tasks-activities/activity.model";
import Property from "../properties/property.model";
import SiteVisit from "../site-visits/site-visit.model";
import Proposal from "../proposals/proposal.model";
import FinancialAnalysis from "../financial-analysis/financial-analysis.model";
import Negotiation from "../negotiations/negotiation.model";
import Lease from "../leases/lease.model";
import User from "../users/user.model";
import Workspace from "../workspaces/workspace.model";
import { runWithWorkspace } from "../workspaces/workspace-context";

test("business resource endpoints enforce role and client access", async () => {
  const mongoUri = env.mongoUri;
  if (!mongoUri) {
    throw new Error("Set MONGODB_URI to an isolated database whose name contains _test");
  }
  const databaseName = new URL(mongoUri).pathname.replace(/^\//, "").split("/")[0];
  if (!databaseName.endsWith("_test")) {
    throw new Error("Set MONGODB_URI to an isolated database whose name contains _test");
  }

  await mongoose.connect(mongoUri);
  const storageDirectory = path.resolve(process.cwd(), "storage", "documents");
  await fs.mkdir(storageDirectory, { recursive: true });
  const existingFiles = new Set(await fs.readdir(storageDirectory));
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const api = `http://127.0.0.1:${address.port}/api/v1`;
    const suffix = `${Date.now()}${Math.floor(Math.random() * 10000)}`;

    const users = await User.create([
      { name: "Consultant A", email: `ca${suffix}@example.test`, passwordHash: "test", role: "Consultant", status: "Active" },
      { name: "Consultant B", email: `cb${suffix}@example.test`, passwordHash: "test", role: "Consultant", status: "Active" },
      { name: "Tenant A", email: `ta${suffix}@example.test`, passwordHash: "test", role: "Tenant", status: "Active" },
      { name: "Tenant B", email: `tb${suffix}@example.test`, passwordHash: "test", role: "Tenant", status: "Active" },
      { name: "Analyst", email: `an${suffix}@example.test`, passwordHash: "test", role: "Analyst", status: "Active" },
    ]);
    const [consultantA, consultantB, tenantA, tenantB, analyst] = users;
    const adminEmail = `admin${suffix}@example.test`;
    const adminPassword = "test-only-password-123";
    const admin = await User.create({
      name: "Test Admin",
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 4),
      role: "Admin",
      status: "Active",
    });

    const clients: mongoose.HydratedDocument<import("../clients/client.model").IClient>[] = await Client.create([
      { name: "Client A", company: "A", email: `a${suffix}@example.test`, phone: "1234567890", tenantUser: tenantA._id, assignedConsultant: consultantA._id },
      { name: "Client B", company: "B", email: `b${suffix}@example.test`, phone: "1234567890", tenantUser: tenantB._id, assignedConsultant: consultantB._id },
    ]);
    const engagements = await Engagement.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} engagement`,
        client: client._id,
        engagementType: "Office Leasing",
        assignedConsultant: String(index === 0 ? consultantA._id : consultantB._id),
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        status: "Active",
      }))
    );
    const requirements: mongoose.HydratedDocument<import("../requirements/requirement.model").IRequirement>[] = await Requirement.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} requirement`,
        client: client._id,
        engagement: engagements[index]._id,
        propertyType: "Office",
        preferredLocation: "Mumbai",
        minimumArea: 1000,
        maximumArea: 2000,
        minimumBudget: 1000,
        maximumBudget: 5000,
        employeeCount: 20,
        status: "Active",
      }))
    );
    const properties = await Property.create(
      clients.map((_, index) => ({
        propertyName: `Client ${index === 0 ? "A" : "B"} property`,
        propertyType: "Office",
        address: `${index + 1} Test Road`,
        locality: "Andheri",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400001",
        carpetArea: 1500,
        monthlyRent: 100000,
        furnishingStatus: "Unfurnished",
        amenities: [],
        status: "Available",
        landlordName: `Landlord ${index === 0 ? "A" : "B"}`,
        landlordPhone: "9876543210",
        assignedConsultant: String(index === 0 ? consultantA._id : consultantB._id),
        notes: `Property ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const proposals = await Proposal.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} proposal`,
        proposalNumber: `SEC-PROP-${suffix}-${index}`,
        client: client._id,
        engagement: engagements[index]._id,
        requirement: requirements[index]._id,
        property: properties[index]._id,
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
        notes: `Proposal ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const siteVisits = await SiteVisit.create(
      clients.map((client, index) => ({
        property: properties[index]._id,
        requirement: requirements[index]._id,
        client: client._id,
        engagement: engagements[index]._id,
        assignedConsultant: String(index === 0 ? consultantA._id : consultantB._id),
        visitDate: new Date("2027-01-01T00:00:00.000Z"),
        startTime: "10:00",
        durationMinutes: 60,
        status: "Scheduled",
        internalNotes: `Visit ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const financialAnalyses = await FinancialAnalysis.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} analysis`,
        client: client._id,
        engagement: engagements[index]._id,
        requirement: requirements[index]._id,
        properties: [properties[index]._id],
        leaseDurationMonths: 36,
        lockInPeriodMonths: 12,
        rentFreePeriodMonths: 0,
        rentEscalationPercentage: 5,
        escalationFrequencyMonths: 12,
        brokerageFee: 100000,
        additionalOneTimeCharges: 0,
        notes: `Analysis ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const negotiations = await Negotiation.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} negotiation`,
        negotiationNumber: `SEC-NEG-${suffix}-${index}`,
        client: client._id,
        engagement: engagements[index]._id,
        proposal: proposals[index]._id,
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
        notes: `Negotiation ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const soonLeaseEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const leases = await Lease.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} lease`,
        leaseNumber: `SEC-LEASE-${suffix}-${index}`,
        negotiation: negotiations[index]._id,
        client: client._id,
        engagement: engagements[index]._id,
        proposal: proposals[index]._id,
        property: properties[index]._id,
        finalTerms: negotiations[index].currentTerms.toObject(),
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: soonLeaseEnd,
        status: "Active",
        notes: `Lease ${index === 0 ? "A" : "B"} internal notes`,
      }))
    );
    const matches = await Match.create(
      requirements.map((requirement, index) => ({
        requirement: requirement._id,
        property: new mongoose.Types.ObjectId(),
        matchScore: 80 - index,
        scoreBreakdown: { location: 80, propertyType: 90, area: 70, budget: 80 },
        status: "Suggested",
      }))
    );
    const tasks = await Task.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} task`,
        assignedTo: `Consultant ${index === 0 ? "A" : "B"}`,
        priority: "Medium",
        dueDate: new Date("2027-01-01T00:00:00.000Z"),
        relatedTo: "Client",
        relatedId: client._id,
      }))
    );
    const activities = await Activity.create(
      clients.map((client, index) => ({
        type: "Note",
        subject: `Client ${index === 0 ? "A" : "B"} activity`,
        activityDate: new Date("2026-11-01T00:00:00.000Z"),
        performedBy: `Consultant ${index === 0 ? "A" : "B"}`,
        relatedTo: "Client",
        relatedId: client._id,
        task: tasks[index]._id,
      }))
    );

    const documents = await DocumentModel.create(
      clients.map((client, index) => ({
        title: `Client ${index === 0 ? "A" : "B"} document`,
        category: "Other",
        originalName: `${index === 0 ? "a" : "b"}.pdf`,
        storedName: `${index}-${suffix}.pdf`,
        mimeType: "application/pdf",
        size: 10,
        storagePath: path.join(storageDirectory, `${index}-${suffix}.pdf`),
        relatedTo: "Client",
        relatedId: client._id,
      }))
    );

    const token = (userId: string) => jwt.sign({ sub: userId }, env.jwtSecret);
    const headers = (userId: string) => ({ Authorization: `Bearer ${token(userId)}` });
    const consultantHeaders = headers(String(consultantA._id));
    const tenantHeaders = headers(String(tenantA._id));
    const analystHeaders = headers(String(analyst._id));

    const clientList = await fetch(`${api}/clients`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(clientList.data.map((client: { _id: string }) => client._id), [String(clients[0]._id)]);
    assert.equal((await fetch(`${api}/clients/${clients[1]._id}`, { headers: consultantHeaders })).status, 404);
    assert.equal((await fetch(`${api}/clients/${clients[1]._id}`, { headers: tenantHeaders })).status, 404);

    const engagementList = await fetch(`${api}/engagements`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(engagementList.data.map((engagement: { _id: string }) => engagement._id), [String(engagements[0]._id)]);
    assert.equal((await fetch(`${api}/engagements/${engagements[1]._id}`, { headers: consultantHeaders })).status, 404);
    assert.equal((await fetch(`${api}/engagements/${engagements[1]._id}`, { headers: tenantHeaders })).status, 404);

    const propertyList = await fetch(`${api}/properties`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(propertyList.data.map((property: { _id: string }) => property._id), [String(properties[0]._id)]);
    assert.equal((await fetch(`${api}/properties/${properties[1]._id}`, { headers: consultantHeaders })).status, 404);
    const tenantProperties = await fetch(`${api}/properties`, { headers: tenantHeaders }).then(r => r.json());
    assert.equal(tenantProperties.data.length, 2);
    assert.ok(!("landlordName" in tenantProperties.data[0]));
    assert.equal((await fetch(`${api}/properties/${properties[0]._id}`, { method: "PATCH", headers: { ...tenantHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ notes: "Unauthorized" }) })).status, 403);

    const visitList = await fetch(`${api}/site-visits`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(visitList.data.map((visit: { _id: string }) => visit._id), [String(siteVisits[0]._id)]);
    assert.equal((await fetch(`${api}/site-visits/${siteVisits[1]._id}`, { headers: tenantHeaders })).status, 404);
    const tenantVisit = await fetch(`${api}/site-visits/${siteVisits[0]._id}`, { headers: tenantHeaders }).then(r => r.json());
    assert.ok(!("internalNotes" in tenantVisit.data));

    const proposalList = await fetch(`${api}/proposals`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(proposalList.data.map((proposal: { _id: string }) => proposal._id), [String(proposals[0]._id)]);
    assert.equal((await fetch(`${api}/proposals/${proposals[1]._id}`, { headers: tenantHeaders })).status, 404);
    const tenantProposal = await fetch(`${api}/proposals/${proposals[0]._id}`, { headers: tenantHeaders }).then(r => r.json());
    assert.ok(!("notes" in tenantProposal.data));

    const analysisList = await fetch(`${api}/financial-analysis`, { headers: tenantHeaders }).then(r => r.json());
    assert.deepEqual(analysisList.data.map((analysis: { _id: string }) => analysis._id), [String(financialAnalyses[0]._id)]);
    assert.equal((await fetch(`${api}/financial-analysis/${financialAnalyses[1]._id}`, { headers: tenantHeaders })).status, 404);
    assert.ok(!("notes" in analysisList.data[0]));

    const negotiationList = await fetch(`${api}/negotiations`, { headers: tenantHeaders }).then(r => r.json());
    assert.deepEqual(negotiationList.data.map((negotiation: { _id: string }) => negotiation._id), [String(negotiations[0]._id)]);
    assert.equal((await fetch(`${api}/negotiations/${negotiations[1]._id}`, { headers: tenantHeaders })).status, 404);
    assert.ok(!("notes" in negotiationList.data[0]));
    assert.equal((await fetch(`${api}/negotiations/${negotiations[1]._id}/offers`, {
      method: "POST",
      headers: { ...tenantHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        offerType: "Counteroffer",
        submittedBy: "Tenant",
        terms: {
          monthlyRent: 95000,
          securityDeposit: 300000,
          maintenanceCharges: 5000,
          leaseDurationMonths: 36,
          lockInPeriodMonths: 12,
          rentFreePeriodMonths: 0,
          rentEscalationPercentage: 5,
          brokerageFee: 100000,
        },
      }),
    })).status, 404);

    const leaseList = await fetch(`${api}/leases`, { headers: tenantHeaders }).then(r => r.json());
    assert.deepEqual(leaseList.data.map((lease: { _id: string }) => lease._id), [String(leases[0]._id)]);
    assert.equal((await fetch(`${api}/leases/${leases[1]._id}`, { headers: tenantHeaders })).status, 404);
    assert.ok(!("notes" in leaseList.data[0]));
    const monitoring = await fetch(`${api}/leases/monitoring`, { headers: tenantHeaders }).then(r => r.json());
    assert.deepEqual(monitoring.data.expiringLeases.map((lease: { _id: string }) => lease._id), [String(leases[0]._id)]);

    const loginResponse = await fetch(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as {
      accessToken: string;
      user: { id: string; role: string };
    };
    assert.equal(loginResult.user.id, String(admin._id));
    assert.equal(loginResult.user.role, "Admin");
    const adminHeaders = { Authorization: `Bearer ${loginResult.accessToken}` };
    const apiJson = async (
      route: string,
      method: string,
      payload?: Record<string, unknown>
    ) => {
      const response = await fetch(`${api}${route}`, {
        method,
        headers: {
          ...adminHeaders,
          ...(payload ? { "Content-Type": "application/json" } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      const body = await response.json() as { success?: boolean; message?: string; data?: any };
      assert.equal(response.ok, true, `${method} ${route}: ${body.message || response.status}`);
      assert.equal(body.success, true, `${method} ${route} did not succeed`);
      return body.data;
    };

    const workspaceUsers = await apiJson("/users", "GET");
    assert.ok(workspaceUsers.some((workspaceUser: { email: string }) => workspaceUser.email === adminEmail));
    assert.equal((await fetch(`${api}/users`, { headers: consultantHeaders })).status, 403);

    const isolatedWorkspace = await Workspace.create({
      name: "Second Test Workspace",
      slug: `second-test-${suffix}`,
      status: "Active",
    });
    const isolatedAdmin = await User.create({
      name: "Second Workspace Admin",
      email: `isolated-admin-${suffix}@example.test`,
      passwordHash: await bcrypt.hash("IsolatedAdmin!2026", 4),
      role: "Admin",
      status: "Active",
      workspaceId: isolatedWorkspace._id,
    });
    const duplicateEmailClient = await runWithWorkspace(String(isolatedWorkspace._id), async () => await Client.create({
      name: "Isolated Client",
      company: "Second Workspace Company",
      email: clients[0].email,
      phone: "1234567890",
    }));
    const isolatedLoginResponse = await fetch(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: isolatedAdmin.email, password: "IsolatedAdmin!2026" }),
    });
    assert.equal(isolatedLoginResponse.status, 200);
    const isolatedLogin = await isolatedLoginResponse.json() as { accessToken: string };
    const isolatedHeaders = { Authorization: `Bearer ${isolatedLogin.accessToken}` };
    const isolatedClientsResponse = await fetch(`${api}/clients`, { headers: isolatedHeaders });
    assert.equal(isolatedClientsResponse.status, 200);
    const isolatedClients = await isolatedClientsResponse.json() as { data: Array<{ _id: string }> };
    assert.deepEqual(isolatedClients.data.map(client => client._id), [String(duplicateEmailClient._id)]);
    const currentWorkspaceResponse = await fetch(`${api}/workspaces/current`, { headers: isolatedHeaders });
    assert.equal(currentWorkspaceResponse.status, 200);
    const currentWorkspace = await currentWorkspaceResponse.json() as { data: { id: string; name: string } };
    assert.equal(currentWorkspace.data.id, String(isolatedWorkspace._id));
    assert.equal(currentWorkspace.data.name, isolatedWorkspace.name);
    const crossWorkspaceUserInvite = await fetch(`${api}/invitations`, {
      method: "POST",
      headers: { ...isolatedHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, role: "Consultant" }),
    });
    assert.equal(crossWorkspaceUserInvite.status, 409);
    const isolatedReportsResponse = await fetch(`${api}/reports/overview`, { headers: isolatedHeaders });
    assert.equal(isolatedReportsResponse.status, 200);
    const isolatedReports = await isolatedReportsResponse.json() as {
      data: { clients: { total: number; byType: Array<{ count: number }> } };
    };
    assert.equal(isolatedReports.data.clients.total, 1);
    assert.equal(isolatedReports.data.clients.byType.reduce((sum, item) => sum + item.count, 0), 1);

    const invitedConsultantEmail = `invited-${suffix}@example.test`;
    const invitationResponse = await fetch(`${api}/invitations`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ email: invitedConsultantEmail, role: "Consultant" }),
    });
    assert.equal(invitationResponse.status, 201);
    const invitationBody = await invitationResponse.json() as {
      token: string;
      invitation: { role: string; email: string };
    };
    assert.equal(invitationBody.invitation.email, invitedConsultantEmail);
    assert.equal(invitationBody.invitation.role, "Consultant");

    const validatedInvite = await fetch(`${api}/invitations/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: invitationBody.token }),
    });
    assert.equal(validatedInvite.status, 200);
    const validatedInviteBody = await validatedInvite.json() as { data: { email: string; role: string; expiresAt: string } };
    assert.equal(validatedInviteBody.data.email, invitedConsultantEmail);
    assert.equal(validatedInviteBody.data.role, "Consultant");
    assert.ok(new Date(validatedInviteBody.data.expiresAt).getTime() > Date.now());

    const acceptInvite = () => fetch(`${api}/auth/accept-invitation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: invitationBody.token,
        name: "Invited Consultant",
        password: "InvitedPassword!2026",
      }),
    });
    const acceptedInvitation = await acceptInvite();
    assert.equal(acceptedInvitation.status, 201);
    assert.equal((await acceptInvite()).status, 409);
    const invitedLogin = await fetch(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: invitedConsultantEmail, password: "InvitedPassword!2026" }),
    });
    assert.equal(invitedLogin.status, 200);

    const workspaceAdminInvitation = await fetch(`${api}/invitations`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ email: `additional-admin-${suffix}@example.test`, role: "Admin" }),
    });
    assert.equal(workspaceAdminInvitation.status, 201);

    const forbiddenAdminInvite = await fetch(`${api}/invitations`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ email: `another-${suffix}@example.test`, role: "Super Admin" }),
    });
    assert.equal(forbiddenAdminInvite.status, 403);

    const activeConsultants = await apiJson("/engagements/consultants", "GET");
    assert.ok(activeConsultants.some((person: { _id: string }) => person._id === String(consultantA._id)));

    const workflowClient = await apiJson("/clients", "POST", {
      name: "Workflow Tenant",
      company: "Workflow Company",
      email: `workflow-${suffix}@example.test`,
      phone: "9876543210",
      assignedConsultant: String(consultantA._id),
    });
    const unassignedEngagement = await apiJson("/engagements", "POST", {
      title: "Unassigned Workflow Search",
      client: workflowClient._id,
      engagementType: "Office Leasing",
      startDate: new Date().toISOString(),
    });
    assert.equal(unassignedEngagement.assignedConsultant, null);

    const invalidNamedConsultant = await fetch(`${api}/engagements`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Invalid Consultant Search",
        client: workflowClient._id,
        engagementType: "Office Leasing",
        assignedConsultant: "Consultant A",
        startDate: new Date().toISOString(),
      }),
    });
    assert.equal(invalidNamedConsultant.status, 400);

    const workflowEngagement = await apiJson("/engagements", "POST", {
      title: "Workflow Office Search",
      client: workflowClient._id,
      engagementType: "Office Leasing",
      assignedConsultant: String(consultantA._id),
      startDate: new Date().toISOString(),
      status: "Active",
    });
    const workflowRequirement = await apiJson("/requirements", "POST", {
      title: "Workflow Mumbai Office",
      client: workflowClient._id,
      engagement: workflowEngagement._id,
      propertyType: "Office",
      preferredLocation: "Andheri, Mumbai",
      minimumArea: 1000,
      maximumArea: 3000,
      minimumBudget: 50000,
      maximumBudget: 300000,
      employeeCount: 25,
      status: "Active",
    });
    const workflowProperty = await apiJson("/properties", "POST", {
      propertyName: "Workflow Match Property",
      propertyType: "Office",
      address: "100 Workflow Road",
      locality: "Andheri",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400053",
      carpetArea: 1800,
      monthlyRent: 150000,
      securityDeposit: 450000,
      maintenanceCharges: 10000,
      furnishingStatus: "Semi Furnished",
      amenities: ["Parking"],
      status: "Available",
      landlordName: "Workflow Landlord",
      landlordPhone: "9876543210",
      assignedConsultant: String(consultantA._id),
    });
    const generatedMatches = await apiJson(
      `/matching/requirements/${workflowRequirement._id}/generate`,
      "POST"
    );
    const workflowMatch = generatedMatches.find(
      (match: any) => String(match.property?._id) === String(workflowProperty._id)
    );
    assert.ok(workflowMatch, "Matching did not return the newly created property");
    await apiJson(`/matching/${workflowMatch._id}/status`, "PATCH", { status: "Shortlisted" });

    const workflowAnalysis = await apiJson("/financial-analysis", "POST", {
      title: "Workflow Cost Comparison",
      client: workflowClient._id,
      engagement: workflowEngagement._id,
      requirement: workflowRequirement._id,
      properties: [workflowProperty._id],
      leaseDurationMonths: 36,
      lockInPeriodMonths: 12,
      rentFreePeriodMonths: 0,
      rentEscalationPercentage: 5,
      escalationFrequencyMonths: 12,
      brokerageFee: 150000,
      additionalOneTimeCharges: 0,
      status: "Completed",
    });
    assert.equal(workflowAnalysis.client._id, workflowClient._id);
    assert.equal(workflowAnalysis.propertyComparisons.length, 1);

    const workflowVisit = await apiJson("/site-visits", "POST", {
      property: workflowProperty._id,
      requirement: workflowRequirement._id,
      client: workflowClient._id,
      engagement: workflowEngagement._id,
      assignedConsultant: "Consultant A",
      visitDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      startTime: "10:00",
      durationMinutes: 60,
      status: "Scheduled",
    });
    assert.equal(workflowVisit.requirement._id, workflowRequirement._id);

    const workflowProposal = await apiJson("/proposals", "POST", {
      title: "Workflow Office Proposal",
      proposalNumber: `WF-PROP-${suffix}`,
      client: workflowClient._id,
      engagement: workflowEngagement._id,
      requirement: workflowRequirement._id,
      property: workflowProperty._id,
      monthlyRent: 150000,
      securityDeposit: 450000,
      maintenanceCharges: 10000,
      leaseDurationMonths: 36,
      lockInPeriodMonths: 12,
      rentFreePeriodMonths: 0,
      rentEscalationPercentage: 5,
      brokerageFee: 150000,
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      status: "Sent",
    });
    const workflowNegotiation = await apiJson("/negotiations", "POST", {
      title: "Workflow Rent Negotiation",
      negotiationNumber: `WF-NEG-${suffix}`,
      client: workflowClient._id,
      engagement: workflowEngagement._id,
      proposal: workflowProposal._id,
      currentTerms: {
        monthlyRent: 145000,
        securityDeposit: 435000,
        maintenanceCharges: 10000,
        leaseDurationMonths: 36,
        lockInPeriodMonths: 12,
        rentFreePeriodMonths: 0,
        rentEscalationPercentage: 5,
        brokerageFee: 145000,
      },
    });
    const workflowOffer = await apiJson(`/negotiations/${workflowNegotiation._id}/offers`, "POST", {
      offerType: "Initial Offer",
      submittedBy: "Tenant Representative",
      terms: workflowNegotiation.currentTerms,
      notes: "Initial workflow offer",
    });
    assert.equal(workflowOffer.status, "Submitted");
    await apiJson(`/negotiations/${workflowNegotiation._id}`, "PATCH", { status: "Accepted" });
    const workflowLease = await apiJson("/leases", "POST", {
      title: "Workflow Executed Lease",
      leaseNumber: `WF-LEASE-${suffix}`,
      negotiation: workflowNegotiation._id,
      startDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    });
    assert.equal(workflowLease.client._id, workflowClient._id);
    assert.equal(workflowLease.proposal._id, workflowProposal._id);
    assert.equal(workflowLease.property._id, workflowProperty._id);

    const assertConsultantSees = async (route: string, recordId: string) => {
      const response = await fetch(`${api}${route}`, { headers: consultantHeaders });
      assert.equal(response.status, 200, `Consultant could not read ${route}`);
      const body = await response.json() as { data: Array<{ _id: string }> };
      assert.ok(
        body.data.some((record) => record._id === recordId),
        `Consultant scope omitted ${recordId} from ${route}`
      );
    };
    await assertConsultantSees("/clients", workflowClient._id);
    await assertConsultantSees("/engagements", workflowEngagement._id);
    await assertConsultantSees("/requirements", workflowRequirement._id);
    await assertConsultantSees(`/matching/requirements/${workflowRequirement._id}`, workflowMatch._id);
    await assertConsultantSees("/site-visits", workflowVisit._id);
    await assertConsultantSees("/proposals", workflowProposal._id);
    await assertConsultantSees("/financial-analysis", workflowAnalysis._id);
    await assertConsultantSees("/negotiations", workflowNegotiation._id);
    await assertConsultantSees("/leases", workflowLease._id);

    const tenantInviteEmail = `tenant-invite-${suffix}@example.test`;
    const tenantInviteClient = await apiJson("/clients", "POST", {
      name: "Invited Tenant",
      company: "Tenant Invite Company",
      email: tenantInviteEmail,
      phone: "9876543210",
      assignedConsultant: String(consultantA._id),
    });
    const tenantInvitationResponse = await fetch(`${api}/invitations`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ email: tenantInviteEmail, role: "Tenant", clientId: tenantInviteClient._id }),
    });
    assert.equal(tenantInvitationResponse.status, 201);
    const tenantInvitationBody = await tenantInvitationResponse.json() as { token: string };
    const acceptedTenantInvite = await fetch(`${api}/auth/accept-invitation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: tenantInvitationBody.token,
        name: "Invited Tenant",
        password: "TenantInvitePassword!2026",
      }),
    });
    assert.equal(acceptedTenantInvite.status, 201);
    const acceptedTenant = await User.findOne({ email: tenantInviteEmail });
    assert.equal(acceptedTenant?.role, "Tenant");
    const linkedTenantClient = await Client.findById(tenantInviteClient._id);
    assert.equal(String(linkedTenantClient?.tenantUser), String(acceptedTenant?._id));

    const mismatchedRequirement = await fetch(`${api}/requirements`, {
      method: "POST",
      headers: { ...adminHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Cross-client requirement",
        client: String(clients[0]._id),
        engagement: String(engagements[1]._id),
        propertyType: "Office",
        preferredLocation: "Mumbai",
        minimumArea: 1000,
        maximumArea: 2000,
        minimumBudget: 1000,
        maximumBudget: 5000,
        employeeCount: 20,
      }),
    });
    assert.equal(mismatchedRequirement.status, 400);
    const meResponse = await fetch(`${api}/auth/me`, { headers: adminHeaders });
    assert.equal(meResponse.status, 200);
    const meResult = await meResponse.json() as { user: { id: string; role: string } };
    assert.equal(meResult.user.id, String(admin._id));
    assert.equal(meResult.user.role, "Admin");
    assert.equal((await fetch(`${api}/documents`, { headers: adminHeaders })).status, 200);

    const taskList = await fetch(`${api}/tasks`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(taskList.data.map((task: { _id: string }) => task._id), [String(tasks[0]._id)]);
    assert.equal((await fetch(`${api}/tasks/${tasks[1]._id}`, { headers: consultantHeaders })).status, 404);
    assert.equal(
      (await fetch(`${api}/tasks`, {
        method: "POST",
        headers: { ...consultantHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Foreign task",
          assignedTo: "Consultant A",
          dueDate: "2027-01-01",
          relatedTo: "Client",
          relatedId: String(clients[1]._id),
        }),
      })).status,
      404
    );
    assert.equal((await fetch(`${api}/tasks/${tasks[0]._id}`, { method: "DELETE", headers: consultantHeaders })).status, 403);

    const activityList = await fetch(`${api}/activities`, { headers: consultantHeaders }).then(r => r.json());
    assert.deepEqual(activityList.data.map((activity: { _id: string }) => activity._id), [String(activities[0]._id)]);
    assert.equal((await fetch(`${api}/activities/${activities[1]._id}`, { headers: consultantHeaders })).status, 404);
    assert.equal((await fetch(`${api}/activities/${activities[0]._id}`, { method: "PATCH", headers: consultantHeaders })).status, 403);

    assert.equal((await fetch(`${api}/matching/requirements/${requirements[0]._id}`, { headers: consultantHeaders })).status, 200);
    assert.equal((await fetch(`${api}/matching/requirements/${requirements[1]._id}`, { headers: consultantHeaders })).status, 404);
    assert.equal(
      (await fetch(`${api}/matching/${matches[1]._id}/status`, {
        method: "PATCH",
        headers: { ...tenantHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Shortlisted" }),
      })).status,
      404
    );
    assert.equal(
      (await fetch(`${api}/matching/${matches[0]._id}/status`, {
        method: "PATCH",
        headers: { ...analystHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Shortlisted" }),
      })).status,
      403
    );

    const listingResponse = await fetch(`${api}/documents`, { headers: consultantHeaders });
    assert.equal(listingResponse.status, 200);
    const listing = await listingResponse.json() as { data: Array<Record<string, unknown>> };
    assert.deepEqual(listing.data.map(document => document._id), [String(documents[0]._id)]);
    assert.ok(!("storagePath" in listing.data[0]));

    for (const suffixPath of ["", "/download"]) {
      const response = await fetch(
        `${api}/documents/${documents[1]._id}${suffixPath}`,
        { headers: consultantHeaders }
      );
      assert.equal(response.status, 404);
    }

    assert.equal((await fetch(`${api}/documents`, { headers: tenantHeaders }).then(r => r.json())).data.length, 1);
    assert.equal(
      (await fetch(`${api}/documents/${documents[1]._id}`, {
        method: "PATCH",
        headers: { ...consultantHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauthorized change" }),
      })).status,
      404
    );
    assert.equal(
      (await fetch(`${api}/documents/${documents[1]._id}`, {
        method: "DELETE",
        headers: consultantHeaders,
      })).status,
      404
    );

    const makeUpload = (clientId: string, content: string) => {
      const body = new FormData();
      body.set("file", new Blob([content], { type: "application/pdf" }), "test.pdf");
      body.set("title", "Tenant document");
      body.set("category", "Other");
      body.set("relatedTo", "Client");
      body.set("relatedId", clientId);
      return body;
    };

    const foreignUpload = await fetch(`${api}/documents`, {
      method: "POST",
      headers: tenantHeaders,
      body: makeUpload(String(clients[1]._id), "%PDF-1.4\ncontent"),
    });
    assert.equal(foreignUpload.status, 404);

    const ownUpload = await fetch(`${api}/documents`, {
      method: "POST",
      headers: tenantHeaders,
      body: makeUpload(String(clients[0]._id), "%PDF-1.4\ncontent"),
    });
    assert.equal(ownUpload.status, 201);
    const ownUploadBody = await ownUpload.json() as { data: Record<string, unknown> };
    assert.ok(!("storagePath" in ownUploadBody.data));

    assert.equal(
      (await fetch(`${api}/documents`, {
        method: "POST",
        headers: headers(String(analyst._id)),
        body: new FormData(),
      })).status,
      403
    );
    assert.equal((await fetch(`${api}/documents`)).status, 401);

    const otp = "004217";
    const otpHash = createHmac("sha256", env.jwtSecret)
      .update(`${String(analyst._id)}:${otp}`)
      .digest("hex");
    await User.updateOne(
      { _id: analyst._id },
      {
        $set: {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
          passwordResetOtpAttempts: 0,
          tokenVersion: 0,
        },
      }
    );
    const oldAnalystHeaders = {
      Authorization: `Bearer ${jwt.sign({ sub: String(analyst._id), ver: 0 }, env.jwtSecret)}`,
    };
    const invalidOtpResponse = await fetch(`${api}/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, otp: "000000" }),
    });
    assert.equal(invalidOtpResponse.status, 400);
    const verifyOtpResponse = await fetch(`${api}/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, otp }),
    });
    assert.equal(verifyOtpResponse.status, 200);
    const verifyOtpBody = await verifyOtpResponse.json() as { resetToken: string };
    assert.ok(verifyOtpBody.resetToken);
    const passwordResetResponse = await fetch(`${api}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verifyOtpBody.resetToken, password: "ResetPassword!2026" }),
    });
    assert.equal(passwordResetResponse.status, 200);
    assert.equal((await fetch(`${api}/auth/me`, { headers: oldAnalystHeaders })).status, 401);
    assert.equal((await fetch(`${api}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verifyOtpBody.resetToken, password: "AnotherPassword!2026" }),
    })).status, 400);
    assert.equal((await fetch(`${api}/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, otp }),
    })).status, 400);
    await User.updateOne(
      { _id: analyst._id },
      {
        $set: {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
          passwordResetOtpAttempts: 0,
        },
      }
    );
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await fetch(`${api}/auth/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: analyst.email, otp: "000000" }),
      })).status, 400);
    }
    assert.equal((await fetch(`${api}/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, otp }),
    })).status, 400);
    await User.updateOne(
      { _id: analyst._id },
      {
        $set: {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: new Date(Date.now() - 1000),
          passwordResetOtpAttempts: 0,
        },
      }
    );
    assert.equal((await fetch(`${api}/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, otp }),
    })).status, 400);
    const resetLogin = await fetch(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: analyst.email, password: "ResetPassword!2026" }),
    });
    assert.equal(resetLogin.status, 200);

    const invalidFile = await fetch(`${api}/documents`, {
      method: "POST",
      headers: tenantHeaders,
      body: makeUpload(String(clients[0]._id), "not a PDF"),
    });
    assert.equal(invalidFile.status, 400);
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
