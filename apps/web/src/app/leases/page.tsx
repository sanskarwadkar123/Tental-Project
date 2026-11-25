
"use client";

import { apiFetch } from "@/lib/api";

import { useCallback, useEffect, useState } from "react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canDeleteRecords, canManageRecords } from "@/lib/permissions";
import LeaseMonitoring from "./lease-monitoring";

const API = process.env.NEXT_PUBLIC_API_URL;

type Lease = {
  _id: string;
  title: string;
  leaseNumber: string;
  status: string;
  startDate: string;
  endDate?: string;
  possessionDate?: string;
  lockInEndDate?: string;
  renewalNoticeDate?: string;
  notes?: string;
  finalTerms?: {
    monthlyRent?: number;
    securityDeposit?: number;
    maintenanceCharges?: number;
    leaseDurationMonths?: number;
    lockInPeriodMonths?: number;
    rentFreePeriodMonths?: number;
    escalationPercentage?: number;
    brokerageFee?: number;
  };
  client?: { name?: string; companyName?: string };
  property?: { title?: string; name?: string };
  engagement?: { title?: string };
  negotiation?: { title?: string };
};

async function request(path: string) {
  const response = await apiFetch(`${API}${path}`);
  const result = await response.json();

  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Request failed");
  }

  return result;
}

export default function LeasesPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [selectedLease, setSelectedLease] = useState<Lease | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [saving, setSaving] = useState(false);
const [editing, setEditing] = useState(false);

