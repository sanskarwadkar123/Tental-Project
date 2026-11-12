
"use client";

import { Bell, ChevronDown, Search } from "lucide-react";

export default function WorkspaceHeader() {
  return (
    <header className="topbar">
      <div className="breadcrumbs">
        Workspace <span>/</span> <b>Dashboard</b>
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
