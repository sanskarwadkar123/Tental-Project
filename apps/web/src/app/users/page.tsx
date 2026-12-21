"use client";
import {Reviews} from "../account/panels";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Copy, UsersRound } from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { apiFetch } from "@/lib/api";

const API = process.env.NEXT_PUBLIC_API_URL;
const roleChoices = ["Tenant", "Landlord", "Consultant", "Analyst", "Manager", "Admin"] as const;
type InviteRole = typeof roleChoices[number];

interface WorkspaceUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  status: "Active" | "Inactive";
  createdAt: string;
}

interface Client {
  _id: string;
  name: string;
  company: string;
  email: string;
  tenantUser?: string | null;
}

export default function UsersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin" || user?.role === "Super Admin";
  const [users, setUsers] = useState<WorkspaceUser[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole | "">("");
  const [clientId, setClientId] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const tenantClients = useMemo(
    () => clients.filter(client => client.email.toLowerCase() === email.trim().toLowerCase() && !client.tenantUser),
    [clients, email]
  );

  async function loadUsers() {
    if (!API) {
      setError("Workspace API is not configured.");
      setLoading(false);
      return;
    }

    try {
      const requests = [apiFetch(`${API}/users`), apiFetch(`${API}/clients`)];
      const [usersResponse, clientsResponse] = await Promise.all(requests);
      const [usersResult, clientsResult] = await Promise.all([
        usersResponse.json(),
        clientsResponse.json(),
      ]);
      if (!usersResponse.ok || !usersResult.success) {
        throw new Error(usersResult.message || "Unable to load workspace users.");
      }
      if (!clientsResponse.ok || !clientsResult.success) {
        throw new Error(clientsResult.message || "Unable to load clients.");
      }
      setUsers(usersResult.data);
      setClients(clientsResult.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load workspace users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) void loadUsers();
  }, [isAdmin]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInviteUrl("");
    setCopied(false);
    if (!API || !role) {
      setError("Choose an account role before creating the invitation.");
      return;
    }
    if (role === "Tenant" && !tenantClients.some(client => client._id === clientId)) {
      setError("A Tenant account needs an existing client record with the same email address.");
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch(`${API}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          role,
          ...(role === "Tenant" ? { clientId } : {}),
        }),
      });
      const result = await response.json() as { success?: boolean; token?: string; message?: string };
      if (!response.ok || !result.success || !result.token) {
        throw new Error(result.message || "Unable to create invitation.");
      }
      setInviteUrl(new URL(`/accept-invitation?token=${result.token}`, window.location.origin).toString());
      setEmail("");
      setRole("");
      setClientId("");
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create invitation.");
    } finally {
      setSaving(false);
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (!isAdmin) {
    return (
      <WorkspaceShell>
        <div className="crm-page"><div className="auth-error" role="alert">Only workspace administrators can manage accounts.</div></div>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell>
      <div className="crm-page">
        <div className="crm-heading">
          <div>
            <p className="eyebrow">WORKSPACE / USERS &amp; ACCESS</p>
            <h1>Users &amp; Access</h1>
            <p>Invite teammates or tenant users. They set their own password when they accept.</p>
          </div>
        </div>

        <Reviews/>
        {error && <div className="auth-error" role="alert" aria-live="polite">{error}</div>}

        {inviteUrl && (
          <div className="auth-success" role="status" aria-live="polite">
            <strong>Invitation created.</strong> Share this secure link with the invitee. It expires in 24 hours and can only be used once. Invitation links are not emailed automatically yet.
            <div className="user-invite-link-row">
              <Input label="Invitation link" readOnly value={inviteUrl} />
              <Button type="button" variant="secondary" onClick={() => void copyInvite()}>
                <Copy size={15} /> {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
          </div>
        )}

        <div className="user-admin-grid">
          <Card title="Invite a user" description="Choose the account role and enter their work email.">
            <form className="crm-form-grid" onSubmit={handleInvite}>
              <Input
                label="Work email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                required
                value={email}
                onChange={event => {
                  setEmail(event.target.value);
                  setClientId("");
                }}
              />
              <Select
                label="Account role"
                value={role}
                required
                onChange={event => {
                  setRole(event.target.value as InviteRole);
                  setClientId("");
                }}
                options={[
                  { label: "Administrator", value: "Admin" },
                  { label: "Manager", value: "Manager" },
                  { label: "Consultant", value: "Consultant" },
                  { label: "Analyst", value: "Analyst" },
                  { label: "Landlord", value: "Landlord" },
                  { label: "Tenant", value: "Tenant" },
                ]}
              />
              {role === "Tenant" && (
                <div className="user-tenant-client-field">
                  <Select
                    label="Link to client record"
                    value={clientId}
                    required
                    onChange={event => setClientId(event.target.value)}
                    options={tenantClients.map(client => ({
                      label: `${client.name} — ${client.company}`,
                      value: client._id,
                    }))}
                    placeholder={tenantClients.length ? "Choose a matching client" : "No matching unlinked client"}
                  />
                  {!tenantClients.length && <p className="ui-input-hint">Create a client record with this exact email first.</p>}
                </div>
              )}
              <div className="user-invite-actions">
                <Button type="submit" loading={saving} disabled={role === "Tenant" && !tenantClients.length}>
                  <UsersRound size={16} /> Create invitation
                </Button>
              </div>
            </form>
          </Card>

          <Card title="Workspace accounts" description="Active and inactive accounts in this workspace.">
            {loading ? <p>Loading users…</p> : !users.length ? <p>No workspace accounts found.</p> : (
              <div className="user-list">
                {users.map(account => (
                  <div className="user-list-row" key={account._id}>
                    <div className="user-list-avatar" aria-hidden="true">{account.name.slice(0, 1).toUpperCase()}</div>
                    <div className="user-list-main"><strong>{account.name}</strong><span>{account.email}</span></div>
                    <div className="user-list-meta"><span>{account.role}</span><small>{account.status}</small></div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </WorkspaceShell>
  );
}
