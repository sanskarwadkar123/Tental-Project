"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import {
  Activity,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  MapPin,
  Users,
  Wallet,
  CircleHelp,
} from "lucide-react";
import Link from "next/link";

const mainNavigation = [
  { label: "Overview", icon: LayoutDashboard, href: "/" },
  { label: "Clients", icon: Users, href: "/crm" },
  { label: "Engagements", icon: FolderKanban, href: "/engagements" },
  { label: "Requirements", icon: ClipboardList, href: "/requirements" },
  { label: "Properties", icon: Building2, href: "/properties" },
  { label: "Matching & Shortlists", icon: MapPin, href: "/matching" },
  { label: "Site Visits", icon: CalendarDays, href: "/site-visits" },
  { label: "Proposals", icon: FileText, href: "/proposals" },
  { label: "Financial Analysis", icon: Wallet, href: "/financial-analysis" },
  { label: "Negotiations", icon: Handshake, href: "/negotiations" },
  { label: "Lease Management", icon: FileText, href: "/leases" },
  { label: "Reports & Analytics", icon: ChartNoAxesCombined, href: "/reports" },
];

const operationsNavigation = [
  { label: "Documents", icon: FolderKanban, href: "/documents" },
  { label: "Tasks & Activities", icon: Activity, href: "/activities" },
];

const advisoryNavigation = [
  { label: "Users & Access", icon: Users, href: "/users", adminOnly: true },
];

export default function WorkspaceSidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const navigation = mainNavigation;
  const adminNavigation = advisoryNavigation.filter(item => user?.role === "Admin" || user?.role === "Super Admin");
  const workspaceInitials = user?.workspaceName
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join("") || "TW";

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Building2 size={21} />
        </div>
        <div>
          <strong>
            Tenant<span>Workspace</span>
          </strong>
          <small>REAL ESTATE ADVISORY</small>
        </div>
      </div>

      <div className="workspace-switch">
        <div className="workspace-avatar">{workspaceInitials}</div>
        <div>
          <b>{user?.workspaceName || "Tenant Workspace"}</b>
          <small>Commercial real estate team</small>
        </div>
      </div>

      <div className="nav-label">WORKSPACE</div>

      <nav>
        {navigation.map(({ label, icon: Icon, href }) => (
            <Link
            key={label}
            href={href}
              className={`nav-item ${pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ? "active" : ""}`}
          >
            <Icon size={17} />
            <span>{label}</span>
            {label === "Site Visits" && <i className="nav-dot" />}
            </Link>
        ))}
      </nav>

      <div className="nav-label operations-label">OPERATIONS</div>

      <nav>
        {operationsNavigation.map(({ label, icon: Icon, href }) => (
          <Link
            key={label}
            className={`nav-item ${pathname === href || pathname.startsWith(`${href}/`) ? "active" : ""}`}
            href={href}
          >
            <Icon size={17} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      {adminNavigation.length > 0 && <>
        <div className="nav-label operations-label">ADMINISTRATION</div>
        <nav>{adminNavigation.map(({ label, icon: Icon, href }) => <Link key={label} className={`nav-item ${pathname.startsWith(href) ? "active" : ""}`} href={href}><Icon size={17} /><span>{label}</span></Link>)}</nav>
      </>}

      <div className="sidebar-bottom">
        <div className="help-icon">
          <CircleHelp size={17} />
        </div>
        <div>
          <b>Need help?</b>
          <small>Contact your administrator</small>
        </div>
      </div>
    </aside>
  );
}
