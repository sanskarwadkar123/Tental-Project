
"use client";

import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChevronDown,
  FileText,
  FolderKanban,
  MapPin,
  Plus,
  Users,
  Wallet,
} from "lucide-react";

import WorkspaceShell from "../components/layout/workspace-shell";

const metrics = [
  {
    label: "Active clients",
    value: "—",
    note: "No client records yet",
    icon: Users,
  },
  {
    label: "Active engagements",
    value: "—",
    note: "No active engagements",
    icon: FolderKanban,
  },
  {
    label: "Properties tracked",
    value: "—",
    note: "Your property inventory",
    icon: Building2,
  },
  {
    label: "Upcoming site visits",
    value: "—",
    note: "No scheduled visits",
    icon: CalendarDays,
  },
];

export default function DashboardPage() {
  return (
    <WorkspaceShell>
      {/* Welcome section */}
      <section className="welcome-row">
        <div>
          <div className="eyebrow">
            TUESDAY, NOVEMBER 10, 2026
          </div>

          <h1>Good evening</h1>

          <p>
            Here's what's happening across your workspace.
          </p>
        </div>

        <button className="primary-button">
          <Plus size={17} />
          New engagement
        </button>
      </section>

      {/* Overview heading */}
      <section className="section-heading">
        <div>
          <h2>Workspace overview</h2>
          <p>
            Key activity across your tenant representation business.
          </p>
        </div>

        <button className="filter-button">
          Last 30 days
          <ChevronDown size={15} />
        </button>
      </section>

      {/* KPI cards */}
      <section className="metric-grid">
        {metrics.map(({ label, value, note, icon: Icon }) => (
          <article className="metric-card" key={label}>
            <div className="metric-top">
              <span>{label}</span>

              <div className="metric-icon">
                <Icon size={18} />
              </div>
            </div>

            <div className="metric-value">{value}</div>

            <div className="metric-note">{note}</div>
          </article>
        ))}
      </section>

      {/* Pipeline and activity */}
      <section className="content-grid">
        <article className="panel pipeline-panel">
          <div className="panel-heading">
            <div>
              <h3>Engagement pipeline</h3>
              <p>Track mandates from intake to closure.</p>
            </div>

            <button className="text-button">
              View pipeline
              <ArrowUpRight size={15} />
            </button>
          </div>

          <div className="empty-state">
            <div className="empty-icon">
              <FolderKanban size={23} />
            </div>

            <b>Your pipeline will appear here</b>

            <p>
              Create your first client engagement to start tracking progress.
            </p>

            <button className="secondary-button">
              <Plus size={15} />
              Create engagement
            </button>
          </div>
        </article>

        <article className="panel tasks-panel">
          <div className="panel-heading">
            <div>
              <h3>Upcoming activity</h3>
              <p>Visits, follow-ups and deadlines.</p>
            </div>

            <button className="icon-button" aria-label="Calendar">
              <CalendarDays size={17} />
            </button>
          </div>

          <div className="empty-state compact">
            <div className="empty-icon">
              <CalendarDays size={22} />
            </div>

            <b>No upcoming activity</b>

            <p>
              Scheduled tasks and site visits will show here.
            </p>
          </div>
        </article>
      </section>

      {/* Recent clients */}
      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h3>Recent clients</h3>
            <p>Your latest client relationships.</p>
          </div>

          <button className="text-button">
            View all clients
            <ArrowUpRight size={15} />
          </button>
        </div>

        <div className="table-empty">
          <Users size={19} />
          <span>
            No clients added yet. Your client records will appear here.
          </span>
        </div>
      </section>

      {/* Additional workspace information */}
      <section className="content-grid">
        <article className="panel">
          <div className="panel-heading">
            <div>
              <h3>Property intelligence</h3>
              <p>Monitor your commercial property inventory.</p>
            </div>
            <Building2 size={19} />
          </div>

          <div className="empty-state compact">
            <div className="empty-icon">
              <MapPin size={22} />
            </div>
            <b>No properties tracked</b>
            <p>Property insights will appear here.</p>
          </div>
        </article>

        <article className="panel">
          <div className="panel-heading">
            <div>
              <h3>Financial overview</h3>
              <p>Track lease costs and proposal comparisons.</p>
            </div>
            <Wallet size={19} />
          </div>

          <div className="empty-state compact">
            <div className="empty-icon">
              <FileText size={22} />
            </div>
            <b>No financial reports yet</b>
            <p>Financial analysis will appear here.</p>
          </div>
        </article>
      </section>

      {/* Footer */}
      <footer>
        Tenant Workspace
        <span>•</span>
        Internal operations platform
        <span className="footer-right">Foundation preview</span>
      </footer>
    </WorkspaceShell>
  );
}
