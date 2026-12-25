"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, UserRoundPlus } from "lucide-react";

import Button from "@/components/ui/button";
import Input from "@/components/ui/input";

const API = process.env.NEXT_PUBLIC_API_URL;

interface InvitationDetails {
  email: string;
  role: string;
  expiresAt: string;
}

export default function AcceptInvitationPage() {
  const [token, setToken] = useState("");
  const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const invitationCheckStarted = useRef(false);

  useEffect(() => {
    // React StrictMode replays effects in development. The URL token is removed
    // below, so guard the effect before reading the query or starting a request.
    if (invitationCheckStarted.current) return;
    invitationCheckStarted.current = true;

    const invitationToken = new URLSearchParams(window.location.hash.slice(1)).get("token") || new URLSearchParams(window.location.search).get("token") || "";
    setToken(invitationToken);
    window.history.replaceState(window.history.state, "", window.location.pathname);

    if (!API || !/^[a-fA-F0-9]{64}$/.test(invitationToken)) {
      setError("This invitation link is invalid or incomplete. Ask your workspace administrator for a new one.");
      setLoading(false);
      return;
    }

    void (async () => {
      try {
        const response = await fetch(`${API}/invitations/validate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: invitationToken }),
          cache: "no-store",
        });
        const result = await response.json() as { success?: boolean; data?: InvitationDetails; message?: string };
        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || "This invitation link is invalid or expired.");
        }
        setInvitation(result.data);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to check this invitation.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (!API || !token) {
      setError("This invitation is no longer available. Ask your administrator for a new link.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API}/auth/accept-invitation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name: name.trim(), password }),
        cache: "no-store",
      });
      const result = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create the account.");
      }
      setToken("");
      setPassword("");
      setConfirmPassword("");
      setComplete(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create the account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell-single">
        <section className="auth-panel" aria-labelledby="invite-heading">
          <div className="auth-card">
            <p className="auth-form-kicker">WORKSPACE INVITATION</p>
            <h2 id="invite-heading">{complete ? "Your account is ready" : "Set up your account"}</h2>
            {complete ? (
              <>
                <p className="auth-subtitle">Your account has been created. Sign in with your new password to continue.</p>
                <div className="auth-success" role="status">Account setup complete.</div>
                <Link className="auth-back-link" href="/login">Continue to sign in <ArrowLeft size={15} /></Link>
              </>
            ) : loading ? (
              <p className="auth-subtitle" role="status">Checking your invitation…</p>
            ) : invitation ? (
              <>
                <p className="auth-subtitle">You were invited as a {invitation.role}. Create your profile and password to join the workspace.</p>
                <div className="auth-invitation-summary"><span>Work email</span><strong>{invitation.email}</strong></div>
                {error && <div className="auth-error" role="alert" aria-live="polite">{error}</div>}
                <form className="auth-form" onSubmit={handleSubmit}>
                  <Input label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} />
                  <div className="auth-password-field">
                    <Input
                      label="Create password"
                      name="new-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={12}
                      maxLength={128}
                      pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{12,128}"
                      title="Use 12–128 characters with uppercase and lowercase letters, a number, and a symbol."
                      required
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                    />
                    <button className="auth-password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <Input label="Confirm password" name="confirm-password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} />
                  <p className="ui-input-hint">Use at least 12 characters, including uppercase and lowercase letters, a number, and a symbol.</p>
                  <Button type="submit" loading={submitting} className="auth-submit">
                    {!submitting && <UserRoundPlus size={16} />}
                    {submitting ? "Creating account…" : "Create account"}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <p className="auth-subtitle">{error || "This invitation could not be verified."}</p>
                <Link className="auth-back-link" href="/login">Back to sign in <ArrowLeft size={15} /></Link>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
