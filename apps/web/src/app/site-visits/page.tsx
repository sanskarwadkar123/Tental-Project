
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

type VisitStatus = "Scheduled" | "Completed" | "Cancelled";

interface RelatedRecord {
  _id: string;
  name?: string;
  title?: string;
  company?: string;
  propertyName?: string;
  propertyType?: string;
  city?: string;
  locality?: string;
  monthlyRent?: number;
}

interface ConsultantRecord { _id: string; name: string }

interface SiteVisit {
  _id: string;
  id: string;
  property: RelatedRecord;
  requirement: RelatedRecord;
  client: RelatedRecord;
  engagement: RelatedRecord;
  assignedConsultant: string;
  visitDate: string;
  startTime: string;
  durationMinutes: number;
  status: VisitStatus;
  clientFeedback?: string;
  internalNotes?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const statusOptions = [
  { label: "Scheduled", value: "Scheduled" },
  { label: "Completed", value: "Completed" },
  { label: "Cancelled", value: "Cancelled" },
];

function getId(value: string | RelatedRecord) {
  return typeof value === "string" ? value : value?._id || "";
}

function getName(item: RelatedRecord) {
  return item?.name || item?.title || item?.propertyName || "Unnamed";
}

function mapVisit(item: SiteVisit): SiteVisit {
  return { ...item, id: item._id };
}

function formatDate(value: string) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusVariant(status: VisitStatus) {
  switch (status) {
    case "Scheduled":
      return "info";
    case "Completed":
      return "success";
    default:
      return "neutral";
  }
}

export default function SiteVisitsPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [clients, setClients] = useState<RelatedRecord[]>([]);
  const [engagements, setEngagements] = useState<RelatedRecord[]>([]);
  const [requirements, setRequirements] = useState<RelatedRecord[]>([]);
  const [properties, setProperties] = useState<RelatedRecord[]>([]);
  const [consultants, setConsultants] = useState<ConsultantRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [formOpen, setFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selected, setSelected] = useState<SiteVisit | null>(null);
  const [editing, setEditing] = useState<SiteVisit | null>(null);

  const [property, setProperty] = useState("");
  const [requirement, setRequirement] = useState("");
  const [client, setClient] = useState("");
  const [engagement, setEngagement] = useState("");
  const [assignedConsultant, setAssignedConsultant] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [status, setStatus] = useState<VisitStatus>("Scheduled");
  const [clientFeedback, setClientFeedback] = useState("");
  const [internalNotes, setInternalNotes] = useState("");

