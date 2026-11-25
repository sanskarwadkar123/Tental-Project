"use client";


import { apiFetch } from "@/lib/api";
import { useEffect, useState } from "react";
import {
  Activity,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  FileText,
  Handshake,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import Card from "@/components/ui/card";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

interface ReportData {
  clients: {
    total: number;
    active: number;
    pending: number;
    inactive: number;
    byType: { _id: string | null; count: number }[];
  };
  engagements: {
    total: number;
    active: number;
    completed: number;
    onHold: number;
    draft: number;
    byType: { _id: string; count: number }[];
  };
  properties: {
    total: number;
    available: number;
    underNegotiation: number;
    leased: number;
    unavailable: number;
    byCity: { _id: string; count: number }[];
    byType: { _id: string; count: number }[];
  };
  leases: {
    total: number;
    draft: number;
    pendingSignature: number;
    active: number;
    expired: number;
    terminated: number;
    renewed: number;
    financials: {
      averageMonthlyRent: number;
      totalMonthlyRent: number;
      averageSecurityDeposit: number;
    };
  };
  proposals: {
    total: number;
    draft: number;
    sent: number;
    underReview: number;
    accepted: number;
    rejected: number;
    expired: number;
    acceptanceRate: number;
    financials: {
      averageMonthlyRent: number;
      totalMonthlyRent: number;
      averageSecurityDeposit: number;
    };
  };
  negotiations: {
    total: number;
    draft: number;
    submitted: number;
    countered: number;
    accepted: number;
    rejected: number;
    withdrawn: number;
    totalOfferRounds: number;
    averageOffersPerNegotiation: number;
    averageMonthlyRent: number;
    averageSecurityDeposit: number;
    tenantSideOffers: number;
    landlordSideOffers: number;
    offersByParty: { _id: string; count: number }[];
  };
  requirements: {
    total: number;
    draft: number;
    active: number;
    onHold: number;
    fulfilled: number;
    cancelled: number;
    byPropertyType: { _id: string; count: number }[];
    byLocation: { _id: string; count: number }[];
    metrics: {
      averageMinimumArea: number;
      averageMaximumArea: number;
      averageMinimumBudget: number;
      averageMaximumBudget: number;
      averageEmployeeCount: number;
    };
  };
  siteVisits: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    byConsultant: { _id: string; count: number }[];
    byMonth: { _id: string; count: number }[];
    averageDurationMinutes: number;
    feedbackCount: number;
  };
}

