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

type PropertyType = "Office" | "Retail" | "Industrial" | "Coworking" | "Other";
type RequirementStatus = "Draft" | "Active" | "On Hold" | "Fulfilled" | "Cancelled";

interface Client {
  _id: string;
  name: string;
  company: string;
  email: string;
}

interface Engagement {
  _id: string;
  title: string;
  client: Client | string;
  engagementType: string;
  status: string;
}

interface Requirement {
  id: string;
  _id: string;
  title: string;
  client: Client;
  engagement: {
    _id: string;
    title: string;
    engagementType: string;
    status: string;
  };
  propertyType: PropertyType;
  preferredLocation: string;
  minimumArea: number;
  maximumArea: number;
  minimumBudget: number;
  maximumBudget: number;
  employeeCount: number;
  moveInDate?: string;
  status: RequirementStatus;
  notes?: string;
  createdAt?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const propertyTypes = [
  { label: "Office", value: "Office" },
  { label: "Retail", value: "Retail" },
  { label: "Industrial", value: "Industrial" },
  { label: "Coworking", value: "Coworking" },
  { label: "Other", value: "Other" },
];

const statuses = [
  { label: "Draft", value: "Draft" },
  { label: "Active", value: "Active" },
  { label: "On Hold", value: "On Hold" },
  { label: "Fulfilled", value: "Fulfilled" },
  { label: "Cancelled", value: "Cancelled" },
];

function mapRequirement(item: Omit<Requirement, "id">): Requirement {
  return { ...item, id: item._id };
}

function formatDate(date?: string) {
  if (!date) return "Not specified";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function statusVariant(status: RequirementStatus) {
  switch (status) {
    case "Active":
      return "success";
    case "Fulfilled":
      return "info";
    case "On Hold":
      return "warning";
    default:
      return "neutral";
  }
}

export default function RequirementsPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [propertyFilter, setPropertyFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selected, setSelected] = useState<Requirement | null>(null);
  const [editing, setEditing] = useState<Requirement | null>(null);

  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [engagementId, setEngagementId] = useState("");
  const [propertyType, setPropertyType] = useState<PropertyType>("Office");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [minimumArea, setMinimumArea] = useState("");
  const [maximumArea, setMaximumArea] = useState("");
  const [minimumBudget, setMinimumBudget] = useState("");
  const [maximumBudget, setMaximumBudget] = useState("");
  const [employeeCount, setEmployeeCount] = useState("");
  const [moveInDate, setMoveInDate] = useState("");
  const [status, setStatus] = useState<RequirementStatus>("Draft");
  const [notes, setNotes] = useState("");

  async function loadData() {
    try {
      setError("");

      if (!API_URL) throw new Error("API URL is not configured.");

      const [requirementResponse, clientResponse, engagementResponse] =
        await Promise.all([
          apiFetch(`${API_URL}/requirements`),
          apiFetch(`${API_URL}/clients`),
          apiFetch(`${API_URL}/engagements`),
        ]);

      const [requirementResult, clientResult, engagementResult] =
        await Promise.all([
          requirementResponse.json(),
          clientResponse.json(),
          engagementResponse.json(),
        ]);

      if (!requirementResponse.ok || !requirementResult.success) {
        throw new Error(requirementResult.message || "Unable to load requirements.");
      }

      if (!clientResponse.ok || !clientResult.success) {
        throw new Error(clientResult.message || "Unable to load clients.");
      }

      if (!engagementResponse.ok || !engagementResult.success) {
        throw new Error(engagementResult.message || "Unable to load engagements.");
      }

      setRequirements(requirementResult.data.map(mapRequirement));
      setClients(clientResult.data);
      setEngagements(engagementResult.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load workspace data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const filteredEngagements = engagements.filter((item) => {
    const linkedClientId =
      typeof item.client === "string" ? item.client : item.client?._id;

    return linkedClientId === clientId;
  });

  const filteredRequirements = useMemo(() => {
    return requirements.filter((item) => {
      const searchText = [
        item.title,
        item.client?.name,
        item.client?.company,
        item.engagement?.title,
        item.preferredLocation,
        item.propertyType,
      ].join(" ").toLowerCase();

      return (
        searchText.includes(search.toLowerCase()) &&
        (statusFilter === "All" || item.status === statusFilter) &&
        (propertyFilter === "All" || item.propertyType === propertyFilter)
      );
    });
  }, [requirements, search, statusFilter, propertyFilter]);

  const activeCount = requirements.filter(item => item.status === "Active").length;
  const draftCount = requirements.filter(item => item.status === "Draft").length;
  const fulfilledCount = requirements.filter(item => item.status === "Fulfilled").length;

  function resetForm() {
    setTitle("");
    setClientId("");
    setEngagementId("");
    setPropertyType("Office");
    setPreferredLocation("");
    setMinimumArea("");
    setMaximumArea("");
    setMinimumBudget("");
    setMaximumBudget("");
    setEmployeeCount("");
    setMoveInDate("");
    setStatus("Draft");
    setNotes("");
    setEditing(null);
  }

  function openAddForm() {
    resetForm();
    setError("");
    setFormOpen(true);
  }

  function openEditForm(item: Requirement) {
    setEditing(item);
    setTitle(item.title);
    setClientId(item.client?._id || "");
    setEngagementId(item.engagement?._id || "");
    setPropertyType(item.propertyType);
    setPreferredLocation(item.preferredLocation);
    setMinimumArea(String(item.minimumArea));
    setMaximumArea(String(item.maximumArea));
    setMinimumBudget(String(item.minimumBudget));
    setMaximumBudget(String(item.maximumBudget));
    setEmployeeCount(String(item.employeeCount));
    setMoveInDate(item.moveInDate?.slice(0, 10) || "");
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

    if (!clientId || !engagementId) {
      setError("Please select both a client and an engagement.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        title,
        client: clientId,
        engagement: engagementId,
        propertyType,
        preferredLocation,
        minimumArea: Number(minimumArea),
        maximumArea: Number(maximumArea),
        minimumBudget: Number(minimumBudget),
        maximumBudget: Number(maximumBudget),
        employeeCount: Number(employeeCount),
        ...(moveInDate ? { moveInDate } : {}),
        status,
        notes,
      };

      const response = await apiFetch(
        editing
          ? `${API_URL}/requirements/${editing._id}`
          : `${API_URL}/requirements`,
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

        throw new Error(firstError || result.message || "Unable to save requirement.");
      }

      const saved = mapRequirement(result.data);

      if (editing) {
        setRequirements(previous =>
          previous.map(item => item._id === saved._id ? saved : item)
        );
      } else {
        setRequirements(previous => [saved, ...previous]);
      }

      setFormOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save requirement.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected || !API_URL) return;

    setSaving(true);
    setError("");

    try {
      const response = await apiFetch(
        `${API_URL}/requirements/${selected._id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete requirement.");
      }

      setRequirements(previous =>
        previous.filter(item => item._id !== selected._id)
      );

      setDeleteOpen(false);
      setDetailsOpen(false);
      setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete requirement.");
    } finally {
      setSaving(false);
    }
  }

  const columns: DataTableColumn<Requirement>[] = [
    { key: "title", label: "Requirement" },
    {
      key: "client",
      label: "Client",
      render: item => (
        <div>
          <strong>{item.client?.name || "Unknown client"}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.client?.company || ""}
          </div>
        </div>
      ),
    },
    { key: "propertyType", label: "Type" },
    { key: "preferredLocation", label: "Location" },
    {
      key: "maximumArea",
      label: "Area (sq. ft.)",
      render: item => `${item.minimumArea.toLocaleString("en-IN")} – ${item.maximumArea.toLocaleString("en-IN")}`,
    },
    {
      key: "maximumBudget",
      label: "Budget",
      render: item => formatCurrency(item.maximumBudget),
    },
    {
      key: "status",
      label: "Status",
      render: item => (
        <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
      ),
    },
    {
      key: "id",
      label: "Actions",
      render: item => (
        <div style={{ display: "flex", gap: "8px" }}>
          <Button
            variant="ghost"
            title="View requirement"
            onClick={() => {
              setSelected(item);
              setDetailsOpen(true);
              setError("");
            }}
          >
            <Eye size={16} />
          </Button>

          {canManage && <Button
            variant="ghost"
            title="Edit requirement"
            onClick={() => openEditForm(item)}
          >
            <Pencil size={16} />
          </Button>}

          {canDelete && <Button
            variant="ghost"
            title="Delete requirement"
            onClick={() => {
              setSelected(item);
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
            <p className="eyebrow">WORKSPACE / REQUIREMENTS</p>
            <h1>Requirements</h1>
            <p>Manage client space requirements and leasing preferences.</p>
          </div>
          {canManage && <Button onClick={openAddForm}>+ New Requirement</Button>}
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
            <div className="crm-stat-label">Total Requirements</div>
            <div className="crm-stat-value">{requirements.length}</div>
            <div className="crm-stat-note">All client requirements</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Active</div>
            <div className="crm-stat-value">{activeCount}</div>
            <div className="crm-stat-note">Currently being processed</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Draft</div>
            <div className="crm-stat-value">{draftCount}</div>
            <div className="crm-stat-note">Awaiting activation</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Fulfilled</div>
            <div className="crm-stat-value">{fulfilledCount}</div>
            <div className="crm-stat-note">Successfully fulfilled</div>
          </Card>
        </div>

        <Card
          title="Requirements Directory"
          description="Track and manage all client space requirements."
        >
          <div className="crm-toolbar">
            <Input
              placeholder="Search title, client or location..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <div className="crm-filter">
              <Select
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                options={[
                  { label: "All Statuses", value: "All" },
                  ...statuses,
                ]}
              />
            </div>

            <div className="crm-filter">
              <Select
                value={propertyFilter}
                onChange={event => setPropertyFilter(event.target.value)}
                options={[
                  { label: "All Property Types", value: "All" },
                  ...propertyTypes,
                ]}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "24px" }}>Loading requirements...</p>
          ) : (
            <DataTable
              columns={columns}
              data={filteredRequirements}
              pageSize={5}
              emptyMessage="No requirements found."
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
          title={editing ? "Edit Requirement" : "Create Requirement"}
          description="Enter the client's property requirements."
          size="lg"
        >
          <form onSubmit={handleSave}>
            <div className="crm-form-grid">
              <Input
                label="Requirement Title"
                placeholder="e.g. Mumbai Office Space"
                value={title}
                onChange={event => setTitle(event.target.value)}
                required
              />

              <div>
                <label className="crm-stat-label">Select Client</label>
                <Select
                  value={clientId}
                  onChange={event => {
                    setClientId(event.target.value);
                    setEngagementId("");
                  }}
                  options={[
                    { label: "Choose a client", value: "" },
                    ...clients.map(client => ({
                      label: `${client.name} — ${client.company}`,
                      value: client._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Select Engagement</label>
                <Select
                  value={engagementId}
                  onChange={event => setEngagementId(event.target.value)}
                  options={[
                    { label: "Choose an engagement", value: "" },
                    ...filteredEngagements.map(item => ({
                      label: item.title,
                      value: item._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Property Type</label>
                <Select
                  value={propertyType}
                  onChange={event => setPropertyType(event.target.value as PropertyType)}
                  options={propertyTypes}
                />
              </div>

              <Input
                label="Preferred Location"
                placeholder="e.g. Mumbai, Andheri East"
                value={preferredLocation}
                onChange={event => setPreferredLocation(event.target.value)}
                required
              />

              <Input
                label="Employee Count"
                type="number"
                min="1"
                value={employeeCount}
                onChange={event => setEmployeeCount(event.target.value)}
                required
              />

              <Input
                label="Minimum Area (sq. ft.)"
                type="number"
                min="1"
                value={minimumArea}
                onChange={event => setMinimumArea(event.target.value)}
                required
              />

              <Input
                label="Maximum Area (sq. ft.)"
                type="number"
                min="1"
                value={maximumArea}
                onChange={event => setMaximumArea(event.target.value)}
                required
              />

              <Input
                label="Minimum Budget (₹)"
                type="number"
                min="0"
                value={minimumBudget}
                onChange={event => setMinimumBudget(event.target.value)}
                required
              />

              <Input
                label="Maximum Budget (₹)"
                type="number"
                min="1"
                value={maximumBudget}
                onChange={event => setMaximumBudget(event.target.value)}
                required
              />

              <Input
                label="Expected Move-in Date"
                type="date"
                value={moveInDate}
                onChange={event => setMoveInDate(event.target.value)}
              />

              <div>
                <label className="crm-stat-label">Requirement Status</label>
                <Select
                  value={status}
                  onChange={event => setStatus(event.target.value as RequirementStatus)}
                  options={statuses}
                />
              </div>
            </div>

            <div style={{ marginTop: "16px" }}>
              <Input
                label="Additional Notes"
                placeholder="Parking, connectivity, amenities, etc."
                value={notes}
                onChange={event => setNotes(event.target.value)}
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
                {editing ? "Save Changes" : "Create Requirement"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Requirement Details"
          description="Complete client space requirement information."
          size="lg"
        >
          {selected && (
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <p className="crm-stat-label">Requirement Title</p>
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
                <p className="crm-stat-label">Engagement</p>
                <strong>{selected.engagement?.title}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Property Type and Location</p>
                <strong>{selected.propertyType} — {selected.preferredLocation}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Area Requirement</p>
                <strong>
                  {selected.minimumArea.toLocaleString("en-IN")} – {selected.maximumArea.toLocaleString("en-IN")} sq. ft.
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Budget Range</p>
                <strong>
                  {formatCurrency(selected.minimumBudget)} – {formatCurrency(selected.maximumBudget)}
                </strong>
              </div>

              <div>
                <p className="crm-stat-label">Employee Count</p>
                <strong>{selected.employeeCount}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Expected Move-in Date</p>
                <strong>{formatDate(selected.moveInDate)}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Status</p>
                <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
              </div>

              <div>
                <p className="crm-stat-label">Notes</p>
                <strong>{selected.notes || "No notes provided"}</strong>
              </div>

              <div className="crm-modal-actions">
                {canManage && <Button
                  variant="outline"
                  onClick={() => openEditForm(selected)}
                >
                  <Pencil size={15} /> Edit Requirement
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
          title="Delete Requirement"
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
              Delete Requirement
            </Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