const [editForm, setEditForm] = useState({
  title: "",
  startDate: "",
  endDate: "",
  possessionDate: "",
  renewalNoticeDate: "",
  notes: "",
});

  const loadLeases = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const result = await request("/leases");
      setLeases(result.data?.leases || result.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load leases");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

  const viewDetails = async (id: string) => {
    try {
      setDetailsLoading(true);
      const result = await request(`/leases/${id}`);
      const lease = result.data?.lease || result.data;
      setSelectedLease(lease);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load lease details");
    } finally {
      setDetailsLoading(false);
    }
  };
  const dateValue = (value?: string) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

const startEditing = () => {
  if (!selectedLease) return;

  setEditForm({
    title: selectedLease.title,
    startDate: dateValue(selectedLease.startDate),
    endDate: dateValue(selectedLease.endDate),
    possessionDate: dateValue(selectedLease.possessionDate),
    renewalNoticeDate: dateValue(selectedLease.renewalNoticeDate),
    notes: selectedLease.notes || "",
  });

  setEditing(true);
};

const saveChanges = async (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  if (!selectedLease) return;

  try {
    setSaving(true);
    setError("");

    const result = await apiFetch(`${API}/leases/${selectedLease._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...editForm,
        possessionDate: editForm.possessionDate || undefined,
        renewalNoticeDate: editForm.renewalNoticeDate || undefined,
      }),
    });

    const data = await result.json();

    if (!result.ok || data.success === false) {
      throw new Error(data.message || "Unable to update lease");
    }

    setSelectedLease(data.data?.lease || data.data);
    setEditing(false);
    await loadLeases();
  } catch (err) {
    setError(err instanceof Error ? err.message : "Update failed");
  } finally {
    setSaving(false);
  }
};

  const updateStatus = async (nextStatus: string) => {
    if (!selectedLease) return;

    if (!window.confirm(`Change lease status to ${nextStatus}?`)) return;

    try {
      setSaving(true);
      setError("");

      const response = await apiFetch(`${API}/leases/${selectedLease._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to update status");
      }

      setSelectedLease(result.data?.lease || result.data);
      await loadLeases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setSaving(false);
    }
  };
  const deleteLease = async () => {
    if (!selectedLease) return;

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${selectedLease.title}"?`
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError("");

      const response = await apiFetch(`${API}/leases/${selectedLease._id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to delete lease");
      }

      setSelectedLease(null);
      setEditing(false);
      await loadLeases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setSaving(false);
    }
  };
  const filtered = leases.filter((lease) => {
    const matchesSearch =
      `${lease.title} ${lease.leaseNumber}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = status === "All" || lease.status === status;
    return matchesSearch && matchesStatus;
  });

  const count = (value: string) =>
    leases.filter((lease) => lease.status === value).length;

  const money = (value?: number) =>
    value == null ? "—" : `₹${value.toLocaleString("en-IN")}`;

  const date = (value?: string) =>
    value ? new Date(value).toLocaleDateString("en-IN") : "—";

  return (
    <WorkspaceShell>
      <main style={{ padding: 28, color: "#e5e7eb", maxWidth: 1500, margin: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 700 }}>Lease Management</h1>
            <p style={{ color: "#94a3b8", marginTop: 8 }}>
              Manage lease agreements, terms, dates and status.
            </p>
          </div>
          <button onClick={loadLeases} style={buttonStyle}>Refresh</button>
        </div>

        <LeaseMonitoring />

        <section style={gridStyle}>
          {[
            ["Total Leases", leases.length],
            ["Draft", count("Draft")],
            ["Pending Signature", count("Pending Signature")],
            ["Active", count("Active")],
            ["Expired", count("Expired")],
          ].map(([label, value]) => (
            <div key={label} style={cardStyle}>
              <p style={{ color: "#94a3b8", fontSize: 13 }}>{label}</p>
              <h2 style={{ fontSize: 28, marginTop: 12 }}>{value}</h2>
            </div>
          ))}
        </section>

        <section style={{ ...cardStyle, marginTop: 24 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search leases..."
              style={inputStyle}
            />
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={inputStyle}>
              {["All", "Draft", "Pending Signature", "Active", "Expired", "Terminated", "Renewed"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <p>Loading leases...</p>
          ) : error ? (
            <p style={{ color: "#f87171" }}>{error}</p>
          ) : filtered.length === 0 ? (
            <p style={{ color: "#94a3b8", padding: 24, textAlign: "center" }}>No leases found.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 850 }}>
                <thead>
                  <tr>
                    {["Lease", "Lease Number", "Client", "Start Date", "Monthly Rent", "Status", "Action"].map((heading) => (
                      <th key={heading} style={thStyle}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((lease) => (
                    <tr key={lease._id}>
                      <td style={tdStyle}><strong>{lease.title}</strong></td>
                      <td style={tdStyle}>{lease.leaseNumber}</td>
                      <td style={tdStyle}>{lease.client?.companyName || lease.client?.name || "—"}</td>
                      <td style={tdStyle}>{date(lease.startDate)}</td>
                      <td style={tdStyle}>{money(lease.finalTerms?.monthlyRent)}</td>
                      <td style={tdStyle}><span style={badgeStyle}>{lease.status}</span></td>
                      <td style={tdStyle}>
                        <button onClick={() => viewDetails(lease._id)} style={smallButtonStyle}>
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {detailsLoading && (
          <p style={{ marginTop: 20, color: "#93c5fd" }}>Loading lease details...</p>
        )}

        {selectedLease && (
          <div style={overlayStyle} onClick={() => setSelectedLease(null)}>
            <section style={modalStyle} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 22, fontWeight: 700 }}>{selectedLease.title}</h2>
                  <p style={{ color: "#94a3b8", marginTop: 6 }}>{selectedLease.leaseNumber}</p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {canManage && <button onClick={startEditing} style={smallButtonStyle}>
                    Edit Lease
                  </button>}
                  {canDelete && <button
                    onClick={deleteLease}
                    disabled={saving}
                    style={{
                      ...smallButtonStyle,
                      background: "#991b1b",
                      opacity: saving ? 0.6 : 1,
                    }}
                  >
                    Delete Lease
                  </button>}
                  <button onClick={() => setSelectedLease(null)} style={closeButtonStyle}>
                    ✕
                  </button>
                </div>
              </div>

              {canManage && <div style={{ marginTop: 20 }}>
                <span style={badgeStyle}>{selectedLease.status}</span>
              </div>}

              <div style={{ marginTop: 20 }}>
                <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 10 }}>
                  Change Lease Status
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {["Draft", "Pending Signature", "Active", "Expired", "Terminated", "Renewed"].map((nextStatus) => (
                    <button
                      key={nextStatus}
                      disabled={saving || selectedLease.status === nextStatus}
                      onClick={() => updateStatus(nextStatus)}
                      style={{
                        ...smallButtonStyle,
                        background: selectedLease.status === nextStatus ? "#475569" : "#1e3a5f",
                        opacity: saving || selectedLease.status === nextStatus ? 0.6 : 1,
                      }}
                    >
                      {nextStatus}
                    </button>
                  ))}
                </div>
              </div>
              <h3 style={sectionTitle}>Related Records</h3>
              <div style={detailGrid}>
                <Detail label="Client" value={selectedLease.client?.companyName || selectedLease.client?.name} />
                <Detail label="Property" value={selectedLease.property?.title || selectedLease.property?.name} />
                <Detail label="Engagement" value={selectedLease.engagement?.title} />
                <Detail label="Negotiation" value={selectedLease.negotiation?.title} />
              </div>

              <h3 style={sectionTitle}>Lease Dates</h3>
              <div style={detailGrid}>
                <Detail label="Start Date" value={date(selectedLease.startDate)} />
                <Detail label="End Date" value={date(selectedLease.endDate)} />
                <Detail label="Possession Date" value={date(selectedLease.possessionDate)} />
                <Detail label="Lock-in End Date" value={date(selectedLease.lockInEndDate)} />
                <Detail label="Renewal Notice Date" value={date(selectedLease.renewalNoticeDate)} />
              </div>

              <h3 style={sectionTitle}>Financial Terms</h3>
              <div style={detailGrid}>
                <Detail label="Monthly Rent" value={money(selectedLease.finalTerms?.monthlyRent)} />
                <Detail label="Security Deposit" value={money(selectedLease.finalTerms?.securityDeposit)} />
                <Detail label="Maintenance" value={money(selectedLease.finalTerms?.maintenanceCharges)} />
                <Detail label="Brokerage" value={money(selectedLease.finalTerms?.brokerageFee)} />
                <Detail label="Lease Duration" value={selectedLease.finalTerms?.leaseDurationMonths != null ? `${selectedLease.finalTerms.leaseDurationMonths} months` : undefined} />
                <Detail label="Lock-in Period" value={selectedLease.finalTerms?.lockInPeriodMonths != null ? `${selectedLease.finalTerms.lockInPeriodMonths} months` : undefined} />
                <Detail label="Rent-free Period" value={selectedLease.finalTerms?.rentFreePeriodMonths != null ? `${selectedLease.finalTerms.rentFreePeriodMonths} months` : undefined} />
                <Detail label="Escalation" value={selectedLease.finalTerms?.escalationPercentage != null ? `${selectedLease.finalTerms.escalationPercentage}%` : undefined} />
              </div>

                      {editing && selectedLease && (
          <div style={overlayStyle}>
            <form
              onSubmit={saveChanges}
              onClick={(event) => event.stopPropagation()}
              style={modalStyle}
            >
              <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>
                Edit Lease Information
              </h2>

              <div style={detailGrid}>
                {[
                  ["Lease Title", "title", "text"],
                  ["Start Date", "startDate", "date"],
                  ["End Date", "endDate", "date"],
                  ["Possession Date", "possessionDate", "date"],
                  ["Renewal Notice Date", "renewalNoticeDate", "date"],
                ].map(([label, key, type]) => (
                  <label key={key} style={{ color: "#94a3b8", fontSize: 12 }}>
                    {label}
                    <input
                      type={type}
                      required={key === "title" || key === "startDate" || key === "endDate"}
                      value={editForm[key as keyof typeof editForm]}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          [key]: event.target.value,
                        }))
                      }
                      style={{ ...inputStyle, width: "100%", marginTop: 8 }}
                    />
                  </label>
                ))}
              </div>

              <label style={{ display: "block", marginTop: 16, color: "#94a3b8", fontSize: 12 }}>
                Notes
                <textarea
                  rows={3}
                  value={editForm.notes}
                  onChange={(event) =>
                    setEditForm((previous) => ({
                      ...previous,
                      notes: event.target.value,
                    }))
                  }
                  style={{ ...inputStyle, width: "100%", marginTop: 8 }}
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  style={closeButtonStyle}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} style={smallButtonStyle}>
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        )}
{selectedLease.notes && (
                <>
                  <h3 style={sectionTitle}>Notes</h3>
                  <p style={{ color: "#cbd5e1" }}>{selectedLease.notes}</p>
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </WorkspaceShell>
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <div style={{ background: "#0b1220", borderRadius: 8, padding: 13 }}>
      <p style={{ color: "#94a3b8", fontSize: 12 }}>{label}</p>
      <p style={{ marginTop: 7, fontWeight: 600 }}>{value || "—"}</p>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#111827", border: "1px solid #263244", borderRadius: 12, padding: 20,
};

const gridStyle: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
  gap: 16, marginTop: 28,
};

const detailGrid: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12,
};

const inputStyle: React.CSSProperties = {
  background: "#0b1220", color: "#e5e7eb", border: "1px solid #334155",
  borderRadius: 8, padding: "11px 14px",
};

const buttonStyle: React.CSSProperties = {
  background: "#2563eb", color: "white", border: 0, borderRadius: 8,
  padding: "10px 18px", cursor: "pointer",
};

const smallButtonStyle: React.CSSProperties = {
  ...buttonStyle, padding: "7px 12px", fontSize: 12,
};

const thStyle: React.CSSProperties = {
  textAlign: "left", padding: 14, color: "#94a3b8",
  borderBottom: "1px solid #334155", fontSize: 13,
};

const tdStyle: React.CSSProperties = {
  padding: 14, borderBottom: "1px solid #263244", fontSize: 14,
};

const badgeStyle: React.CSSProperties = {
  background: "#1e3a5f", color: "#93c5fd", padding: "5px 10px",
  borderRadius: 20, fontSize: 12,
};

const overlayStyle: React.CSSProperties = {
  position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.75)",
  display: "flex", justifyContent: "center", alignItems: "center", padding: 20,
};

const modalStyle: React.CSSProperties = {
  width: "100%", maxWidth: 850, maxHeight: "90vh", overflowY: "auto",
  background: "#111827", border: "1px solid #334155", borderRadius: 14, padding: 24,
};

const closeButtonStyle: React.CSSProperties = {
  background: "#263244", color: "white", border: 0, borderRadius: 8,
  padding: "8px 12px", cursor: "pointer", height: 36,
};

const sectionTitle: React.CSSProperties = {
  fontSize: 16, fontWeight: 700, marginTop: 25, marginBottom: 13,
};




