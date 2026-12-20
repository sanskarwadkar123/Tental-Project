"use client";

import { usePathname, useRouter } from "next/navigation";
import { LogOut, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";

const pageNames: Record<string, string> = {
  "/": "Dashboard",
  "/crm": "Clients",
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
  "/users": "Users & Access",
};

const searchDestinations = [
  ["Listing enquiries", "/enquiries"], ["Overview", "/"], ["Clients", "/crm"], ["Users & Access", "/users"], ["Engagements", "/engagements"],
  ["Requirements", "/requirements"], ["Properties", "/properties"], ["Matching & Shortlists", "/matching"],
  ["Site Visits", "/site-visits"], ["Proposals", "/proposals"], ["Financial Analysis", "/financial-analysis"],
  ["Negotiations", "/negotiations"], ["Lease Management", "/leases"], ["Documents", "/documents"],
  ["Tasks & Activities", "/activities"], ["Reports & Analytics", "/reports"],
] as const;

export default function WorkspaceHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchDestinations.filter(([label, href]) =>
    (href !== "/enquiries" || ["Tenant","Admin","Super Admin","Consultant","Landlord"].includes(user?.role || "")) &&
    (href !== "/users" || user?.role === "Admin" || user?.role === "Super Admin") &&
    label.toLowerCase().includes(query.trim().toLowerCase())
  ), [query, user?.role]);
  const currentPage = pageNames[pathname] || "Workspace";
  const initials = (user?.name || "U")
    .split(/\s+/)
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSearchOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    function onGlobalShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onGlobalShortcut);
    return () => window.removeEventListener("keydown", onGlobalShortcut);
  }, []);

  function openSearch() { setQuery(""); setSearchOpen(true); }
  function goToSearchResult(href: string) { setSearchOpen(false); router.push(href); }

  return (
    <header className="topbar">
      <div className="breadcrumbs">
        Workspace <span>/</span> <b>{currentPage}</b>
      </div>

      <div className="top-actions">
        <button className="icon-button" aria-label="Search workspace pages" title="Search pages" onClick={openSearch}>
          <Search size={18} />
        </button>

        <div className="profile">
          <div className="profile-avatar">{initials}</div>
          <div className="profile-details">
            <b>{user?.name}</b>
            <small>{user?.role}</small>
          </div>
          <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}>
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {searchOpen && <div className="workspace-search-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
        <section className="workspace-search-dialog" role="dialog" aria-modal="true" aria-label="Search workspace pages">
          <div className="workspace-search-field"><Search size={18} /><input ref={searchInput} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search workspace pages…" aria-label="Search workspace pages" /><kbd>ESC</kbd><button type="button" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={17} /></button></div>
          <p className="workspace-search-caption">PAGES</p>
          <div className="workspace-search-results">{results.length ? results.map(([label, href]) => <button key={href} type="button" onClick={() => goToSearchResult(href)}><Search size={15} /><span>{label}</span><small>Open page</small></button>) : <p className="workspace-search-empty">No matching workspace pages.</p>}</div>
          <div className="workspace-search-hint">Use search to jump to a workspace section. Press Esc to close.</div>
        </section>
      </div>}
    </header>
  );
}