interface ApiResponse {
  success: boolean;
  message: string;
  data: ReportData;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function MetricCard({
  title,
  value,
  icon: Icon,
  description,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description: string;
}) {
  return (
    <Card className="report-metric-card">
      <div className="report-metric-top">
        <span>{title}</span>
        <div className="report-icon">
          <Icon size={19} />
        </div>
      </div>
      <strong className="report-metric-value">{value}</strong>
      <small>{description}</small>
    </Card>
  );
}

function Breakdown({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: number }[];
}) {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <Card title={title}>
      {items.length === 0 ? (
        <p className="report-muted">No data available.</p>
      ) : (
        <div className="report-breakdown">
          {items.map((item) => (
            <div className="report-breakdown-item" key={item.label}>
              <div className="report-breakdown-label">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
              <div className="report-bar-track">
                <div
                  className="report-bar-fill"
                  style={{ width: `${(item.value / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    setLoading(true);
    setError("");

    try {
      if (!API_URL) {
        throw new Error("API URL is not configured.");
      }

      const response = await apiFetch(`${API_URL}/reports/overview`);
      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load reports.");
      }

      setData(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load reports."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  return (
    <WorkspaceShell>
      <div className="report-page">
        <div className="report-page-header">
          <div>
            <span className="report-eyebrow">WORKSPACE / ANALYTICS</span>
            <h1>Reports & Analytics</h1>
            <p>
              Business performance, operational insights and financial
              overview.
            </p>
          </div>

          <button
            className="report-refresh-button"
            onClick={loadReports}
            disabled={loading}
          >
            <RefreshCw size={15} />
            {loading ? "Refreshing..." : "Refresh Reports"}
          </button>
        </div>

        {loading && (
          <Card>
            <p className="report-muted">Loading analytics from server...</p>
          </Card>
        )}

        {error && (
          <Card>
            <div className="report-error">
              <p>{error}</p>
              <button onClick={loadReports}>Try Again</button>
            </div>
          </Card>
        )}

        {data && !loading && (
          <>
            <div className="report-section-heading">
              <h2>Business Overview</h2>
              <span>Live database statistics</span>
            </div>

            <div className="report-metrics-grid">
              <MetricCard
                title="Total Clients"
                value={data.clients.total}
                icon={Users}
                description={`${data.clients.active} active clients`}
              />
              <MetricCard
                title="Engagements"
                value={data.engagements.total}
                icon={Handshake}
                description={`${data.engagements.active} active engagements`}
              />
              <MetricCard
                title="Properties"
                value={data.properties.total}
                icon={Building2}
                description={`${data.properties.available} available properties`}
              />
              <MetricCard
                title="Requirements"
                value={data.requirements.total}
                icon={ClipboardListIcon}
                description={`${data.requirements.active} active requirements`}
              />
              <MetricCard
                title="Site Visits"
                value={data.siteVisits.total}
                icon={CalendarDays}
                description={`${data.siteVisits.completed} completed visits`}
              />
              <MetricCard
                title="Proposals"
                value={data.proposals.total}
                icon={FileText}
                description={`${data.proposals.accepted} accepted proposals`}
              />
              <MetricCard
                title="Negotiations"
                value={data.negotiations.total}
                icon={Handshake}
                description={`${data.negotiations.accepted} accepted negotiations`}
              />
              <MetricCard
                title="Leases"
                value={data.leases.total}
                icon={Wallet}
                description={`${data.leases.active} active leases`}
              />
            </div>

            <div className="report-section-heading">
              <h2>Operational Analytics</h2>
              <span>Module-wise performance</span>
            </div>

            <div className="report-two-column">
              <Breakdown
                title="Client Status"
                items={[
                  { label: "Active", value: data.clients.active },
                  { label: "Pending", value: data.clients.pending },
                  { label: "Inactive", value: data.clients.inactive },
                ]}
              />
              <Breakdown
                title="Engagement Status"
                items={[
                  { label: "Active", value: data.engagements.active },
                  { label: "Completed", value: data.engagements.completed },
                  { label: "On Hold", value: data.engagements.onHold },
                  { label: "Draft", value: data.engagements.draft },
                ]}
              />
              <Breakdown
                title="Property Availability"
                items={[
                  { label: "Available", value: data.properties.available },
                  {
                    label: "Under Negotiation",
                    value: data.properties.underNegotiation,
                  },
                  { label: "Leased", value: data.properties.leased },
                  { label: "Unavailable", value: data.properties.unavailable },
                ]}
              />
              <Breakdown
                title="Proposal Status"
                items={[
                  { label: "Draft", value: data.proposals.draft },
                  { label: "Sent", value: data.proposals.sent },
                  { label: "Under Review", value: data.proposals.underReview },
                  { label: "Accepted", value: data.proposals.accepted },
                  { label: "Rejected", value: data.proposals.rejected },
                  { label: "Expired", value: data.proposals.expired },
                ]}
              />
              <Breakdown
                title="Negotiation Status"
                items={[
                  { label: "Draft", value: data.negotiations.draft },
                  { label: "Submitted", value: data.negotiations.submitted },
                  { label: "Countered", value: data.negotiations.countered },
                  { label: "Accepted", value: data.negotiations.accepted },
                  { label: "Rejected", value: data.negotiations.rejected },
                  { label: "Withdrawn", value: data.negotiations.withdrawn },
                ]}
              />
              <Breakdown
                title="Site Visit Status"
                items={[
                  { label: "Scheduled", value: data.siteVisits.scheduled },
                  { label: "Completed", value: data.siteVisits.completed },
                  { label: "Cancelled", value: data.siteVisits.cancelled },
                ]}
              />
              <Breakdown
                title="Requirement Status"
                items={[
                  { label: "Draft", value: data.requirements.draft },
                  { label: "Active", value: data.requirements.active },
                  { label: "On Hold", value: data.requirements.onHold },
                  { label: "Fulfilled", value: data.requirements.fulfilled },
                  { label: "Cancelled", value: data.requirements.cancelled },
                ]}
              />
              <Breakdown
                title="Lease Status"
                items={[
                  { label: "Draft", value: data.leases.draft },
                  {
                    label: "Pending Signature",
                    value: data.leases.pendingSignature,
                  },
                  { label: "Active", value: data.leases.active },
                  { label: "Expired", value: data.leases.expired },
                  { label: "Terminated", value: data.leases.terminated },
                  { label: "Renewed", value: data.leases.renewed },
                ]}
              />
            </div>

            <div className="report-section-heading">
              <h2>Financial Overview</h2>
              <span>Values in Indian Rupees (INR)</span>
            </div>

            <div className="report-metrics-grid">
              <MetricCard
                title="Proposal Average Rent"
                value={formatCurrency(data.proposals.financials.averageMonthlyRent)}
                icon={Wallet}
                description="Average monthly proposal rent"
              />
              <MetricCard
                title="Proposal Total Rent"
                value={formatCurrency(data.proposals.financials.totalMonthlyRent)}
                icon={Wallet}
                description="Combined monthly proposal rent"
              />
              <MetricCard
                title="Average Deposit"
                value={formatCurrency(data.proposals.financials.averageSecurityDeposit)}
                icon={Wallet}
                description="Average proposal security deposit"
              />
              <MetricCard
                title="Negotiated Average Rent"
                value={formatCurrency(data.negotiations.averageMonthlyRent)}
                icon={Handshake}
                description="Average current negotiation rent"
              />
              <MetricCard
                title="Lease Monthly Rent"
                value={formatCurrency(data.leases.financials.totalMonthlyRent)}
                icon={Wallet}
                description="Combined monthly lease rent"
              />
              <MetricCard
                title="Negotiation Offer Rounds"
                value={data.negotiations.totalOfferRounds}
                icon={ChartNoAxesCombined}
                description={`${data.negotiations.averageOffersPerNegotiation} average offers per negotiation`}
              />
            </div>

            <div className="report-section-heading">
              <h2>Site Visit Insights</h2>
              <span>Visit activity and consultant performance</span>
            </div>

            <div className="report-two-column">
              <Breakdown
                title="Monthly Site Visits"
                items={data.siteVisits.byMonth.map((item) => ({
                  label: item._id,
                  value: item.count,
                }))}
              />
              <Breakdown
                title="Visits by Consultant"
                items={data.siteVisits.byConsultant.map((item) => ({
                  label: item._id || "Unassigned",
                  value: item.count,
                }))}
              />
            </div>

            <div className="report-metrics-grid report-bottom-grid">
              <MetricCard
                title="Average Visit Duration"
                value={`${data.siteVisits.averageDurationMinutes} min`}
                icon={Activity}
                description="Average duration per site visit"
              />
              <MetricCard
                title="Client Feedback"
                value={data.siteVisits.feedbackCount}
                icon={FileText}
                description="Visits with recorded feedback"
              />
              <MetricCard
                title="Tenant-side Offers"
                value={data.negotiations.tenantSideOffers}
                icon={Handshake}
                description="Tenant and representative offers"
              />
              <MetricCard
                title="Landlord-side Offers"
                value={data.negotiations.landlordSideOffers}
                icon={Handshake}
                description="Landlord and property representative offers"
              />
            </div>

            <div className="report-footer">
              <ChartNoAxesCombined size={15} />
              Analytics are calculated from current workspace records.
            </div>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}

function ClipboardListIcon(props: { size?: number }) {
  return <ChartNoAxesCombined {...props} />;
}
