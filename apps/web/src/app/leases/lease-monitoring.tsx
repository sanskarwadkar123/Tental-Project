"use client";


import { apiFetch } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

type MonitoringLease = {
  _id: string;
  title: string;
  leaseNumber: string;
  endDate: string;
  renewalNoticeDate?: string;
  lockInEndDate?: string;
  daysUntilExpiry?: number;
  daysUntilNotice?: number;
  daysUntilLockInEnds?: number;
};

type MonitoringData = {
  summary: {
    expiringWithin30Days: number;
    expiringWithin60Days: number;
    expiringWithin90Days: number;
    renewalOverdue: number;
    upcomingRenewals: number;
    lockInEnding: number;
    expired: number;
  };
  expiringLeases: MonitoringLease[];
  renewalOverdue: MonitoringLease[];
  upcomingRenewals: MonitoringLease[];
  lockInEnding: MonitoringLease[];
};

export default function LeaseMonitoring() {
  const [data, setData] = useState<MonitoringData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMonitoring = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiFetch(`${API}/leases/monitoring`);
      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.message || "Unable to load lease monitoring");
      }

      setData(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Monitoring request failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonitoring();
  }, [loadMonitoring]);

  const summary = data?.summary;

  const metrics = [
    { label: "Expiring in 30 days", value: summary?.expiringWithin30Days ?? 0, color: "#f87171" },
    { label: "Expiring in 60 days", value: summary?.expiringWithin60Days ?? 0, color: "#fb923c" },
    { label: "Expiring in 90 days", value: summary?.expiringWithin90Days ?? 0, color: "#facc15" },
    { label: "Renewals overdue", value: summary?.renewalOverdue ?? 0, color: "#f87171" },
    { label: "Upcoming renewals", value: summary?.upcomingRenewals ?? 0, color: "#60a5fa" },
    { label: "Lock-in ending", value: summary?.lockInEnding ?? 0, color: "#c084fc" },
    { label: "Expired leases", value: summary?.expired ?? 0, color: "#94a3b8" },
  ];

  const date = (value?: string) =>
    value ? new Date(value).toLocaleDateString("en-IN") : "—";

  const listStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: 14,
    marginTop: 16,
  };

  const panelStyle: React.CSSProperties = {
    background: "#111827",
    border: "1px solid #263244",
    borderRadius: 12,
    padding: 18,
    minWidth: 0,
  };

  const renderList = (
    title: string,
    items: MonitoringLease[],
    dateLabel: string,
    daysKey: "daysUntilExpiry" | "daysUntilNotice" | "daysUntilLockInEnds",
    dateKey: "endDate" | "renewalNoticeDate" | "lockInEndDate"
  ) => (
    <section style={panelStyle}>
      <h3 style={{ fontSize: 15, fontWeight: 700 }}>{title}</h3>
      {items.length === 0 ? (
        <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 14 }}>
          No records found.
        </p>
      ) : (
        <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
          {items.map((lease) => (
            <div
              key={lease._id}
              style={{
                borderTop: "1px solid #263244",
                paddingTop: 12,
              }}
            >
              <p style={{ fontWeight: 600 }}>{lease.title}</p>
              <p style={{ color: "#94a3b8", fontSize: 12, marginTop: 4 }}>
                {lease.leaseNumber}
              </p>
              <p style={{ color: "#cbd5e1", fontSize: 12, marginTop: 6 }}>
                {dateLabel}: {date(lease[dateKey])}
              </p>
              <p style={{ color: "#60a5fa", fontSize: 12, marginTop: 4 }}>
                {lease[daysKey] != null
                  ? `${Math.abs(lease[daysKey]!)} days ${
                      lease[daysKey]! < 0 ? "overdue" : "remaining"
                    }`
                  : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <section style={{ marginTop: 28 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ fontSize: 21, fontWeight: 700 }}>
            Lease Expiry & Renewal Monitoring
          </h2>
          <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 6 }}>
            Track upcoming expiries, renewal deadlines and lock-in periods.
          </p>
        </div>
        <button
          onClick={loadMonitoring}
          disabled={loading}
          style={{
            background: "#1e3a5f",
            color: "#bfdbfe",
            border: "1px solid #31547d",
            borderRadius: 8,
            padding: "9px 14px",
            cursor: "pointer",
          }}
        >
          {loading ? "Refreshing..." : "Refresh Monitoring"}
        </button>
      </div>

      {error && (
        <p style={{ color: "#f87171", marginTop: 16 }}>{error}</p>
      )}

      {loading && !data ? (
        <p style={{ color: "#94a3b8", marginTop: 18 }}>
          Loading monitoring data...
        </p>
      ) : (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
              gap: 12,
              marginTop: 18,
            }}
          >
            {metrics.map((metric) => (
              <div key={metric.label} style={panelStyle}>
                <p style={{ color: "#94a3b8", fontSize: 12 }}>
                  {metric.label}
                </p>
                <h3
                  style={{
                    fontSize: 27,
                    fontWeight: 700,
                    color: metric.color,
                    marginTop: 10,
                  }}
                >
                  {metric.value}
                </h3>
              </div>
            ))}
          </div>

          {data && (
            <div style={listStyle}>
              {renderList(
                "Expiring Leases",
                data.expiringLeases,
                "Expiry date",
                "daysUntilExpiry",
                "endDate"
              )}
              {renderList(
                "Overdue Renewal Notices",
                data.renewalOverdue,
                "Notice date",
                "daysUntilNotice",
                "renewalNoticeDate"
              )}
              {renderList(
                "Upcoming Renewals",
                data.upcomingRenewals,
                "Notice date",
                "daysUntilNotice",
                "renewalNoticeDate"
              )}
              {renderList(
                "Lock-in Period Ending",
                data.lockInEnding,
                "Lock-in end date",
                "daysUntilLockInEnds",
                "lockInEndDate"
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
