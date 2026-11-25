
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import WorkspaceSidebar from "./workspace-sidebar";
import WorkspaceHeader from "./workspace-header";

interface WorkspaceShellProps {
  children: React.ReactNode;
}

export default function WorkspaceShell({
  children,
}: WorkspaceShellProps) {
  const router = useRouter();
  const { ready, user } = useAuth();

  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  if (!ready || !user) {
    return (
      <main className="auth-loading" aria-live="polite">
        <div className="auth-spinner" />
        <span>Checking your session…</span>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <WorkspaceSidebar />

      <section className="main-area">
        <WorkspaceHeader />

        <div className="page-content">
          {children}
        </div>
      </section>
    </main>
  );
}
