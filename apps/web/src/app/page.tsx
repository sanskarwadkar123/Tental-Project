"use client";

import { dashboardPath } from "@/lib/dashboard";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  FileText,
  FolderKanban,
  MapPin,
  Plus,
  UsersRound,
} from "lucide-react";

import WorkspaceShell from "@/components/layout/workspace-shell";
import { useAuth } from "@/components/auth/auth-provider";
import { apiFetch } from "@/lib/api";

const API = process.env.NEXT_PUBLIC_API_URL;

interface Client { _id: string; name: string; company: string; status: string; createdAt?: string }
interface Engagement { _id: string; title: string; status: string; targetDate?: string; client?: { name?: string; company?: string }; engagementType?: string }
interface Property { _id: string; propertyName?: string; status?: string }
interface Visit { _id: string; visitDate: string; startTime?: string; status?: string; property?: { propertyName?: string; address?: string }; client?: { name?: string; company?: string } }
interface Task { _id: string; title: string; dueDate?: string; status?: string; priority?: string }

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}
function shortDate(value?: string) {
  if (!value) return "Date to be confirmed";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(value));
}
function isFuture(value?: string) { return Boolean(value && new Date(value).getTime() >= new Date(new Date().toDateString()).getTime()); }

async function getData<T>(path: string): Promise<T[]> {
  if (!API) throw new Error("Workspace API is not configured.");
  const response = await apiFetch(`${API}/${path}`);
  const result = await response.json() as { success?: boolean; data?: T[]; message?: string };
  if (!response.ok || !result.success) throw new Error(result.message || `Could not load ${path}.`);
  return result.data || [];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [windowDays, setWindowDays] = useState(30);

  useEffect(() => {
    if (!user) return;
    if (user.role === "Landlord" || user.role === "Tenant") {
      window.location.replace(dashboardPath(user.role));
      return;
    }
    let live = true;
    void Promise.all([
      getData<Client>("clients"), getData<Engagement>("engagements"), getData<Property>("properties"),
      getData<Visit>("site-visits"), getData<Task>("tasks"),
    ]).then(([c, e, p, v, t]) => {
      if (!live) return;
      setClients(c); setEngagements(e); setProperties(p); setVisits(v); setTasks(t);
    }).catch(cause => {
      if (live) setError(cause instanceof Error ? cause.message : "Workspace data could not be loaded.");
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user]);

  const upcomingVisits = useMemo(() => visits.filter(item => isFuture(item.visitDate) && item.status !== "Cancelled").sort((a, b) => +new Date(a.visitDate) - +new Date(b.visitDate)).slice(0, 4), [visits]);
  const dueTasks = useMemo(() => tasks.filter(item => item.status !== "Completed" && isFuture(item.dueDate)).sort((a, b) => +new Date(a.dueDate || 0) - +new Date(b.dueDate || 0)).slice(0, 4), [tasks]);
  const activeEngagements = engagements.filter(item => item.status === "Active");
  const stages = ["Draft", "Active", "On Hold", "Completed"];
  const windowStart = new Date(); windowStart.setDate(windowStart.getDate() - windowDays);
  const recentClients = clients.filter(item => item.createdAt && new Date(item.createdAt) >= windowStart).slice(0, 5);
  const greeting = new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false }).format(new Date());
  const salutation = Number(greeting) < 12 ? "Good morning" : Number(greeting) < 17 ? "Good afternoon" : "Good evening";

  return (
    <WorkspaceShell>
      <div className="overview-page">
        <header className="overview-heading">
          <div>
            <p className="overview-date">{dateLabel(new Date())}</p>
            <h1>{salutation}{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
            <p className="overview-subtitle">Here is the work that needs your attention.</p>
          </div>
          <div className="overview-actions">
            {(user?.role === "Admin" || user?.role === "Super Admin") && <Link className="overview-secondary-action" href="/admin/dashboard">Review listings</Link>}
            {user?.role === "Consultant" && <Link className="overview-secondary-action" href="/sales">Sales CRM</Link>}
            {user?.role === "Consultant" && <Link className="overview-secondary-action" href="/enquiries">Assigned enquiries</Link>}
            <Link className="overview-secondary-action" href="/crm"><Plus size={16} /> Add client</Link>
            <Link className="overview-primary-action" href="/engagements?new=1"><Plus size={16} /> New engagement</Link>
          </div>
        </header>

        {error && <div className="overview-alert" role="alert"><CircleAlert size={17} /><span>{error}</span><button onClick={() => window.location.reload()}>Retry</button></div>}

        <section className="overview-metrics" aria-label="Workspace summary">
          <article><span>Clients</span><strong>{loading ? "–" : clients.length}</strong><small>{clients.filter(c => c.status === "Active").length} active relationships</small><UsersRound /></article>
          <article><span>Active mandates</span><strong>{loading ? "–" : activeEngagements.length}</strong><small>{engagements.filter(e => e.status === "Draft").length} awaiting activation</small><FolderKanban /></article>
          <article><span>Available properties</span><strong>{loading ? "–" : properties.filter(p => p.status === "Available").length}</strong><small>{properties.length} tracked in inventory</small><Building2 /></article>
          <article><span>Upcoming visits</span><strong>{loading ? "–" : upcomingVisits.length}</strong><small>Scheduled site inspections</small><CalendarDays /></article>
        </section>

        <section className="overview-main-grid">
          <article className="overview-panel overview-pipeline">
            <div className="overview-panel-head"><div><h2>Mandate pipeline</h2><p>Progress across your tenant representation work</p></div><Link href="/engagements">All engagements <ArrowUpRight size={15} /></Link></div>
            <div className="pipeline-stages">{stages.map(stage => <div key={stage}><span>{stage}</span><strong>{loading ? "–" : engagements.filter(item => item.status === stage).length}</strong><i><b style={{ width: `${engagements.length ? Math.max(4, engagements.filter(item => item.status === stage).length / engagements.length * 100) : 0}%` }} /></i></div>)}</div>
            {activeEngagements.length ? <div className="overview-record-list">{activeEngagements.slice(0, 4).map(item => <Link key={item._id} href="/engagements" className="overview-record"><span className="overview-record-icon"><FolderKanban size={17} /></span><span className="overview-record-copy"><strong>{item.title}</strong><small>{item.client?.company || item.client?.name || "Client not linked"} · {item.engagementType || "Mandate"}</small></span><span className="overview-record-date">{shortDate(item.targetDate)}<ArrowRight size={15} /></span></Link>)}</div> : <div className="overview-empty"><span>No active mandates yet</span><p>Create an engagement to start tracking a client assignment.</p><Link href="/engagements?new=1">Create first engagement <ArrowRight size={15} /></Link></div>}
          </article>

          <article className="overview-panel overview-activity">
            <div className="overview-panel-head"><div><h2>Coming up</h2><p>Visits and follow ups on the calendar</p></div><Link href="/site-visits" aria-label="View site visits"><CalendarDays size={18} /></Link></div>
            {upcomingVisits.length || dueTasks.length ? <div className="overview-record-list">
              {upcomingVisits.map(item => <Link key={item._id} href="/site-visits" className="overview-record"><span className="overview-record-icon"><MapPin size={17} /></span><span className="overview-record-copy"><strong>{item.property?.propertyName || item.property?.address || "Site visit"}</strong><small>{item.client?.company || item.client?.name || "Client visit"}{item.startTime ? ` · ${item.startTime}` : ""}</small></span><span className="overview-record-date">{shortDate(item.visitDate)}</span></Link>)}
              {dueTasks.slice(0, Math.max(0, 4 - upcomingVisits.length)).map(item => <Link key={item._id} href="/activities" className="overview-record"><span className="overview-record-icon"><Clock3 size={17} /></span><span className="overview-record-copy"><strong>{item.title}</strong><small>{item.priority || "Task"} follow up</small></span><span className="overview-record-date">{shortDate(item.dueDate)}</span></Link>)}
            </div> : <div className="overview-empty overview-empty-compact"><span>Nothing scheduled</span><p>Site visits and open follow ups will appear here.</p><Link href="/site-visits">Schedule a visit <ArrowRight size={15} /></Link></div>}
          </article>
        </section>

        <section className="overview-panel overview-clients">
          <div className="overview-panel-head"><div><h2>Recently added clients</h2><p>New relationships created in the selected period</p></div><div className="overview-client-tools"><label className="sr-only" htmlFor="overview-period">Client date range</label><select id="overview-period" value={windowDays} onChange={event => setWindowDays(Number(event.target.value))}><option value={7}>Past 7 days</option><option value={30}>Past 30 days</option><option value={90}>Past 90 days</option></select><Link href="/crm">Client directory <ArrowUpRight size={15} /></Link></div></div>
          {loading ? <p className="overview-table-message">Loading workspace records…</p> : recentClients.length ? <div className="overview-client-table"><div className="overview-client-row overview-client-header"><span>Client</span><span>Company</span><span>Relationship</span><span>Added</span></div>{recentClients.map(client => <Link href="/crm" key={client._id} className="overview-client-row"><span><i>{client.name.slice(0,1).toUpperCase()}</i><strong>{client.name}</strong></span><span>{client.company}</span><span><b className={`overview-status ${client.status.toLowerCase()}`}>{client.status}</b></span><span>{client.createdAt ? shortDate(client.createdAt) : "—"}</span></Link>)}</div> : <div className="overview-empty overview-clients-empty"><span><CheckCircle2 size={18} /> No new clients in this period</span><p>Adjust the date range or add a client relationship.</p><Link href="/crm">Open client directory <ArrowRight size={15} /></Link></div>}
        </section>

        <footer className="overview-footer"><span>Tenant Workspace</span><span>Commercial real estate advisory</span><Link href="/reports"><FileText size={14} /> Reports</Link></footer>
      </div>
    </WorkspaceShell>
  );
}
