"use client";

import { useCallback, useEffect, useState } from "react";
import { Mail, RefreshCw, ShieldAlert } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL;

interface CapturedEmail {
  id: string;
  receivedAt: string;
  to: string;
  subject: string;
  text: string;
}

export default function DevMailboxPage() {
  const [messages, setMessages] = useState<CapturedEmail[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!API) {
      setError("API URL is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${API}/_dev/mailbox`, { cache: "no-store" });
      const result = await response.json() as { success?: boolean; data?: CapturedEmail[] };
      if (!response.ok || !result.success) {
        throw new Error("Local mail capture is disabled. Start the API with DEV_EMAIL_CAPTURE=true.");
      }
      setMessages(result.data ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load local email.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "development") void refresh();
  }, [refresh]);

  if (process.env.NODE_ENV !== "development") return null;

  return (
    <main style={{ minHeight: "100vh", background: "#f5f1e8", color: "#352b1d", padding: "48px 20px", fontFamily: "Arial, sans-serif" }}>
      <section style={{ maxWidth: 820, margin: "0 auto", background: "#fffdf8", border: "1px solid #e8dcc5", borderRadius: 16, padding: 28, boxShadow: "0 16px 48px #382b1514" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#936b27", fontWeight: 700, letterSpacing: ".12em", fontSize: 12 }}><Mail size={16} /> LOCAL OTP MAILBOX</div>
            <h1 style={{ margin: "12px 0 6px", fontFamily: "Georgia, serif", fontSize: 32, fontWeight: 500 }}>Captured messages</h1>
            <p style={{ margin: 0, color: "#736957", lineHeight: 1.5 }}>Development only. Messages stay in API memory and expire after one hour.</p>
          </div>
          <button type="button" onClick={() => void refresh()} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: 8, border: 0, borderRadius: 8, background: "#a77d2d", color: "white", padding: "12px 16px", fontWeight: 700, cursor: "pointer" }}>
            <RefreshCw size={15} /> {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        <div role="note" style={{ marginTop: 24, borderRadius: 8, border: "1px solid #e4cc9b", background: "#fbf4e3", padding: 14, display: "flex", gap: 10, alignItems: "flex-start", color: "#725119", lineHeight: 1.5 }}>
          <ShieldAlert size={18} style={{ flex: "none", marginTop: 1 }} /> OTPs shown here are for local development only. This mailbox is disabled outside development.
        </div>
        {error && <p role="alert" style={{ marginTop: 24, border: "1px solid #e6b6ac", background: "#fff0ed", padding: 14, borderRadius: 8, color: "#8a3023" }}>{error}</p>}
        {!error && !loading && messages.length === 0 && <div style={{ marginTop: 26, padding: 42, textAlign: "center", border: "1px dashed #d7c8ad", borderRadius: 12, color: "#736957" }}>No captured emails yet. Request a workspace verification code or password reset, then refresh this page.</div>}
        <div style={{ display: "grid", gap: 14, marginTop: 24 }}>
          {messages.map(message => (
            <article key={message.id} style={{ border: "1px solid #e8dcc5", borderRadius: 12, padding: 18, background: "white" }}>
              <div style={{ color: "#8d692e", fontSize: 12, fontWeight: 700, letterSpacing: ".08em" }}>{new Date(message.receivedAt).toLocaleString()}</div>
              <h2 style={{ margin: "8px 0", fontSize: 18 }}>{message.subject}</h2>
              <p style={{ margin: "4px 0", color: "#635947" }}><b>To:</b> {message.to}</p>
              <pre style={{ margin: "14px 0 0", padding: 14, borderRadius: 8, background: "#f8f5ee", whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "14px/1.6 ui-monospace, monospace", color: "#352b1d" }}>{message.text}</pre>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