  async function requestData(endpoint: string) {
    const response = await apiFetch(`${API_URL}/${endpoint}`);
    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || `Unable to load ${endpoint}.`);
    }

    return result.data || [];
  }

  async function loadAll() {
    try {
      setError("");

      if (!API_URL) throw new Error("API URL is not configured.");

      const [visitData, clientData, engagementData, requirementData, propertyData, consultantData] =
        await Promise.all([
          requestData("site-visits"),
          requestData("clients"),
          requestData("engagements"),
          requestData("requirements"),
          requestData("properties"),
          canManage ? requestData("engagements/consultants") : Promise.resolve([]),
        ]);

      setVisits(visitData.map(mapVisit));
      setClients(clientData);
      setEngagements(engagementData);
      setRequirements(requirementData);
      setProperties(propertyData);
      setConsultants(consultantData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load site visits.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredVisits = useMemo(() => {
    return visits.filter(item => {
      const searchText = [
        getName(item.property),
        getName(item.client),
        getName(item.requirement),
        getName(item.engagement),
        item.assignedConsultant,
        item.startTime,
      ].join(" ").toLowerCase();

      return (
        searchText.includes(search.toLowerCase()) &&
        (statusFilter === "All" || item.status === statusFilter)
      );
    });
  }, [visits, search, statusFilter]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcomingCount = visits.filter(item =>
    item.status === "Scheduled" &&
    new Date(item.visitDate).getTime() >= today.getTime()
  ).length;

  const completedCount = visits.filter(item => item.status === "Completed").length;
  const cancelledCount = visits.filter(item => item.status === "Cancelled").length;

  function resetForm() {
    setProperty("");
    setRequirement("");
    setClient("");
    setEngagement("");
    setAssignedConsultant("");
    setVisitDate("");
    setStartTime("10:00");
    setDurationMinutes("60");
    setStatus("Scheduled");
    setClientFeedback("");
    setInternalNotes("");
    setEditing(null);
  }

  function openAddForm() {
    resetForm();
    setError("");
    setFormOpen(true);
  }

  function openEditForm(item: SiteVisit) {
    setEditing(item);
    setProperty(getId(item.property));
    setRequirement(getId(item.requirement));
    setClient(getId(item.client));
    setEngagement(getId(item.engagement));
    setAssignedConsultant(item.assignedConsultant);
    setVisitDate(item.visitDate.slice(0, 10));
    setStartTime(item.startTime);
    setDurationMinutes(String(item.durationMinutes));
    setStatus(item.status);
    setClientFeedback(item.clientFeedback || "");
    setInternalNotes(item.internalNotes || "");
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
        property,
        requirement,
        client,
        engagement,
        assignedConsultant,
        visitDate: new Date(`${visitDate}T00:00:00`).toISOString(),
        startTime,
        durationMinutes: Number(durationMinutes),
        status,
        ...(clientFeedback ? { clientFeedback } : {}),
        ...(internalNotes ? { internalNotes } : {}),
      };

      const response = await apiFetch(
        editing
          ? `${API_URL}/site-visits/${editing._id}`
          : `${API_URL}/site-visits`,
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

        throw new Error(firstError || result.message || "Unable to save site visit.");
      }

      await loadAll();
      setFormOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save site visit.");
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
        `${API_URL}/site-visits/${selected._id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete site visit.");
      }

      setVisits(previous => previous.filter(item => item._id !== selected._id));
      setDeleteOpen(false);
      setDetailsOpen(false);
      setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete site visit.");
    } finally {
      setSaving(false);
    }
  }

  const columns: DataTableColumn<SiteVisit>[] = [
    {
      key: "property",
      label: "Property",
      render: item => (
        <div>
          <strong>{getName(item.property)}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.property?.locality}, {item.property?.city}
          </div>
        </div>
      ),
    },
    {
      key: "client",
      label: "Client",
      render: item => (
        <div>
          <strong>{getName(item.client)}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.client?.company || ""}
          </div>
        </div>
      ),
    },
    {
      key: "visitDate",
      label: "Date & Time",
      render: item => (
        <div>
          <strong>{formatDate(item.visitDate)}</strong>
          <div style={{ fontSize: "12px", opacity: 0.65 }}>
            {item.startTime} · {item.durationMinutes} min
          </div>
        </div>
      ),
    },
    { key: "assignedConsultant", label: "Consultant" },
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
            title="View site visit"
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
            title="Edit site visit"
            onClick={() => openEditForm(item)}
          >
            <Pencil size={16} />
          </Button>}

          {canDelete && <Button
            variant="ghost"
            title="Delete site visit"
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
            <p className="eyebrow">WORKSPACE / OPERATIONS</p>
            {["Admin","Super Admin","Consultant","Tenant"].includes(user?.role || "") && <a href="/enquiries">Listing visits &amp; availability →</a>}
            <h1>Site Visits</h1>
            <p>Schedule property inspections and manage client visits.</p>
          </div>
          {canManage && <Button onClick={openAddForm}>+ Schedule Visit</Button>}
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
            <div className="crm-stat-label">Total Visits</div>
            <div className="crm-stat-value">{visits.length}</div>
            <div className="crm-stat-note">All recorded site visits</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Upcoming</div>
            <div className="crm-stat-value">{upcomingCount}</div>
            <div className="crm-stat-note">Scheduled future visits</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Completed</div>
            <div className="crm-stat-value">{completedCount}</div>
            <div className="crm-stat-note">Successfully completed</div>
          </Card>

          <Card>
            <div className="crm-stat-label">Cancelled</div>
            <div className="crm-stat-value">{cancelledCount}</div>
            <div className="crm-stat-note">Cancelled visits</div>
          </Card>
        </div>

        <Card
          title="Visit Directory"
          description="Search, view and manage scheduled property inspections."
        >
          <div className="crm-toolbar">
            <Input
              placeholder="Search property, client or consultant..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <div className="crm-filter">
              <Select
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                options={[
                  { label: "All Statuses", value: "All" },
                  ...statusOptions,
                ]}
              />
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "24px" }}>Loading site visits...</p>
          ) : (
            <DataTable
              columns={columns}
              data={filteredVisits}
              pageSize={5}
              emptyMessage="No site visits found."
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
          title={editing ? "Edit Site Visit" : "Schedule Site Visit"}
          description="Enter the property, client and visit schedule details."
          size="lg"
        >
          <form onSubmit={handleSave}>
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

            <div className="crm-form-grid">
              <div>
                <label className="crm-stat-label">Client</label>
                <Select
                  value={client}
                  onChange={event => setClient(event.target.value)}
                  options={[
                    { label: "Select Client", value: "" },
                    ...clients.map(item => ({
                      label: `${getName(item)}${item.company ? ` — ${item.company}` : ""}`,
                      value: item._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Engagement</label>
                <Select
                  value={engagement}
                  onChange={event => setEngagement(event.target.value)}
                  options={[
                    { label: "Select Engagement", value: "" },
                    ...engagements.map(item => ({
                      label: getName(item),
                      value: item._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Requirement</label>
                <Select
                  value={requirement}
                  onChange={event => setRequirement(event.target.value)}
                  options={[
                    { label: "Select Requirement", value: "" },
                    ...requirements.map(item => ({
                      label: getName(item),
                      value: item._id,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="crm-stat-label">Property</label>
                <Select
                  value={property}
                  onChange={event => setProperty(event.target.value)}
                  options={[
                    { label: "Select Property", value: "" },
                    ...properties.map(item => ({
                      label: `${getName(item)}${item.city ? ` — ${item.city}` : ""}`,
                      value: item._id,
                    })),
                  ]}
                />
              </div>

              <Select
                label="Assigned Consultant"
                value={assignedConsultant}
                onChange={event => setAssignedConsultant(event.target.value)}
                options={[
                  { label: "Select consultant", value: "" },
                  ...consultants.map(person => ({ label: person.name, value: person.name })),
                ]}
                required
              />

              <Input
                label="Visit Date"
                type="date"
                value={visitDate}
                onChange={event => setVisitDate(event.target.value)}
                required
              />

              <Input
                label="Start Time"
                type="time"
                value={startTime}
                onChange={event => setStartTime(event.target.value)}
                required
              />

              <Input
                label="Duration (minutes)"
                type="number"
                min="15"
                max="480"
                value={durationMinutes}
                onChange={event => setDurationMinutes(event.target.value)}
                required
              />

              <div>
                <label className="crm-stat-label">Visit Status</label>
                <Select
                  value={status}
                  onChange={event => setStatus(event.target.value as VisitStatus)}
                  options={statusOptions}
                />
              </div>
            </div>

            <div style={{ marginTop: "16px" }}>
              <label className="crm-stat-label">Client Feedback</label>
              <textarea
                value={clientFeedback}
                onChange={event => setClientFeedback(event.target.value)}
                placeholder="Record the client's feedback after the visit..."
                rows={3}
                style={{
                  width: "100%",
                  marginTop: "8px",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color, #343b4b)",
                  background: "var(--surface-secondary, #171e2b)",
                  color: "inherit",
                  resize: "vertical",
                }}
              />
            </div>

            <div style={{ marginTop: "16px" }}>
              <label className="crm-stat-label">Internal Notes</label>
              <textarea
                value={internalNotes}
                onChange={event => setInternalNotes(event.target.value)}
                placeholder="Internal observations and follow-up notes..."
                rows={3}
                style={{
                  width: "100%",
                  marginTop: "8px",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color, #343b4b)",
                  background: "var(--surface-secondary, #171e2b)",
                  color: "inherit",
                  resize: "vertical",
                }}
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
                {editing ? "Save Changes" : "Schedule Visit"}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Site Visit Details"
          description="Complete property inspection and client visit information."
          size="lg"
        >
          {selected && (
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <p className="crm-stat-label">Property</p>
                <strong>{getName(selected.property)}</strong>
                <p>
                  {selected.property?.locality}, {selected.property?.city}
                </p>
              </div>

              <div>
                <p className="crm-stat-label">Client and Engagement</p>
                <strong>{getName(selected.client)}</strong>
                <p>{getName(selected.engagement)}</p>
              </div>

              <div>
                <p className="crm-stat-label">Requirement</p>
                <strong>{getName(selected.requirement)}</strong>
              </div>

              <div>
                <p className="crm-stat-label">Schedule</p>
                <strong>
                  {formatDate(selected.visitDate)} at {selected.startTime}
                </strong>
                <p>Duration: {selected.durationMinutes} minutes</p>
              </div>

              <div>
                <p className="crm-stat-label">Consultant and Status</p>
                <strong>{selected.assignedConsultant}</strong>
                <p>
                  <Badge variant={statusVariant(selected.status)}>
                    {selected.status}
                  </Badge>
                </p>
              </div>

              <div>
                <p className="crm-stat-label">Client Feedback</p>
                <p>{selected.clientFeedback || "No feedback recorded."}</p>
              </div>

              <div>
                <p className="crm-stat-label">Internal Notes</p>
                <p>{selected.internalNotes || "No internal notes."}</p>
              </div>

              <div className="crm-modal-actions">
                {canManage && <Button
                  variant="outline"
                  onClick={() => openEditForm(selected)}
                >
                  <Pencil size={15} /> Edit Visit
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
          title="Delete Site Visit"
          description="This action cannot be undone."
          size="sm"
        >
          <p>
            Are you sure you want to delete the visit for{" "}
            <strong>{selected ? getName(selected.property) : "this property"}</strong>?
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
              Delete Visit
            </Button>
          </div>
        </Modal>
      </div>
    </WorkspaceShell>
  );
}
