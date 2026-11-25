"use client";


import { apiFetch } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";
import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { canManageNegotiations, canSubmitNegotiationOffers } from "@/lib/permissions";

const API = process.env.NEXT_PUBLIC_API_URL;

type Client = {
  _id: string;
  name: string;
  company?: string;
  companyName?: string;
};

type Engagement = {
  _id: string;
  title: string;
  client: string | { _id: string };
  status?: string;
};

type Terms = {
  monthlyRent: number;
  securityDeposit: number;
  maintenanceCharges: number;
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  brokerageFee: number;
};

type Proposal = {
  _id: string;
  title: string;
  proposalNumber: string;
  client: string | { _id: string };
  engagement: string | { _id: string };
} & Partial<Terms>;

type Negotiation = {
  _id: string;
  title: string;
  negotiationNumber: string;
  status: string;
  client?: Client;
  engagement?: Engagement;
  proposal?: Proposal;
  currentTerms?: Terms;
  outstandingPoints?: string[];
  notes?: string;
  offerHistory?: {
    roundNumber: number;
    offerType: string;
    submittedBy: string;
    submittedAt: string;
    notes?: string;
    terms: Terms;
  }[];
};

const initialTerms: Terms = {
  monthlyRent: 0,
  securityDeposit: 0,
  maintenanceCharges: 0,
  leaseDurationMonths: 12,
  lockInPeriodMonths: 0,
  rentFreePeriodMonths: 0,
  rentEscalationPercentage: 0,
  brokerageFee: 0,
};

const statusColors: Record<string, string> = {
  Draft: "#94a3b8",
  Submitted: "#60a5fa",
  Countered: "#fbbf24",
  Accepted: "#4ade80",
  Rejected: "#f87171",
  Withdrawn: "#a78bfa",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  background: "#0b1220",
  border: "1px solid #334155",
  borderRadius: "8px",
  color: "#e2e8f0",
  outline: "none",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "13px",
  color: "#cbd5e1",
  marginBottom: "7px",
};

