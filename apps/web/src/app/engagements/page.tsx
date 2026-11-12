"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import Modal from "@/components/ui/modal";
import DataTable from "@/components/ui/data-table";
import type { DataTableColumn } from "@/components/ui/data-table";

type EngagementType =
  | "Office Leasing"
  | "Lease Renewal"
  | "Relocation"
  | "Sublease";

type EngagementStatus =
  | "Draft"
  | "Active"
  | "On Hold"
  | "Completed"
  | "Cancelled";

interface Client {
  _id: string;
  name: string;
  company: string;
  email: string;
}

interface Engagement {
    id:string;
  _id: string;
  title: string;
  client: Client;
  engagementType: EngagementType;
  assignedConsultant?: string;
  startDate: string;
  targetDate?: string;
  status: EngagementStatus;
  notes?: string;
  createdAt?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;
function mapEngagement(item: Omit<Engagement, "id">): Engagement {
  return {
    ...item,
    id: item._id,
  };
}

const engagementTypes = [
  { label: "Office Leasing", value: "Office Leasing" },
  { label: "Lease Renewal", value: "Lease Renewal" },
  { label: "Relocation", value: "Relocation" },
  { label: "Sublease", value: "Sublease" },
];

const engagementStatuses = [
  { label: "Draft", value: "Draft" },
  { label: "Active", value: "Active" },
  { label: "On Hold", value: "On Hold" },
  { label: "Completed", value: "Completed" },
  { label: "Cancelled", value: "Cancelled" },
];

function formatDate(date?: string) {
  if (!date) return "Not specified";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function statusVariant(status: EngagementStatus) {
  switch (status) {
    case "Active":
      return "success";
    case "On Hold":
      return "warning";
    case "Completed":
      return "info";
    default:
      return "neutral";
  }
}

export default function EngagementsPage() {
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [clients, setClients] = useState<Client[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selected, setSelected] = useState<Engagement | null>(null);
  const [editing, setEditing] = useState<Engagement | null>(null);

  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [engagementType, setEngagementType] =
    useState<EngagementType>("Office Leasing");
  const [consultant, setConsultant] = useState("");
  const [startDate, setStartDate] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [status, setStatus] = useState<EngagementStatus>("Draft");
  const [notes, setNotes] = useState("");

  async function loadData() {
    try {
      setError("");

      if (!API_URL) {
        throw new Error("API URL is not configured.");
      }

      const [engagementResponse, clientResponse] = await Promise.all([
        fetch(`${API_URL}/engagements`),
        fetch(`${API_URL}/clients`),
      ]);

      const [engagementResult, clientResult] = await Promise.all([
        engagementResponse.json(),
        clientResponse.json(),
      ]);

      if (!engagementResponse.ok || !engagementResult.success) {
        throw new Error(
          engagementResult.message || "Unable to load engagements."
        );
      }

      if (!clientResponse.ok || !clientResult.success) {
        throw new Error(clientResult.message || "Unable to load clients.");
      }

      setEngagements(engagementResult.data.map(mapEngagement));
      setClients(clientResult.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load workspace data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const filteredEngagements = useMemo(() => {
    return engagements.filter((item) => {
      const searchText = [
        item.title,
        item.client?.name,
        item.client?.company,
        item.engagementType,
        item.assignedConsultant,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [engagements, search, statusFilter]);

  const activeCount = engagements.filter(
    (item) => item.status === "Active"
  ).length;

  const draftCount = engagements.filter(
    (item) => item.status === "Draft"
  ).length;

  const completedCount = engagements.filter(
    (item) => item.status === "Completed"
  ).length;

  function resetForm() {
    setTitle("");
    setClientId("");
    setEngagementType("Office Leasing");
    setConsultant("");
    setStartDate("");
    setTargetDate("");
    setStatus("Draft");
    setNotes("");
    setEditing(null);
  }

  function openAddForm() {
    resetForm();
    setError("");
    setFormOpen(true);
  }

  function openEditForm(item: Engagement) {
    setEditing(item);
    setTitle(item.title);
    setClientId(item.client?._id || "");
    setEngagementType(item.engagementType);
    setConsultant(item.assignedConsultant || "");
    setStartDate(item.startDate.slice(0, 10));
    setTargetDate(item.targetDate?.slice(0, 10) || "");
    setStatus(item.status);
    setNotes(item.notes || "");

    setDetailsOpen(false);
    setError("");
    setFormOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!API_URL) {
      setError("API URL is not configured.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        title,
        client: clientId,
        engagementType,
        assignedConsultant: consultant,
        startDate,
        ...(targetDate ? { targetDate } : {}),
        status,
        notes,
      };

      const response = await fetch(
        editing
          ? `${API_URL}/engagements/${editing._id}`
          : `${API_URL}/engagements`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        const fieldErrors = result.errors?.fieldErrors;
        const firstError = fieldErrors
          ? Object.values(fieldErrors).flat()[0]
          : undefined;

        throw new Error(
          firstError || result.message || "Unable to save engagement."
        );
      }

      if (editing) {
        setEngagements((previous) =>
          previous.map((item) =>
            item._id === result.data._id ? result.data : item
          )
        );
      } else {
        setEngagements((previous) => [result.data, ...previous]);
      }

      setFormOpen(false);
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save engagement."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected || !API_URL) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/engagements/${selected._id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete engagement.");
      }

      setEngagements((previous) =>
        previous.filter((item) => item._id !== selected._id)
      );

      setDeleteOpen(false);
      setDetailsOpen(false);
      setSelected(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete engagement."
      );
    } finally {
      setSaving(false);
    }
  }

  const columns: DataTableColumn<Engagement>[] = [
    { key: "title", label: "Engagement" },
    {
      key: "client",
      label: "Client",
      render: (item) => (
        <div>
          <strong>{item.client?.name || "Unknown client"}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.client?.company || ""}
          </div>
        </div>
      ),
    },
    { key: "engagementType", label: "Type" },
    {
      key: "targetDate",
      label: "Target Date",
      render: (item) => formatDate(item.targetDate),
    },
    {
      key: "status",
      label: "Status",
      render: (item) => (
        <Badge variant={statusVariant(item.status)}>
          {item.status}
        </Badge>
      ),
    },
    {
      key: "id",
      label: "Actions",
      render: (item) => (
        <div style={{ display: "flex", gap: "8px" }}>
          <Button
            variant="ghost"
            title="View engagement"
            onClick={() => {
              setSelected(item);
              setDetailsOpen(true);
              setError("");
            }}
          >
            <Eye size={16} />
          </Button>

          <Button
            variant="ghost"
            title="Edit engagement"
            onClick={() => openEditForm(item)}
          >
            <Pencil size={16} />
          </Button>

          <Button
            variant="ghost"
            title="Delete engagement"
            onClick={() => {
              setSelected(item);
              setDeleteOpen(true);
              setError("");
            }}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <WorkspaceShell>
      <div className="crm-page">
        <div className="crm-heading">
          <div>
            <p className="eyebrow">WORKSPACE / ENGAGEMENTS</p>
            <h1>Engagements</h1>
            <p>Manage client assignments and leasing projects.</p>
          </div>

          <Button onClick={openAddForm}>+ New Engagement</Button>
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
            <div className="crm-stat-label">Total Engagements</div>
            <div className="crm-stat-value">{engagements.length}</div>
            <div className="crm-stat-note">All client assignments</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Active Engagements</div>
            <div className="crm-stat-value">{activeCount}</div>
            <div className="crm-stat-note">Currently in progress</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Draft Engagements</div>
            <div className="crm-stat-value">{draftCount}</div>
            <div className="crm-stat-note">Awaiting activation</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Completed</div>
            <div className="crm-stat-value">{completedCount}</div>
            <div className="crm-stat-note">Successfully completed</div>
          </Card>
        </div>

        <Card
          title="Engagement Directory"
          description="Track and manage all client assignments."
        >
          <div className="crm-toolbar">
            <Input
              placeholder="Search title, client, company or consultant..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <div className="crm-filter">
              <Select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: "All Statuses", value: "All" },
                  ...engagementStatuses,
                ]}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "24px" }}>Loading engagements...</p>
          ) : (
            <DataTable
              columns={columns}
              data={filteredEngagements}
              pageSize={5}
              emptyMessage="No engagements found."
            />
          )}
        </Card>

        <Modal
          isOpen={formOpen}
          onClose={() => {
            if (!saving) {
              setFormOpen(false);
              resetForm();
            }
          }}
          title={editing ? "Edit Engagement" : "Create Engagement"}
          description="Enter the client assignment information."
          size="md"
        >
          <form onSubmit={handleSave}>
            <div className="crm-form-grid">
              <Input
                label="Engagement Title"
                placeholder="e.g. Mumbai Office Leasing"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />

              <div>
                <label className="crm-stat-label">Select Client</label>
                <Select
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  options={[
                    { label: "Choose a client", value: "" },
                    ...clients.map((client) => ({
                      label: `${client.name} — ${client.company}`,
                      value: client._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Engagement Type</label>
                <Select
                  value={engagementType}
                  onChange={(event) =>
                    setEngagementType(event.target.value as EngagementType)
                  }
                  options={engagementTypes}
                />
              </div>

              <Input
                label="Assigned Consultant"
                placeholder="Consultant name"
                value={consultant}
                onChange={(event) => setConsultant(event.target.value)}
              />

              <Input
                label="Start Date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />

              <Input
                label="Target Completion Date"
                type="date"
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
              />

              <div>
                <label className="crm-stat-label">Engagement Status</label>
                <Select
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as EngagementStatus)
                  }
                  options={engagementStatuses}
                />
              </div>

              <Input
                label="Notes"
                placeholder="Additional information"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>

            <div className="crm-modal-actions">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>

              <Button type="submit" loading={saving}>
                {editing ? "Save Changes" : "Create Engagement"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Engagement Details"
          description="Complete assignment information."
          size="md"
        >
          {selected && (
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <p className="crm-stat-label">Engagement Title</p>
                <strong>{selected.title}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Client</p>
                <strong>
                  {selected.client?.name} — {selected.client?.company}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Client Email</p>
                <strong>{selected.client?.email}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Engagement Type</p>
                <strong>{selected.engagementType}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Assigned Consultant</p>
                <strong>{selected.assignedConsultant || "Not assigned"}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Start Date</p>
                <strong>{formatDate(selected.startDate)}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Target Date</p>
                <strong>{formatDate(selected.targetDate)}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Status</p>
                <Badge variant={statusVariant(selected.status)}>
                  {selected.status}
                </Badge>
              </div>

              <div>
                <p className="crm-stat-label">Notes</p>
                <strong>{selected.notes || "No notes provided"}</strong>
              </div>

              <div className="crm-modal-actions">
                <Button
                  variant="outline"
                  onClick={() => openEditForm(selected)}
                >
                  <Pencil size={15} /> Edit Engagement
                </Button>

                <Button
                  variant="danger"
                  onClick={() => {
                    setDetailsOpen(false);
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 size={15} /> Delete
                </Button>
              </div>
            </div>
          )}
        </Modal>

        <Modal
          isOpen={deleteOpen}
          onClose={() => {
            if (!saving) setDeleteOpen(false);
          }}
          title="Delete Engagement"
          description="This action cannot be undone."
          size="sm"
        >
          <p>
            Are you sure you want to delete{" "}
            <strong>{selected?.title}</strong>?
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
              onClick={handleDelete}
            >
              Delete Engagement
            </Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
