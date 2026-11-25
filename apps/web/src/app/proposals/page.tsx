"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useState } from "react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canDeleteRecords, canManageRecords } from "@/lib/permissions";

const API = process.env.NEXT_PUBLIC_API_URL;

type Proposal = {
  _id: string;
  proposalNumber: string;
  client: { _id: string; name?: string; companyName?: string };
  engagement: { _id: string; title: string };
  requirement: { _id: string; title: string };
  property: { _id: string; propertyName: string; city?: string };
  monthlyRent: number;
  securityDeposit: number;
  maintenanceCharges: number;
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  brokerageFee: number;
  validUntil: string;
  status: string;
  notes?: string;
};

type Option = { _id: string; [key: string]: any };

const emptyForm = {
  proposalNumber: "",
  client: "",
  engagement: "",
  requirement: "",
  property: "",
  monthlyRent: "",
  securityDeposit: "",
  maintenanceCharges: "0",
  leaseDurationMonths: "60",
  lockInPeriodMonths: "36",
  rentFreePeriodMonths: "0",
  rentEscalationPercentage: "5",
  brokerageFee: "0",
  validUntil: "",
  status: "Draft",
  notes: "",
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function ProposalsPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [clients, setClients] = useState<Option[]>([]);
  const [engagements, setEngagements] = useState<Option[]>([]);
  const [requirements, setRequirements] = useState<Option[]>([]);
  const [properties, setProperties] = useState<Option[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Proposal | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showDelete, setShowDelete] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function request(path: string, options?: RequestInit) {
    const response = await apiFetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.message || result.error || "Request failed");
    }

    return result;
  }

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [p, c, e, r, propertiesResult] = await Promise.all([
        request("/proposals"),
        request("/clients"),
        request("/engagements"),
        request("/requirements"),
        request("/properties"),
      ]);

      setProposals(p.data || []);
      setClients(c.data || []);
      setEngagements(e.data || []);
      setRequirements(r.data || []);
      setProperties(propertiesResult.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function updateField(name: string, value: string) {
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  function openEdit(proposal: Proposal) {
    setEditingId(proposal._id);
    setForm({
      proposalNumber: proposal.proposalNumber || "",
      client: proposal.client?._id || "",
      engagement: proposal.engagement?._id || "",
      requirement: proposal.requirement?._id || "",
      property: proposal.property?._id || "",
      monthlyRent: String(proposal.monthlyRent ?? ""),
      securityDeposit: String(proposal.securityDeposit ?? ""),
      maintenanceCharges: String(proposal.maintenanceCharges ?? 0),
      leaseDurationMonths: String(proposal.leaseDurationMonths ?? 60),
      lockInPeriodMonths: String(proposal.lockInPeriodMonths ?? 0),
      rentFreePeriodMonths: String(proposal.rentFreePeriodMonths ?? 0),
      rentEscalationPercentage: String(proposal.rentEscalationPercentage ?? 0),
      brokerageFee: String(proposal.brokerageFee ?? 0),
      validUntil: proposal.validUntil?.slice(0, 10) || "",
      status: proposal.status || "Draft",
      notes: proposal.notes || "",
    });
    setError("");
    setShowForm(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!form.client || !form.engagement || !form.requirement || !form.property) {
      setError("Please select a client, engagement, requirement and property.");
      return;
    }

    if (Number(form.lockInPeriodMonths) > Number(form.leaseDurationMonths)) {
      setError("Lock-in period cannot exceed lease duration.");
      return;
    }

    if (Number(form.rentFreePeriodMonths) > Number(form.leaseDurationMonths)) {
      setError("Rent-free period cannot exceed lease duration.");
      return;
    }

    const payload = {
      ...form,
      title: `Proposal ${form.proposalNumber}`,
      monthlyRent: Number(form.monthlyRent),
      securityDeposit: Number(form.securityDeposit),
      maintenanceCharges: Number(form.maintenanceCharges),
      leaseDurationMonths: Number(form.leaseDurationMonths),
      lockInPeriodMonths: Number(form.lockInPeriodMonths),
      rentFreePeriodMonths: Number(form.rentFreePeriodMonths),
      rentEscalationPercentage: Number(form.rentEscalationPercentage),
      brokerageFee: Number(form.brokerageFee),
    };

    setSaving(true);

    try {
      if (editingId) {
        await request(`/proposals/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await request("/proposals", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save proposal");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await request(`/proposals/${id}`, { method: "DELETE" });
      setShowDelete(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete proposal");
    }
  }

  const filtered = proposals.filter((proposal) => {
    const searchText = [
      proposal.proposalNumber,
      proposal.client?.name,
      proposal.client?.companyName,
      proposal.property?.propertyName,
      proposal.property?.city,
    ].join(" ").toLowerCase();

    return (
      searchText.includes(search.toLowerCase()) &&
      (statusFilter === "All" || proposal.status === statusFilter)
    );
  });

  const stats = [
    { label: "Total Proposals", value: proposals.length },
    { label: "Draft", value: proposals.filter((p) => p.status === "Draft").length },
    { label: "Sent", value: proposals.filter((p) => p.status === "Sent").length },
    { label: "Accepted", value: proposals.filter((p) => p.status === "Accepted").length },
  ];

  const fieldStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 8,
    border: "1px solid #354052",
    background: "#111827",
    color: "#f9fafb",
    marginTop: 6,
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    color: "#cbd5e1",
    fontSize: 13,
    marginBottom: 14,
  };

  function field(
    label: string,
    name: keyof typeof emptyForm,
    type = "text",
    required = false
  ) {
    return (
      <label style={labelStyle}>
        {label}
        <input
          style={fieldStyle}
          type={type}
          value={form[name]}
          required={required}
          onChange={(event) => updateField(name, event.target.value)}
        />
      </label>
    );
  }

  function selectField(
    label: string,
    name: keyof typeof emptyForm,
    options: { value: string; label: string }[]
  ) {
    return (
      <label style={labelStyle}>
        {label}
        <select
          style={fieldStyle}
          value={form[name]}
          onChange={(event) => updateField(name, event.target.value)}
          required
        >
          <option value="">Choose {label}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const buttonStyle: React.CSSProperties = {
    padding: "9px 15px",
    borderRadius: 8,
    border: "1px solid #354052",
    background: "#1e293b",
    color: "#f8fafc",
    cursor: "pointer",
  };

  return (
    <WorkspaceShell>
      <main style={{ padding: 24, color: "#f8fafc" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 700 }}>Proposals</h1>
            <p style={{ color: "#94a3b8", marginTop: 6 }}>
              Create and manage commercial leasing proposals.
            </p>
          </div>
          {canManage && <button style={{ ...buttonStyle, background: "#2563eb" }} onClick={openCreate}>
            + Create Proposal
          </button>}
        </div>

        {error && !showForm && (
          <p style={{ color: "#fca5a5", marginTop: 16 }}>{error}</p>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 14, marginTop: 24 }}>
          {stats.map((stat) => (
            <div key={stat.label} style={{ background: "#172033", border: "1px solid #293548", borderRadius: 12, padding: 18 }}>
              <p style={{ color: "#94a3b8", fontSize: 13 }}>{stat.label}</p>
              <p style={{ fontSize: 27, fontWeight: 700, marginTop: 8 }}>{stat.value}</p>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "24px 0" }}>
          <input
            style={{ ...fieldStyle, maxWidth: 360, marginTop: 0 }}
            placeholder="Search proposals, clients or properties..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            style={{ ...fieldStyle, maxWidth: 200, marginTop: 0 }}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            {["All", "Draft", "Sent", "Under Review", "Accepted", "Rejected", "Expired"].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <p style={{ color: "#94a3b8" }}>Loading proposals...</p>
        ) : (
          <div style={{ overflowX: "auto", border: "1px solid #293548", borderRadius: 12 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 850 }}>
              <thead>
                <tr style={{ background: "#172033", textAlign: "left" }}>
                  {["Proposal", "Client", "Property", "Monthly Rent", "Valid Until", "Status", "Actions"].map((heading) => (
                    <th key={heading} style={{ padding: 14, color: "#94a3b8", fontSize: 12 }}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((proposal) => (
                  <tr key={proposal._id} style={{ borderTop: "1px solid #293548" }}>
                    <td style={{ padding: 14 }}>{proposal.proposalNumber}</td>
                    <td style={{ padding: 14 }}>{proposal.client?.companyName || proposal.client?.name || "—"}</td>
                    <td style={{ padding: 14 }}>{proposal.property?.propertyName || "—"}</td>
                    <td style={{ padding: 14 }}>{money(proposal.monthlyRent)}</td>
                    <td style={{ padding: 14 }}>{proposal.validUntil?.slice(0, 10) || "—"}</td>
                    <td style={{ padding: 14 }}>
                      <span style={{ color: proposal.status === "Accepted" ? "#86efac" : proposal.status === "Rejected" ? "#fca5a5" : "#93c5fd" }}>
                        {proposal.status}
                      </span>
                    </td>
                    <td style={{ padding: 14, whiteSpace: "nowrap" }}>
                      <button style={buttonStyle} onClick={() => setSelected(proposal)}>View</button>{" "}
                      {canManage && <button style={buttonStyle} onClick={() => openEdit(proposal)}>Edit</button>}{" "}
                      {canDelete && <button style={buttonStyle} onClick={() => setShowDelete(proposal._id)}>Delete</button>}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#94a3b8" }}>No proposals found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {showForm && (
          <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "#000b", display: "flex", justifyContent: "center", alignItems: "center", padding: 16 }}>
            <form onSubmit={handleSave} style={{ background: "#172033", border: "1px solid #354052", borderRadius: 14, padding: 24, width: "100%", maxWidth: 850, maxHeight: "90vh", overflowY: "auto" }}>
              <h2 style={{ fontSize: 21, fontWeight: 700, marginBottom: 20 }}>{editingId ? "Edit Proposal" : "Create Proposal"}</h2>
              {error && <p style={{ color: "#fca5a5", marginBottom: 14 }}>{error}</p>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "0 16px" }}>
                {field("Proposal Number", "proposalNumber", "text", true)}
                {selectField("Client", "client", clients.map((c) => ({ value: c._id, label: c.companyName || c.name || "Client" })))}
                {selectField("Engagement", "engagement", engagements.filter((e) => !form.client || String(e.client?._id || e.client) === form.client).map((e) => ({ value: e._id, label: e.title || "Engagement" })))}
                {selectField("Requirement", "requirement", requirements.filter((r) => (!form.client || String(r.client?._id || r.client) === form.client) && (!form.engagement || String(r.engagement?._id || r.engagement) === form.engagement)).map((r) => ({ value: r._id, label: r.title || "Requirement" })))}
                {selectField("Property", "property", properties.map((p) => ({ value: p._id, label: p.propertyName || "Property" })))}
                {field("Monthly Rent (INR)", "monthlyRent", "number", true)}
                {field("Security Deposit (INR)", "securityDeposit", "number", true)}
                {field("Maintenance Charges (INR)", "maintenanceCharges", "number")}
                {field("Lease Duration (Months)", "leaseDurationMonths", "number", true)}
                {field("Lock-in Period (Months)", "lockInPeriodMonths", "number")}
                {field("Rent-free Period (Months)", "rentFreePeriodMonths", "number")}
                {field("Rent Escalation (%)", "rentEscalationPercentage", "number")}
                {field("Brokerage Fee (INR)", "brokerageFee", "number")}
                {field("Valid Until", "validUntil", "date", true)}
                {selectField("Status", "status", ["Draft", "Sent", "Under Review", "Accepted", "Rejected", "Expired"].map((s) => ({ value: s, label: s })))}
              </div>
              <label style={labelStyle}>
                Notes
                <textarea style={{ ...fieldStyle, minHeight: 90 }} value={form.notes} onChange={(event) => updateField("notes", event.target.value)} />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button type="button" style={buttonStyle} onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" disabled={saving} style={{ ...buttonStyle, background: "#2563eb" }}>{saving ? "Saving..." : "Save Proposal"}</button>
              </div>
            </form>
          </div>
        )}

        {selected && (
          <div style={{ position: "fixed", inset: 0, zIndex: 110, background: "#000b", display: "flex", justifyContent: "center", alignItems: "center", padding: 16 }}>
            <div style={{ background: "#172033", border: "1px solid #354052", borderRadius: 14, padding: 24, width: "100%", maxWidth: 600 }}>
              <h2 style={{ fontSize: 21, fontWeight: 700 }}>{selected.proposalNumber}</h2>
              <p style={{ color: "#94a3b8", marginTop: 8 }}>{selected.client?.companyName || selected.client?.name}</p>
              <hr style={{ borderColor: "#354052", margin: "18px 0" }} />
              <p>Property: {selected.property?.propertyName}</p>
              <p>Monthly rent: {money(selected.monthlyRent)}</p>
              <p>Security deposit: {money(selected.securityDeposit)}</p>
              <p>Maintenance: {money(selected.maintenanceCharges)}</p>
              <p>Lease duration: {selected.leaseDurationMonths} months</p>
              <p>Lock-in: {selected.lockInPeriodMonths} months</p>
              <p>Rent escalation: {selected.rentEscalationPercentage}%</p>
              <p>Status: {selected.status}</p>
              <p>Valid until: {selected.validUntil?.slice(0, 10)}</p>
              <p style={{ marginTop: 12, color: "#94a3b8" }}>{selected.notes}</p>
              <div style={{ textAlign: "right", marginTop: 20 }}>
                <button style={buttonStyle} onClick={() => setSelected(null)}>Close</button>
              </div>
            </div>
          </div>
        )}

        {showDelete && (
          <div style={{ position: "fixed", inset: 0, zIndex: 120, background: "#000b", display: "flex", justifyContent: "center", alignItems: "center", padding: 16 }}>
            <div style={{ background: "#172033", border: "1px solid #354052", borderRadius: 14, padding: 24, width: "100%", maxWidth: 420 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Delete proposal?</h2>
              <p style={{ color: "#94a3b8", margin: "12px 0 20px" }}>This action cannot be undone.</p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button style={buttonStyle} onClick={() => setShowDelete(null)}>Cancel</button>
                {canDelete && <button style={{ ...buttonStyle, background: "#b91c1c" }} onClick={() => handleDelete(showDelete)}>Delete</button>}
              </div>
            </div>
          </div>
        )}
      </main>
    </WorkspaceShell>
  );
}


