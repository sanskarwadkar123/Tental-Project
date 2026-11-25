"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useState } from "react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canDeleteRecords, canManageRecords } from "@/lib/permissions";

const API = process.env.NEXT_PUBLIC_API_URL;

type Option = {
  _id: string;
  [key: string]: any;
};

type FinancialResult = {
  baseRent: number;
  rentAfterFreePeriod: number;
  totalRent: number;
  totalMaintenance: number;
  securityDeposit: number;
  brokerageFee: number;
  additionalOneTimeCharges: number;
  totalLeaseCost: number;
  averageMonthlyCost: number;
  effectiveMonthlyCost: number;
};

type Analysis = {
  _id: string;
  title: string;
  client: Option;
  engagement: Option;
  requirement: Option;
  properties: Option[];
  propertyComparisons: {
    property: Option;
    financials: FinancialResult;
  }[];
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  escalationFrequencyMonths: number;
  brokerageFee: number;
  additionalOneTimeCharges: number;
  status: string;
  notes?: string;
};

const emptyForm = {
  title: "",
  client: "",
  engagement: "",
  requirement: "",
  properties: [] as string[],
  leaseDurationMonths: "60",
  lockInPeriodMonths: "36",
  rentFreePeriodMonths: "0",
  rentEscalationPercentage: "5",
  escalationFrequencyMonths: "12",
  brokerageFee: "0",
  additionalOneTimeCharges: "0",
  status: "Draft",
  notes: "",
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const cardStyle: React.CSSProperties = {
  background: "#172033",
  border: "1px solid #293548",
  borderRadius: 12,
  padding: 18,
};

const buttonStyle: React.CSSProperties = {
  padding: "9px 14px",
  borderRadius: 8,
  border: "1px solid #354052",
  background: "#1e293b",
  color: "#f8fafc",
  cursor: "pointer",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid #354052",
  background: "#111827",
  color: "#f8fafc",
  marginTop: 6,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  color: "#cbd5e1",
  fontSize: 13,
  marginBottom: 14,
};

export default function FinancialAnalysisPage() {
  const { user } = useAuth();
  const canManage = canManageRecords(user?.role);
  const canDelete = canDeleteRecords(user?.role);
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [clients, setClients] = useState<Option[]>([]);
  const [engagements, setEngagements] = useState<Option[]>([]);
  const [requirements, setRequirements] = useState<Option[]>([]);
  const [properties, setProperties] = useState<Option[]>([]);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Analysis | null>(null);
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
      const validationErrors = result.errors?.fieldErrors;
      const details = validationErrors
        ? Object.entries(validationErrors)
            .map(([key, value]) => `${key}: ${(value as string[]).join(", ")}`)
            .join("; ")
        : "";

      throw new Error(
        details || result.message || "Request failed"
      );
    }

    return result;
  }

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [a, c, e, r, p] = await Promise.all([
        request("/financial-analysis"),
        request("/clients"),
        request("/engagements"),
        request("/requirements"),
        request("/properties"),
      ]);

      setAnalyses(a.data || []);
      setClients(c.data || []);
      setEngagements(e.data || []);
      setRequirements(r.data || []);
      setProperties(p.data || []);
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

  function openEdit(item: Analysis) {
    setEditingId(item._id);

    setForm({
      title: item.title || "",
      client: item.client?._id || "",
      engagement: item.engagement?._id || "",
      requirement: item.requirement?._id || "",
      properties: (item.properties || []).map((p) => p._id),
      leaseDurationMonths: String(item.leaseDurationMonths),
      lockInPeriodMonths: String(item.lockInPeriodMonths),
      rentFreePeriodMonths: String(item.rentFreePeriodMonths),
      rentEscalationPercentage: String(item.rentEscalationPercentage),
      escalationFrequencyMonths: String(item.escalationFrequencyMonths),
      brokerageFee: String(item.brokerageFee),
      additionalOneTimeCharges: String(item.additionalOneTimeCharges),
      status: item.status,
      notes: item.notes || "",
    });

    setError("");
    setShowForm(true);
  }

  function toggleProperty(id: string) {
    setForm((previous) => ({
      ...previous,
      properties: previous.properties.includes(id)
        ? previous.properties.filter((item) => item !== id)
        : [...previous.properties, id],
    }));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (
      !form.client ||
      !form.engagement ||
      !form.requirement ||
      form.properties.length === 0
    ) {
      setError("Select a client, engagement, requirement and at least one property.");
      return;
    }

    if (
      Number(form.lockInPeriodMonths) > Number(form.leaseDurationMonths) ||
      Number(form.rentFreePeriodMonths) > Number(form.leaseDurationMonths)
    ) {
      setError("Lock-in and rent-free periods cannot exceed lease duration.");
      return;
    }

    const payload = {
      ...form,
      leaseDurationMonths: Number(form.leaseDurationMonths),
      lockInPeriodMonths: Number(form.lockInPeriodMonths),
      rentFreePeriodMonths: Number(form.rentFreePeriodMonths),
      rentEscalationPercentage: Number(form.rentEscalationPercentage),
      escalationFrequencyMonths: Number(form.escalationFrequencyMonths),
      brokerageFee: Number(form.brokerageFee),
      additionalOneTimeCharges: Number(form.additionalOneTimeCharges),
    };

    setSaving(true);

    try {
      if (editingId) {
        await request(`/financial-analysis/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await request("/financial-analysis", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save analysis.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await request(`/financial-analysis/${id}`, { method: "DELETE" });
      setShowDelete(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete analysis.");
    }
  }

  const filteredEngagements = engagements.filter(
    (e) => !form.client || String(e.client?._id || e.client) === form.client
  );

  const filteredRequirements = requirements.filter(
    (r) =>
      (!form.client || String(r.client?._id || r.client) === form.client) &&
      (!form.engagement || String(r.engagement?._id || r.engagement) === form.engagement)
  );

  const filteredAnalyses = analyses.filter((item) => {
    const text = [
      item.title,
      item.client?.companyName,
      item.client?.name,
      item.engagement?.title,
    ].join(" ").toLowerCase();

    return (
      text.includes(search.toLowerCase()) &&
      (statusFilter === "All" || item.status === statusFilter)
    );
  });

  const totalLeaseValue = analyses.reduce(
    (sum, item) =>
      sum +
      (item.propertyComparisons || []).reduce(
        (propertySum, comparison) =>
          propertySum + (comparison.financials?.totalLeaseCost || 0),
        0
      ),
    0
  );

  const totalProperties = analyses.reduce(
    (sum, item) => sum + (item.properties?.length || 0),
    0
  );

  const stats = [
    { label: "Total Analyses", value: analyses.length },
    { label: "Completed", value: analyses.filter((a) => a.status === "Completed").length },
    { label: "Properties Analysed", value: totalProperties },
    { label: "Combined Lease Cost", value: money(totalLeaseValue) },
  ];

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
          style={inputStyle}
          type={type}
          value={form[name] as string}
          required={required}
          min={type === "number" ? 0 : undefined}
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
          style={inputStyle}
          value={form[name] as string}
          required
          onChange={(event) => updateField(name, event.target.value)}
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

  return (
    <WorkspaceShell>
      <main style={{ padding: 24, color: "#f8fafc" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 700 }}>Financial Analysis</h1>
            <p style={{ color: "#94a3b8", marginTop: 6 }}>
              Analyse lease costs and compare commercial properties.
            </p>
          </div>

          {canManage && <button
            style={{ ...buttonStyle, background: "#2563eb" }}
            onClick={openCreate}
          >
            + New Analysis
          </button>}
        </div>

        {error && !showForm && (
          <p style={{ color: "#fca5a5", marginTop: 16 }}>{error}</p>
        )}

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
          gap: 14,
          marginTop: 24,
        }}>
          {stats.map((stat) => (
            <div key={stat.label} style={cardStyle}>
              <p style={{ color: "#94a3b8", fontSize: 13 }}>{stat.label}</p>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 10 }}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          margin: "24px 0",
        }}>
          <input
            style={{ ...inputStyle, maxWidth: 380, marginTop: 0 }}
            placeholder="Search financial analyses..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            style={{ ...inputStyle, maxWidth: 200, marginTop: 0 }}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            {["All", "Draft", "Completed", "Archived"].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <p style={{ color: "#94a3b8" }}>Loading financial analyses...</p>
        ) : (
          <div style={{
            overflowX: "auto",
            border: "1px solid #293548",
            borderRadius: 12,
          }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 950 }}>
              <thead>
                <tr style={{ background: "#172033", textAlign: "left" }}>
                  {["Analysis", "Client", "Properties", "Lease Duration", "Total Lease Cost", "Status", "Actions"].map((heading) => (
                    <th key={heading} style={{ padding: 14, color: "#94a3b8", fontSize: 12 }}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredAnalyses.map((item) => {
                  const total = (item.propertyComparisons || []).reduce(
                    (sum, comparison) =>
                      sum + (comparison.financials?.totalLeaseCost || 0),
                    0
                  );

                  return (
                    <tr key={item._id} style={{ borderTop: "1px solid #293548" }}>
                      <td style={{ padding: 14, fontWeight: 600 }}>{item.title}</td>
                      <td style={{ padding: 14 }}>
                        {item.client?.companyName || item.client?.name || "—"}
                      </td>
                      <td style={{ padding: 14 }}>{item.properties?.length || 0}</td>
                      <td style={{ padding: 14 }}>{item.leaseDurationMonths} months</td>
                      <td style={{ padding: 14 }}>{money(total)}</td>
                      <td style={{ padding: 14 }}>
                        <span style={{
                          color: item.status === "Completed" ? "#86efac" : "#93c5fd",
                        }}>
                          {item.status}
                        </span>
                      </td>
                      <td style={{ padding: 14, whiteSpace: "nowrap" }}>
                        <button style={buttonStyle} onClick={() => setSelected(item)}>View</button>{" "}
                        {canManage && <button style={buttonStyle} onClick={() => openEdit(item)}>Edit</button>}{" "}
                        {canDelete && <button style={buttonStyle} onClick={() => setShowDelete(item._id)}>Delete</button>}
                      </td>
                    </tr>
                  );
                })}

                {filteredAnalyses.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#94a3b8" }}>
                      No financial analyses found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {showForm && (
          <div style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "#000b",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 16,
          }}>
            <form
              onSubmit={handleSave}
              style={{
                background: "#172033",
                border: "1px solid #354052",
                borderRadius: 14,
                padding: 24,
                width: "100%",
                maxWidth: 850,
                maxHeight: "90vh",
                overflowY: "auto",
              }}
            >
              <h2 style={{ fontSize: 21, fontWeight: 700, marginBottom: 20 }}>
                {editingId ? "Edit Financial Analysis" : "New Financial Analysis"}
              </h2>

              {error && <p style={{ color: "#fca5a5", marginBottom: 14 }}>{error}</p>}

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
                gap: "0 16px",
              }}>
                {field("Analysis Title", "title", "text", true)}

                {selectField(
                  "Client",
                  "client",
                  clients.map((c) => ({
                    value: c._id,
                    label: c.companyName || c.name || "Client",
                  }))
                )}

                {selectField(
                  "Engagement",
                  "engagement",
                  filteredEngagements.map((e) => ({
                    value: e._id,
                    label: e.title || "Engagement",
                  }))
                )}

                {selectField(
                  "Requirement",
                  "requirement",
                  filteredRequirements.map((r) => ({
                    value: r._id,
                    label: r.title || "Requirement",
                  }))
                )}

                {field("Lease Duration (Months)", "leaseDurationMonths", "number", true)}
                {field("Lock-in Period (Months)", "lockInPeriodMonths", "number", true)}
                {field("Rent-free Period (Months)", "rentFreePeriodMonths", "number")}
                {field("Rent Escalation (%)", "rentEscalationPercentage", "number")}
                {field("Escalation Frequency (Months)", "escalationFrequencyMonths", "number")}
                {field("Brokerage Fee (INR)", "brokerageFee", "number")}
                {field("Additional One-time Charges (INR)", "additionalOneTimeCharges", "number")}

                {selectField(
                  "Status",
                  "status",
                  ["Draft", "Completed", "Archived"].map((s) => ({
                    value: s,
                    label: s,
                  }))
                )}
              </div>

              <div style={{ marginBottom: 18 }}>
                <h3 style={{ fontWeight: 600, marginBottom: 10 }}>
                  Select Properties ({form.properties.length} selected)
                </h3>

                <div style={{
                  border: "1px solid #354052",
                  borderRadius: 8,
                  padding: 12,
                  maxHeight: 230,
                  overflowY: "auto",
                }}>
                  {properties.map((property) => (
                    <label
                      key={property._id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "10px 4px",
                        borderBottom: "1px solid #293548",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={form.properties.includes(property._id)}
                        onChange={() => toggleProperty(property._id)}
                      />
                      <span>
                        {property.propertyName || "Property"}
                        <span style={{ color: "#94a3b8", marginLeft: 8, fontSize: 12 }}>
                          {property.city || ""}
                          {property.monthlyRent
                            ? ` · ${money(property.monthlyRent)}/month`
                            : ""}
                        </span>
                      </span>
                    </label>
                  ))}

                  {properties.length === 0 && (
                    <p style={{ color: "#94a3b8" }}>No properties available.</p>
                  )}
                </div>
              </div>

              <label style={labelStyle}>
                Notes
                <textarea
                  style={{ ...inputStyle, minHeight: 90 }}
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                {canDelete && <button
                  type="button"
                  style={buttonStyle}
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>}

                <button
                  type="submit"
                  disabled={saving}
                  style={{ ...buttonStyle, background: "#2563eb" }}
                >
                  {saving ? "Saving..." : "Save Analysis"}
                </button>
              </div>
            </form>
          </div>
        )}

        {selected && (
          <div style={{
            position: "fixed",
            inset: 0,
            zIndex: 110,
            background: "#000b",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 16,
          }}>
            <div style={{
              background: "#172033",
              border: "1px solid #354052",
              borderRadius: 14,
              padding: 24,
              width: "100%",
              maxWidth: 850,
              maxHeight: "90vh",
              overflowY: "auto",
            }}>
              <h2 style={{ fontSize: 22, fontWeight: 700 }}>{selected.title}</h2>

              <p style={{ color: "#94a3b8", marginTop: 6 }}>
                {selected.client?.companyName || selected.client?.name}
                {" · "}
                {selected.leaseDurationMonths}-month lease
              </p>

              <hr style={{ borderColor: "#354052", margin: "18px 0" }} />

              <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Property Financial Comparison</h3>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "#94a3b8" }}>
                      {["Financial Metric", ...((selected.propertyComparisons || []).map((c) => c.property?.propertyName || "Property"))].map((heading, index) => (
                        <th key={index} style={{ padding: 10 }}>{heading}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {([
                      ["Base Rent", "baseRent"],
                      ["Rent-free Adjustment", "rentAfterFreePeriod"],
                      ["Total Payable Rent", "totalRent"],
                      ["Total Maintenance", "totalMaintenance"],
                      ["Security Deposit", "securityDeposit"],
                      ["Brokerage", "brokerageFee"],
                      ["Additional Charges", "additionalOneTimeCharges"],
                      ["Total Lease Cost", "totalLeaseCost"],
                      ["Average Monthly Cost", "averageMonthlyCost"],
                      ["Effective Monthly Cost", "effectiveMonthlyCost"],
                    ] as [string, keyof FinancialResult][]).map(([label, key]) => (
                      <tr key={key} style={{ borderTop: "1px solid #293548" }}>
                        <td style={{ padding: 11, color: "#cbd5e1" }}>{label}</td>
                        {(selected.propertyComparisons || []).map((comparison, index) => (
                          <td key={index} style={{ padding: 11 }}>
                            {money(comparison.financials?.[key] || 0)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: 20, color: "#94a3b8", fontSize: 13 }}>
                Rent escalation: {selected.rentEscalationPercentage}% every{" "}
                {selected.escalationFrequencyMonths} months
                {" · "}
                Rent-free period: {selected.rentFreePeriodMonths} months
              </div>

              {selected.notes && (
                <p style={{ marginTop: 14, color: "#94a3b8" }}>{selected.notes}</p>
              )}

              <div style={{ textAlign: "right", marginTop: 20 }}>
                <button style={buttonStyle} onClick={() => setSelected(null)}>Close</button>
              </div>
            </div>
          </div>
        )}

        {showDelete && (
          <div style={{
            position: "fixed",
            inset: 0,
            zIndex: 120,
            background: "#000b",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 16,
          }}>
            <div style={{
              background: "#172033",
              border: "1px solid #354052",
              borderRadius: 14,
              padding: 24,
              width: "100%",
              maxWidth: 420,
            }}>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Delete analysis?</h2>
              <p style={{ color: "#94a3b8", margin: "12px 0 20px" }}>
                This action cannot be undone.
              </p>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button style={buttonStyle} onClick={() => setShowDelete(null)}>Cancel</button>
                <button
                  style={{ ...buttonStyle, background: "#b91c1c" }}
                  onClick={() => handleDelete(showDelete)}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </WorkspaceShell>
  );
}