export default function NegotiationsPage() {
  const { user } = useAuth();
  const canManage = canManageNegotiations(user?.role);
  const canSubmitOffer = canSubmitNegotiationOffers(user?.role);
  const [items, setItems] = useState<Negotiation[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<Negotiation | null>(null);
  const [showOffer, setShowOffer] = useState(false);
  const [offerSaving, setOfferSaving] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [offerForm, setOfferForm] = useState({
    offerType: "Counteroffer",
    submittedBy: "Tenant Representative",
    terms: { ...initialTerms },
    notes: "",
  });

  const [form, setForm] = useState({
    title: "",
    negotiationNumber: "",
    client: "",
    engagement: "",
    proposal: "",
    currentTerms: { ...initialTerms },
    outstandingPoints: "",
    notes: "",
  });

  const request = async (url: string, options?: RequestInit) => {
    const response = await apiFetch(`${API}${url}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Request failed");
    }

    return result;
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [negotiationResult, clientResult, engagementResult, proposalResult] =
        await Promise.all([
          request("/negotiations"),
          request("/clients"),
          request("/engagements"),
          request("/proposals"),
        ]);

      setItems(Array.isArray(negotiationResult.data) ? negotiationResult.data : []);
      setClients(Array.isArray(clientResult.data) ? clientResult.data : []);
      setEngagements(Array.isArray(engagementResult.data) ? engagementResult.data : []);
      setProposals(Array.isArray(proposalResult.data) ? proposalResult.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getId = (value: string | { _id: string } | undefined) =>
    typeof value === "object" && value !== null ? value._id : value || "";

  const availableEngagements = engagements.filter(
    (item) => getId(item.client) === form.client
  );

  const availableProposals = proposals.filter(
    (item) =>
      getId(item.client) === form.client &&
      getId(item.engagement) === form.engagement
  );

  const handleClientChange = (clientId: string) => {
    setForm((previous) => ({
      ...previous,
      client: clientId,
      engagement: "",
      proposal: "",
      currentTerms: { ...initialTerms },
    }));
  };

  const handleEngagementChange = (engagementId: string) => {
    setForm((previous) => ({
      ...previous,
      engagement: engagementId,
      proposal: "",
      currentTerms: { ...initialTerms },
    }));
  };

  const handleProposalChange = (proposalId: string) => {
    const proposal = proposals.find((item) => item._id === proposalId);

    if (!proposal) {
      setForm((previous) => ({
        ...previous,
        proposal: "",
        currentTerms: { ...initialTerms },
      }));
      return;
    }

    setForm((previous) => ({
      ...previous,
      proposal: proposalId,
      currentTerms: {
        monthlyRent: proposal.monthlyRent ?? 0,
        securityDeposit: proposal.securityDeposit ?? 0,
        maintenanceCharges: proposal.maintenanceCharges ?? 0,
        leaseDurationMonths: proposal.leaseDurationMonths ?? 12,
        lockInPeriodMonths: proposal.lockInPeriodMonths ?? 0,
        rentFreePeriodMonths: proposal.rentFreePeriodMonths ?? 0,
        rentEscalationPercentage: proposal.rentEscalationPercentage ?? 0,
        brokerageFee: proposal.brokerageFee ?? 0,
      },
    }));
  };

  const updateTerm = (key: keyof Terms, value: string) => {
    setForm((previous) => ({
      ...previous,
      currentTerms: {
        ...previous.currentTerms,
        [key]: Number(value),
      },
    }));
  };

  const resetForm = () => {
    setForm({
      title: "",
      negotiationNumber: "",
      client: "",
      engagement: "",
      proposal: "",
      currentTerms: { ...initialTerms },
      outstandingPoints: "",
      notes: "",
    });
  };

  const createNegotiation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");

      const payload = {
        title: form.title,
        negotiationNumber: form.negotiationNumber,
        client: form.client,
        engagement: form.engagement,
        proposal: form.proposal,
        currentTerms: form.currentTerms,
        outstandingPoints: form.outstandingPoints
          .split("\n")
          .map((point) => point.trim())
          .filter(Boolean),
        notes: form.notes,
      };

      await request("/negotiations", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setShowCreate(false);
      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create negotiation");
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (id: string) => {
    try {
      setError("");
      const result = await request(`/negotiations/${id}`);
      setSelected(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load details");
    }
  };

  const openOfferForm = () => {
    if (!selected?.currentTerms) return;

    setOfferError("");
    setOfferForm({
      offerType: "Counteroffer",
      submittedBy: "Tenant Representative",
      terms: { ...selected.currentTerms },
      notes: "",
    });
    setShowOffer(true);
  };

  const submitOffer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;

    try {
      setOfferSaving(true);
      setOfferError("");

      const result = await request(`/negotiations/${selected._id}/offers`, {
        method: "POST",
        body: JSON.stringify(offerForm),
      });

      setSelected(result.data);
      setShowOffer(false);
      await loadData();
    } catch (err) {
      setOfferError(err instanceof Error ? err.message : "Unable to save offer");
    } finally {
      setOfferSaving(false);
    }
  };

  const updateNegotiationStatus = async (
    nextStatus: "Accepted" | "Rejected" | "Withdrawn"
  ) => {
    if (!selected) return;

    const confirmed = window.confirm(
      `Are you sure you want to mark this negotiation as ${nextStatus}? This action will finalize it.`
    );

    if (!confirmed) return;

    try {
      setError("");

      const result = await request(`/negotiations/${selected._id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      setSelected(result.data);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status");
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.negotiationNumber.toLowerCase().includes(search.toLowerCase()) ||
      (item.client?.name || "").toLowerCase().includes(search.toLowerCase());

    return matchesSearch && (status === "All" || item.status === status);
  });

  const countStatus = (value: string) =>
    items.filter((item) => item.status === value).length;

  const formatCurrency = (value?: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(value || 0);

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    type = "text",
    required = false
  ) => (
    <div>
      <label style={labelStyle}>{label}</label>
      <input
        style={inputStyle}
        type={type}
        value={value}
        required={required}
        min={type === "number" ? 0 : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  const termFields: { key: keyof Terms; label: string }[] = [
    { key: "monthlyRent", label: "Monthly Rent (₹)" },
    { key: "securityDeposit", label: "Security Deposit (₹)" },
    { key: "maintenanceCharges", label: "Maintenance Charges (₹)" },
    { key: "leaseDurationMonths", label: "Lease Duration (Months)" },
    { key: "lockInPeriodMonths", label: "Lock-in Period (Months)" },
    { key: "rentFreePeriodMonths", label: "Rent-free Period (Months)" },
    { key: "rentEscalationPercentage", label: "Rent Escalation (%)" },
    { key: "brokerageFee", label: "Brokerage Fee (₹)" },
  ];

  return (
    <WorkspaceShell>
      <main style={{ padding: "32px", color: "#e2e8f0" }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "16px",
          flexWrap: "wrap",
          marginBottom: "28px",
        }}>
          <div>
            <h1 style={{ fontSize: "28px", fontWeight: 700 }}>Negotiations</h1>
            <p style={{ color: "#94a3b8", marginTop: "6px" }}>
              Manage offers, counteroffers and lease negotiations.
            </p>
          </div>
          {canManage && <button
            onClick={() => {
              setError("");
              setShowCreate(true);
            }}
            style={{
              padding: "11px 18px",
              borderRadius: "8px",
              background: "#2563eb",
              color: "white",
              border: 0,
              cursor: "pointer",
            }}
          >
            + New Negotiation
          </button>}
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
          gap: "14px",
          marginBottom: "26px",
        }}>
          {[
            { label: "Total", value: items.length },
            { label: "Draft", value: countStatus("Draft") },
            { label: "Submitted", value: countStatus("Submitted") },
            { label: "Countered", value: countStatus("Countered") },
            { label: "Accepted", value: countStatus("Accepted") },
            { label: "Rejected", value: countStatus("Rejected") },
          ].map((stat) => (
            <div key={stat.label} style={{
              background: "#111827",
              border: "1px solid #263244",
              borderRadius: "12px",
              padding: "18px",
            }}>
              <p style={{ color: "#94a3b8", fontSize: "13px" }}>{stat.label}</p>
              <p style={{ fontSize: "25px", fontWeight: 700, marginTop: "8px" }}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div style={{
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "18px",
        }}>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search negotiations..."
            style={{ ...inputStyle, flex: "1 1 240px" }}
          />
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            style={{ ...inputStyle, width: "150px" }}
          >
            {["All", "Draft", "Submitted", "Countered", "Accepted", "Rejected", "Withdrawn"].map((value) => (
              <option key={value} value={value}>
                {value === "All" ? "All Status" : value}
              </option>
            ))}
          </select>
          <button
            onClick={() => void loadData()}
            style={{
              padding: "12px 18px",
              background: "#1e293b",
              color: "white",
              border: "1px solid #334155",
              borderRadius: "8px",
              cursor: "pointer",
            }}
          >
            Refresh
          </button>
        </div>

        {error && (
          <div style={{
            padding: "14px",
            background: "#451a1a",
            color: "#fecaca",
            borderRadius: "8px",
            marginBottom: "16px",
          }}>
            {error}
          </div>
        )}

        <div style={{
          background: "#111827",
          border: "1px solid #263244",
          borderRadius: "12px",
          overflowX: "auto",
        }}>
          {loading ? (
            <p style={{ padding: "32px", color: "#94a3b8" }}>
              Loading negotiations...
            </p>
          ) : filteredItems.length === 0 ? (
            <div style={{ padding: "48px 20px", textAlign: "center" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 600 }}>
                No negotiations found
              </h2>
              <p style={{ color: "#94a3b8", marginTop: "8px" }}>
                Create your first negotiation to get started.
              </p>
            </div>
          ) : (
            <table style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: "850px",
              textAlign: "left",
            }}>
              <thead>
                <tr style={{ color: "#94a3b8", fontSize: "13px" }}>
                  {["Negotiation", "Client", "Engagement", "Monthly Rent", "Rounds", "Status"].map((heading) => (
                    <th key={heading} style={{
                      padding: "16px",
                      borderBottom: "1px solid #263244",
                    }}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item._id}>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      <strong>{item.title}</strong>
                      <p style={{ color: "#94a3b8", fontSize: "12px", marginTop: "5px" }}>
                        {item.negotiationNumber}
                      </p>
                    </td>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      {item.client?.name || "—"}
                    </td>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      {item.engagement?.title || "—"}
                    </td>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      {formatCurrency(item.currentTerms?.monthlyRent)}
                    </td>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      {item.offerHistory?.length || 0}
                    </td>
                    <td style={{ padding: "16px", borderBottom: "1px solid #263244" }}>
                      <span style={{
                        color: statusColors[item.status] || "#94a3b8",
                        background: "#1e293b",
                        padding: "6px 10px",
                        borderRadius: "20px",
                        fontSize: "12px",
                      }}>
                        {item.status}
                      </span>
                      <button
                        onClick={() => void openDetails(item._id)}
                        style={{
                          marginLeft: "10px",
                          padding: "6px 10px",
                          borderRadius: "6px",
                          border: "1px solid #334155",
                          background: "#1e293b",
                          color: "#e2e8f0",
                          cursor: "pointer",
                        }}
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {selected && (
          <div
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelected(null);
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 90,
              background: "rgba(0,0,0,0.75)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              padding: "20px",
            }}
          >
            <div style={{
              width: "100%",
              maxWidth: "900px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#111827",
              border: "1px solid #334155",
              borderRadius: "14px",
              padding: "26px",
            }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                marginBottom: "22px",
              }}>
                <div>
                  <h2 style={{ fontSize: "22px", fontWeight: 700 }}>
                    {selected.title}
                  </h2>
                  <p style={{ color: "#94a3b8", marginTop: "5px" }}>
                    {selected.negotiationNumber} · {selected.client?.name || "Client"}
                  </p>
                </div>
                {canSubmitOffer && <button
                  onClick={() => setSelected(null)}
                  style={{
                    background: "transparent",
                    border: 0,
                    color: "#94a3b8",
                    fontSize: "24px",
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>}
              </div>

              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "22px",
              }}>
                <span style={{
                  color: statusColors[selected.status] || "#94a3b8",
                  background: "#1e293b",
                  padding: "7px 12px",
                  borderRadius: "20px",
                  fontSize: "13px",
                }}>
                  {selected.status}
                </span>
                <button
                  disabled={["Accepted", "Rejected", "Withdrawn"].includes(selected.status)}
                  onClick={openOfferForm}
                  style={{
                    padding: "10px 16px",
                    background: "#2563eb",
                    color: "white",
                    border: 0,
                    borderRadius: "8px",
                    cursor: "pointer",
                    opacity: ["Accepted", "Rejected", "Withdrawn"].includes(selected.status) ? 0.5 : 1,
                  }}
                >
                  + Add Offer / Counteroffer
                </button>
              </div>

              {canManage && !["Accepted", "Rejected", "Withdrawn"].includes(selected.status) && (
                <div style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginBottom: "22px",
                }}>
                  <button
                    onClick={() => void updateNegotiationStatus("Accepted")}
                    style={{
                      padding: "9px 15px",
                      background: "#14532d",
                      color: "#bbf7d0",
                      border: "1px solid #166534",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Accept Negotiation
                  </button>

                  <button
                    onClick={() => void updateNegotiationStatus("Rejected")}
                    style={{
                      padding: "9px 15px",
                      background: "#7f1d1d",
                      color: "#fecaca",
                      border: "1px solid #991b1b",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Reject
                  </button>

                  <button
                    onClick={() => void updateNegotiationStatus("Withdrawn")}
                    style={{
                      padding: "9px 15px",
                      background: "#312e81",
                      color: "#c7d2fe",
                      border: "1px solid #4338ca",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Withdraw
                  </button>
                </div>
              )}

              {["Accepted", "Rejected", "Withdrawn"].includes(selected.status) && (
                <p style={{
                  color: "#94a3b8",
                  fontSize: "13px",
                  marginBottom: "22px",
                }}>
                  This negotiation is finalized. No further offers or status changes are allowed.
                </p>
              )}

              <h3 style={{ fontWeight: 600, marginBottom: "12px" }}>
                Current Financial Terms
              </h3>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px",
                marginBottom: "25px",
              }}>
                {termFields.map(({ key, label }) => (
                  <div key={key} style={{
                    padding: "14px",
                    background: "#0b1220",
                    border: "1px solid #263244",
                    borderRadius: "8px",
                  }}>
                    <p style={{ fontSize: "12px", color: "#94a3b8" }}>{label}</p>
                    <p style={{ fontSize: "17px", fontWeight: 600, marginTop: "7px" }}>
                      {key === "monthlyRent" ||
                       key === "securityDeposit" ||
                       key === "maintenanceCharges" ||
                       key === "brokerageFee"
                        ? formatCurrency(selected.currentTerms?.[key])
                        : `${selected.currentTerms?.[key] ?? 0}${key === "rentEscalationPercentage" ? "%" : ""}`}
                    </p>
                  </div>
                ))}
              </div>

              <h3 style={{ fontWeight: 600, marginBottom: "12px" }}>
                Outstanding Points
              </h3>
              {selected.outstandingPoints?.length ? (
                <ul style={{ paddingLeft: "20px", color: "#cbd5e1", marginBottom: "24px" }}>
                  {selected.outstandingPoints.map((point, index) => (
                    <li key={index} style={{ marginBottom: "6px" }}>{point}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: "#94a3b8", marginBottom: "24px" }}>No outstanding points.</p>
              )}

              <h3 style={{ fontWeight: 600, marginBottom: "14px" }}>
                Offer History ({selected.offerHistory?.length || 0} rounds)
              </h3>

              {!selected.offerHistory?.length ? (
                <div style={{
                  padding: "24px",
                  background: "#0b1220",
                  borderRadius: "8px",
                  color: "#94a3b8",
                  textAlign: "center",
                }}>
                  No offers recorded yet. Add the first offer to start the history.
                </div>
              ) : (
                <div style={{ display: "grid", gap: "12px" }}>
                  {[...selected.offerHistory].reverse().map((offer) => (
                    <div key={offer.roundNumber} style={{
                      padding: "17px",
                      background: "#0b1220",
                      border: "1px solid #263244",
                      borderRadius: "9px",
                    }}>
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}>
                        <strong>Round {offer.roundNumber}: {offer.offerType}</strong>
                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                          {new Date(offer.submittedAt).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <p style={{ color: "#94a3b8", fontSize: "13px", marginTop: "7px" }}>
                        Submitted by: {offer.submittedBy}
                      </p>
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                        gap: "9px",
                        marginTop: "14px",
                      }}>
                        <p>Monthly rent: {formatCurrency(offer.terms?.monthlyRent)}</p>
                        <p>Deposit: {formatCurrency(offer.terms?.securityDeposit)}</p>
                        <p>Maintenance: {formatCurrency(offer.terms?.maintenanceCharges)}</p>
                        <p>Lease: {offer.terms?.leaseDurationMonths} months</p>
                      </div>
                      {offer.notes && (
                        <p style={{ color: "#cbd5e1", marginTop: "12px", fontSize: "13px" }}>
                          Notes: {offer.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {selected.notes && (
                <div style={{ marginTop: "22px" }}>
                  <h3 style={{ fontWeight: 600, marginBottom: "8px" }}>Negotiation Notes</h3>
                  <p style={{ color: "#cbd5e1" }}>{selected.notes}</p>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "24px" }}>
                <button
                  onClick={() => setSelected(null)}
                  style={{
                    padding: "10px 18px",
                    borderRadius: "8px",
                    background: "#1e293b",
                    color: "white",
                    border: "1px solid #334155",
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {showOffer && selected && (
          <div style={{
            position: "fixed",
            inset: 0,
            zIndex: 110,
            background: "rgba(0,0,0,0.82)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
          }}>
            <form
              onSubmit={submitOffer}
              style={{
                width: "100%",
                maxWidth: "750px",
                maxHeight: "90vh",
                overflowY: "auto",
                background: "#111827",
                border: "1px solid #334155",
                borderRadius: "14px",
                padding: "25px",
              }}
            >
              <h2 style={{ fontSize: "21px", fontWeight: 700, marginBottom: "20px" }}>
                Add Offer — {selected.negotiationNumber}
              </h2>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: "15px",
              }}>
                <div>
                  <label style={labelStyle}>Offer Type</label>
                  <select
                    value={offerForm.offerType}
                    onChange={(event) => setOfferForm((previous) => ({
                      ...previous,
                      offerType: event.target.value,
                    }))}
                    style={inputStyle}
                  >
                    <option>Initial Offer</option>
                    <option>Counteroffer</option>
                    <option>Revision</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Submitted By</label>
                  <select
                    value={offerForm.submittedBy}
                    onChange={(event) => setOfferForm((previous) => ({
                      ...previous,
                      submittedBy: event.target.value,
                    }))}
                    style={inputStyle}
                  >
                    <option>Tenant</option>
                    <option>Landlord</option>
                    <option>Tenant Representative</option>
                    <option>Property Representative</option>
                  </select>
                </div>
              </div>

              <h3 style={{ marginTop: "22px", marginBottom: "13px", fontWeight: 600 }}>
                Revised Financial Terms
              </h3>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: "14px",
              }}>
                {termFields.map(({ key, label }) => (
                  <div key={key}>
                    <label style={labelStyle}>{label}</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={offerForm.terms[key]}
                      onChange={(event) => setOfferForm((previous) => ({
                        ...previous,
                        terms: {
                          ...previous.terms,
                          [key]: Number(event.target.value),
                        },
                      }))}
                      style={inputStyle}
                    />
                  </div>
                ))}
              </div>

              <div style={{ marginTop: "18px" }}>
                <label style={labelStyle}>Offer Notes</label>
                <textarea
                  rows={3}
                  value={offerForm.notes}
                  onChange={(event) => setOfferForm((previous) => ({
                    ...previous,
                    notes: event.target.value,
                  }))}
                  placeholder="Explain the offer or revised terms..."
                  style={{ ...inputStyle, resize: "vertical" }}
                />
              </div>

              {offerError && (
                <p style={{ color: "#fca5a5", marginTop: "14px" }}>{offerError}</p>
              )}

              <div style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "22px",
              }}>
                <button
                  type="button"
                  onClick={() => setShowOffer(false)}
                  style={{
                    padding: "10px 16px",
                    background: "#1e293b",
                    border: "1px solid #334155",
                    color: "white",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={offerSaving}
                  style={{
                    padding: "10px 18px",
                    background: "#2563eb",
                    border: 0,
                    color: "white",
                    borderRadius: "8px",
                    cursor: "pointer",
                    opacity: offerSaving ? 0.6 : 1,
                  }}
                >
                  {offerSaving ? "Saving..." : "Save Offer"}
                </button>
              </div>
            </form>
          </div>
        )}

        {showCreate && (
          <div
            onClick={(event) => {
              if (event.target === event.currentTarget) setShowCreate(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 100,
              background: "rgba(0,0,0,0.72)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              padding: "20px",
            }}
          >
            <form
              onSubmit={createNegotiation}
              style={{
                background: "#111827",
                border: "1px solid #334155",
                borderRadius: "14px",
                width: "100%",
                maxWidth: "850px",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "26px",
              }}
            >
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "24px",
              }}>
                <div>
                  <h2 style={{ fontSize: "21px", fontWeight: 700 }}>
                    Create Negotiation
                  </h2>
                  <p style={{ color: "#94a3b8", fontSize: "13px", marginTop: "5px" }}>
                    Link a client, engagement and proposal.
                  </p>
                </div>
                <button type="button" onClick={() => setShowCreate(false)}
                  style={{ background: "transparent", color: "#94a3b8", border: 0, fontSize: "23px", cursor: "pointer" }}>
                  ×
                </button>
              </div>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px",
              }}>
                {field("Negotiation Title", form.title, (value) =>
                  setForm((previous) => ({ ...previous, title: value })), "text", true)}

                {field("Negotiation Number", form.negotiationNumber, (value) =>
                  setForm((previous) => ({ ...previous, negotiationNumber: value })), "text", true)}

                <div>
                  <label style={labelStyle}>Client</label>
                  <select required value={form.client}
                    onChange={(event) => handleClientChange(event.target.value)}
                    style={inputStyle}>
                    <option value="">Select client</option>
                    {clients.map((client) => (
                      <option key={client._id} value={client._id}>
                        {client.name} {client.company || client.companyName ? `— ${client.company || client.companyName}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Engagement</label>
                  <select required value={form.engagement}
                    disabled={!form.client}
                    onChange={(event) => handleEngagementChange(event.target.value)}
                    style={inputStyle}>
                    <option value="">Select engagement</option>
                    {availableEngagements.map((engagement) => (
                      <option key={engagement._id} value={engagement._id}>
                        {engagement.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>Proposal</label>
                  <select required value={form.proposal}
                    disabled={!form.engagement}
                    onChange={(event) => handleProposalChange(event.target.value)}
                    style={inputStyle}>
                    <option value="">Select proposal</option>
                    {availableProposals.map((proposal) => (
                      <option key={proposal._id} value={proposal._id}>
                        {proposal.title} — {proposal.proposalNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{
                borderTop: "1px solid #334155",
                marginTop: "25px",
                paddingTop: "20px",
              }}>
                <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "6px" }}>
                  Proposed Financial Terms
                </h3>
                <p style={{ color: "#94a3b8", fontSize: "12px", marginBottom: "16px" }}>
                  Selecting a proposal fills these values automatically. You can adjust them.
                </p>

                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "16px",
                }}>
                  {termFields.map(({ key, label }) => (
                    <div key={key}>
                      <label style={labelStyle}>{label}</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={form.currentTerms[key]}
                        onChange={(event) => updateTerm(key, event.target.value)}
                        style={inputStyle}
                        required
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: "20px" }}>
                <label style={labelStyle}>Outstanding Points (one per line)</label>
                <textarea
                  rows={3}
                  value={form.outstandingPoints}
                  onChange={(event) => setForm((previous) => ({
                    ...previous,
                    outstandingPoints: event.target.value,
                  }))}
                  placeholder={"Example: Finalise security deposit\nConfirm rent escalation"}
                  style={{ ...inputStyle, resize: "vertical" }}
                />
              </div>

              <div style={{ marginTop: "16px" }}>
                <label style={labelStyle}>Notes</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => setForm((previous) => ({
                    ...previous,
                    notes: event.target.value,
                  }))}
                  placeholder="Additional negotiation notes..."
                  style={{ ...inputStyle, resize: "vertical" }}
                />
              </div>

              <div style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "12px",
                marginTop: "24px",
              }}>
                <button type="button" onClick={() => setShowCreate(false)}
                  style={{
                    padding: "11px 18px",
                    borderRadius: "8px",
                    background: "#1e293b",
                    border: "1px solid #334155",
                    color: "white",
                    cursor: "pointer",
                  }}>
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  style={{
                    padding: "11px 20px",
                    borderRadius: "8px",
                    background: "#2563eb",
                    border: 0,
                    color: "white",
                    cursor: saving ? "wait" : "pointer",
                    opacity: saving ? 0.6 : 1,
                  }}>
                  {saving ? "Saving..." : "Create Negotiation"}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </WorkspaceShell>
  );
}



