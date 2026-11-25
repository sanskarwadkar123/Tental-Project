"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock3, Mail, Settings2, ShieldCheck } from "lucide-react";

import Button from "@/components/ui/button";
import Input from "@/components/ui/input";

const API = process.env.NEXT_PUBLIC_API_URL;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [emailSetupNeeded, setEmailSetupNeeded] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setError("");
    setEmailSetupNeeded(false);

    try {
      if (!API) throw new Error("Password reset is unavailable. Contact your workspace administrator.");
      const response = await fetch(`${API}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
        cache: "no-store",
      });
      const result = await response.json() as { success?: boolean; message?: string; code?: string };
      if (!response.ok || !result.success) {
        if (result.code === "PASSWORD_RESET_EMAIL_NOT_CONFIGURED") {
          setEmailSetupNeeded(true);
          throw new Error("Password recovery email is not set up yet. Contact your workspace administrator to enable email delivery.");
        }
        throw new Error(result.message || "Unable to request a password reset.");
      }
      window.sessionStorage.setItem("tenant-workspace.reset-email", email.trim().toLowerCase());
      setMessage(result.message || "If an active account exists for that email, a verification code will be sent.");
      router.push("/reset-password");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to request a password reset.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell-single">
        <section className="auth-panel" aria-labelledby="forgot-heading">
          <div className="auth-card">
            <div className="recovery-brand-mark" aria-hidden="true"><ShieldCheck size={19} /></div>
            <p className="auth-form-kicker">ACCOUNT RECOVERY</p>
            <h2 id="forgot-heading">Forgot your password?</h2>
            <p className="auth-subtitle">Enter the work email for your account. If it is active, we’ll send a one-time verification code.</p>

            <ol className="recovery-steps" aria-label="Password recovery steps">
              <li className="current"><span>1</span><b>Request code</b></li>
              <li><span>2</span><b>Verify email</b></li>
              <li><span>3</span><b>Set password</b></li>
            </ol>

            {message && <div className="auth-success" role="status" aria-live="polite">{message}</div>}
            {error && (
              <div className={emailSetupNeeded ? "auth-setup-notice" : "auth-error"} role="alert" aria-live="polite">
                {emailSetupNeeded && <Settings2 size={16} aria-hidden="true" />}
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="auth-form">
              <Input
                label="Work email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
              <Button type="submit" loading={submitting} className="auth-submit">
                {!submitting && <Mail size={16} />}
                {submitting ? "Sending code…" : "Send verification code"}
              </Button>
            </form>

            <p className="recovery-security-note"><Clock3 size={14} /> Codes expire after 10 minutes and can only be used once.</p>

            <Link className="auth-back-link" href="/login"><ArrowLeft size={15} /> Back to sign in</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
