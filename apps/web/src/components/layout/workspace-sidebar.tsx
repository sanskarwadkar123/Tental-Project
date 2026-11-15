"use client";

import { usePathname } from "next/navigation";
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
  Settings,
  Users,
  Wallet,
  CircleHelp,
  ChevronDown,
} from "lucide-react";

const mainNavigation = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/" },
  { label: "CRM & Clients", icon: Users, href: "/crm" },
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
  { label: "Settings", icon: Settings, href: "/settings" },
];

export default function WorkspaceSidebar() {
  const pathname = usePathname();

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
        <div className="workspace-avatar">TW</div>
        <div>
          <b>Workspace</b>
          <small>Internal operations</small>
        </div>
        <ChevronDown size={15} />
      </div>

      <div className="nav-label">WORKSPACE</div>

      <nav>
        {mainNavigation.map(({ label, icon: Icon, href }) => (
          <a
            key={label}
            href={href}
            className={`nav-item ${pathname === href ? "active" : ""}`}
          >
            <Icon size={17} />
            <span>{label}</span>
            {label === "Site Visits" && <i className="nav-dot" />}
          </a>
        ))}
      </nav>

      <div className="nav-label operations-label">OPERATIONS</div>

      <nav>
        {operationsNavigation.map(({ label, icon: Icon, href }) => (
          <a
            key={label}
            className={`nav-item ${pathname === href ? "active" : ""}`}
            href={href}
          >
            <Icon size={17} />
            <span>{label}</span>
          </a>
        ))}
      </nav>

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
