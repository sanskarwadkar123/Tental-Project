"use client";

import { usePathname } from "next/navigation";
import { Bell, ChevronDown, Search } from "lucide-react";

const pageNames: Record<string, string> = {
  "/": "Dashboard",
  "/crm": "CRM & Clients",
  "/engagements": "Engagements",
  "/requirements": "Requirements",
  "/properties": "Properties",
  "/matching": "Matching & Shortlists",
  "/site-visits": "Site Visits",
  "/proposals": "Proposals",
  "/financial-analysis": "Financial Analysis",
  "/negotiations": "Negotiations",
  "/leases": "Lease Management",
  "/documents": "Documents",
  "/activities": "Tasks & Activities",
  "/reports": "Reports & Analytics",
  "/settings": "Settings",
};

export default function WorkspaceHeader() {
  const pathname = usePathname();
  const currentPage = pageNames[pathname] || "Workspace";

  return (
    <header className="topbar">
      <div className="breadcrumbs">
        Workspace <span>/</span> <b>{currentPage}</b>
      </div>

      <div className="top-actions">
        <button className="icon-button" aria-label="Search">
          <Search size={18} />
        </button>

        <button
          className="icon-button notification"
          aria-label="Notifications"
        >
          <Bell size={18} />
        </button>

        <div className="profile">
          <div className="profile-avatar">SW</div>

          <div>
            <b>Workspace Admin</b>
            <small>Administrator</small>
          </div>

          <ChevronDown size={15} />
        </div>
      </div>
    </header>
  );
}
