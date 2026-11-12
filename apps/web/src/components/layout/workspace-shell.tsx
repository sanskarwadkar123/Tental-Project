
import WorkspaceSidebar from "./workspace-sidebar";
import WorkspaceHeader from "./workspace-header";

interface WorkspaceShellProps {
  children: React.ReactNode;
}

export default function WorkspaceShell({
  children,
}: WorkspaceShellProps) {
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
