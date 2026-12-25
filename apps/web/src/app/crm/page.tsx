"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canDeleteRecords, canManageRecords } from "@/lib/permissions";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import Modal from "@/components/ui/modal";
import DataTable from "@/components/ui/data-table";
import type { DataTableColumn } from "@/components/ui/data-table";

type ClientStatus = "Active" | "Pending" | "Inactive";
type ClientType = "Individual" | "Company";

interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ClientStatus;
  clientType?: ClientType;
  contactPerson?: string;
  industry?: string;
  website?: string;
  address?: string;
  gstNumber?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ApiClient {
  _id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ClientStatus;
  clientType?: ClientType;
  contactPerson?: string;
  industry?: string;
  website?: string;
  address?: string;
  gstNumber?: string;
  createdAt?: string;
  updatedAt?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

function mapClient(client: ApiClient): Client {
  return {
    id: client._id,
    name: client.name,
    company: client.company,
    email: client.email,
    phone: client.phone,
    status: client.status,
    clientType: client.clientType,
    contactPerson: client.contactPerson,
    industry: client.industry,
    website: client.website,
    address: client.address,
    gstNumber: client.gstNumber,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
  };
}

export default function CRMPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<ClientStatus>("Pending");

  const [clientType, setClientType] = useState<ClientType>("Company");
  const [contactPerson, setContactPerson] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");
  const [gstNumber, setGstNumber] = useState("");

  async function loadClients() {
    try {
      setError("");

      if (!API_URL) {
        throw new Error("API URL is not configured.");
      }

      const response = await apiFetch(`${API_URL}/clients`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load clients.");
      }

      const loaded = (result.data as ApiClient[]).map(mapClient);
      setClients(loaded);
      const target = new URLSearchParams(window.location.search).get("client");
      const linked = loaded.find(client => client.id === target);
      if (linked) {
        setSearch(linked.company);
        setSelectedClient(linked);
        setDetailsOpen(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load clients.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadClients();
  }, []);

  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      const matchesSearch = [
        client.name,
        client.company,
        client.email,
        client.phone,
        client.contactPerson,
        client.industry,
        client.gstNumber,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || client.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [clients, search, statusFilter]);

  const activeCount = clients.filter(
    (client) => client.status === "Active"
  ).length;

  const pendingCount = clients.filter(
    (client) => client.status === "Pending"
  ).length;

  function resetForm() {
    setName("");
    setCompany("");
    setEmail("");
    setPhone("");
    setStatus("Pending");
    setClientType("Company");
    setContactPerson("");
    setIndustry("");
    setWebsite("");
    setAddress("");
    setGstNumber("");
    setEditingClient(null);
  }

  function openAddModal() {
    resetForm();
    setError("");
    setModalOpen(true);
  }

  function openEditModal(client: Client) {
    setEditingClient(client);
    setName(client.name);
    setCompany(client.company);
    setEmail(client.email);
    setPhone(client.phone);
    setStatus(client.status);
    setClientType(client.clientType || "Company");
    setContactPerson(client.contactPerson || "");
    setIndustry(client.industry || "");
    setWebsite(client.website || "");
    setAddress(client.address || "");
    setGstNumber(client.gstNumber || "");
    setError("");
    setDetailsOpen(false);
    setModalOpen(true);
  }

  async function handleSaveClient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      if (!API_URL) {
        throw new Error("API URL is not configured.");
      }

      const isEditing = Boolean(editingClient);

      const response = await apiFetch(
        isEditing
          ? `${API_URL}/clients/${editingClient!.id}`
          : `${API_URL}/clients`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            company,
            email,
            phone,
            status,
            clientType,
            contactPerson,
            industry,
            website,
            address,
            gstNumber,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save client.");
      }

      const savedClient = mapClient(result.data as ApiClient);

      if (isEditing) {
        setClients((previous) =>
          previous.map((client) =>
            client.id === savedClient.id ? savedClient : client
          )
        );
      } else {
        setClients((previous) => [savedClient, ...previous]);
      }

      setModalOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save client.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteClient() {
    if (!selectedClient || !API_URL) return;

    setSaving(true);
    setError("");

    try {
      const response = await apiFetch(
        `${API_URL}/clients/${selectedClient.id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete client.");
      }

      setClients((previous) =>
        previous.filter((client) => client.id !== selectedClient.id)
      );

      setDeleteOpen(false);
      setDetailsOpen(false);
      setSelectedClient(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete client.");
    } finally {
      setSaving(false);
    }
  }

  const columns: DataTableColumn<Client>[] = [
    { key: "name", label: "Client Name" },
    { key: "company", label: "Company" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    {
      key: "status",
      label: "Status",
      render: (client) => {
        const variant =
          client.status === "Active"
            ? "success"
            : client.status === "Pending"
              ? "warning"
              : "neutral";

        return <Badge variant={variant}>{client.status}</Badge>;
      },
    },
    {
      key: "id",
      label: "Actions",
      render: (client) => (
        <div style={{ display: "flex", gap: "8px" }}>
          <Button
            variant="ghost"
            title="View client"
            onClick={() => {
              setSelectedClient(client);
              setDetailsOpen(true);
              setError("");
            }}
          >
            <Eye size={16} />
          </Button>

          {canManage && <Button
            variant="ghost"
            title="Edit client"
            onClick={() => openEditModal(client)}
          >
            <Pencil size={16} />
          </Button>}

          {canDelete && <Button
            variant="ghost"
            title="Delete client"
            onClick={() => {
              setSelectedClient(client);
              setDeleteOpen(true);
              setError("");
            }}
          >
            <Trash2 size={16} />
          </Button>}
        </div>
      ),
    },
  ];

  return (
    <WorkspaceShell>
      <div className="crm-page">
        <div className="crm-heading">
          <div>
            <p className="eyebrow">WORKSPACE / CRM</p>
            {["Admin","Super Admin","Consultant"].includes(user?.role || "") && <a href="/enquiries">Listing enquiries &amp; visits →</a>}
            {["Admin","Super Admin","Consultant"].includes(user?.role || "") && <a href="/sales"> Sales CRM →</a>}
            <h1>Clients</h1>
            <p>Manage tenant relationships and client information.</p>
          </div>

          {canManage && <Button onClick={openAddModal}>+ Add Client</Button>}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: "12px 16px",
              marginBottom: "16px",
              border: "1px solid #a94444",
              borderRadius: "8px",
              color: "#ffaaaa",
              background: "rgba(169, 68, 68, 0.12)",
            }}
          >
            {error}
          </div>
        )}

        <div className="crm-stats-grid">
          <Card>
            <div className="crm-stat-label">Total Clients</div>
            <div className="crm-stat-value">{clients.length}</div>
            <div className="crm-stat-note">All registered clients</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Active Clients</div>
            <div className="crm-stat-value">{activeCount}</div>
            <div className="crm-stat-note">Currently active relationships</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Pending Clients</div>
            <div className="crm-stat-value">{pendingCount}</div>
            <div className="crm-stat-note">Awaiting onboarding or approval</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Inactive Clients</div>
            <div className="crm-stat-value">
              {clients.length - activeCount - pendingCount}
            </div>
            <div className="crm-stat-note">Currently inactive relationships</div>
          </Card>
        </div>

        <Card
          title="Client Directory"
          description="View and manage your tenant database."
        >
          <div className="crm-toolbar">
            <Input
              placeholder="Search name, company, email, phone or industry..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <div className="crm-filter">
              <Select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: "All Statuses", value: "All" },
                  { label: "Active", value: "Active" },
                  { label: "Pending", value: "Pending" },
                  { label: "Inactive", value: "Inactive" },
                ]}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "24px" }}>Loading clients...</p>
          ) : (
            <DataTable
              columns={columns}
              data={filteredClients}
              pageSize={5}
              emptyMessage="No matching clients found."
            />
          )}
        </Card>

        <Modal
          isOpen={modalOpen}
          onClose={() => {
            if (!saving) {
              setModalOpen(false);
              resetForm();
            }
          }}
          title={editingClient ? "Edit Client" : "Add New Client"}
          description="Enter the client, company and contact information."
          size="md"
        >
          <form onSubmit={handleSaveClient}>
            <div className="crm-form-grid">
              <Input
                label="Client Name"
                placeholder="Enter client or account name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />

              <Input
                label="Company Name"
                placeholder="Enter registered company name"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                required
              />

              <Input
                label="Contact Person"
                placeholder="Enter contact person's name"
                value={contactPerson}
                onChange={(event) => setContactPerson(event.target.value)}
              />

              <div>
                <label className="crm-stat-label">Client Type</label>
                <Select
                  value={clientType}
                  onChange={(event) =>
                    setClientType(event.target.value as ClientType)
                  }
                  options={[
                    { label: "Company", value: "Company" },
                    { label: "Individual", value: "Individual" },
                  ]}
                />
              </div>

              <Input
                label="Email Address"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <Input
                label="Phone Number"
                type="tel"
                placeholder="+91 XXXXX XXXXX"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />

              <Input
                label="Industry"
                placeholder="e.g. IT, Manufacturing, Finance"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
              />

              <Input
                label="Website"
                type="text"
                placeholder="https://example.com"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />

              <Input
                label="GST Number"
                placeholder="Optional GSTIN"
                value={gstNumber}
                onChange={(event) => setGstNumber(event.target.value.toUpperCase())}
              />

              <Input
                label="Address"
                placeholder="Enter business address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
              />

              <div>
                <label className="crm-stat-label">Client Status</label>
                <Select
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as ClientStatus)
                  }
                  options={[
                    { label: "Pending", value: "Pending" },
                    { label: "Active", value: "Active" },
                    { label: "Inactive", value: "Inactive" },
                  ]}
                />
              </div>
            </div>

            <div className="crm-modal-actions">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setModalOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>

              <Button type="submit" loading={saving}>
                {editingClient ? "Save Changes" : "Create Client"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Client Details"
          description="Complete client information."
          size="md"
        >
          {selectedClient && (
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <p className="crm-stat-label">Client Name</p>
                <strong>{selectedClient.name}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Company</p>
                <strong>{selectedClient.company}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Client Type</p>
                <strong>{selectedClient.clientType || "Company"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Contact Person</p>
                <strong>{selectedClient.contactPerson || "Not provided"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Email</p>
                <strong>{selectedClient.email}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Phone</p>
                <strong>{selectedClient.phone}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Industry</p>
                <strong>{selectedClient.industry || "Not provided"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Website</p>
                <strong>{selectedClient.website || "Not provided"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Address</p>
                <strong>{selectedClient.address || "Not provided"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">GST Number</p>
                <strong>{selectedClient.gstNumber || "Not provided"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Status</p>
                <Badge
                  variant={
                    selectedClient.status === "Active"
                      ? "success"
                      : selectedClient.status === "Pending"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {selectedClient.status}
                </Badge>
              </div>

              {selectedClient.createdAt && (
                <div>
                  <p className="crm-stat-label">Created</p>
                  <strong>
                    {new Date(selectedClient.createdAt).toLocaleString()}
                  </strong>
                </div>
              )}

              <div className="crm-modal-actions">
                {canManage && <Button
                  variant="outline"
                  onClick={() => openEditModal(selectedClient)}
                >
                  <Pencil size={15} /> Edit Client
                </Button>}

                {canDelete && <Button
                  variant="danger"
                  onClick={() => {
                    setDetailsOpen(false);
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 size={15} /> Delete
                </Button>}
              </div>
            </div>
          )}
        </Modal>

        <Modal
          isOpen={deleteOpen}
          onClose={() => {
            if (!saving) setDeleteOpen(false);
          }}
          title="Delete Client"
          description="This action cannot be undone."
          size="sm"
        >
          <p>
            Are you sure you want to delete{" "}
            <strong>{selectedClient?.name}</strong>?
          </p>

          <div className="crm-modal-actions">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>

            <Button
              variant="danger"
              loading={saving}
              onClick={handleDeleteClient}
            >
              Delete Client
            </Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
