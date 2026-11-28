"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Clock3, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { useAuth } from "@/components/auth/auth-provider";
import { saveAccessToken } from "@/lib/api";

const API = process.env.NEXT_PUBLIC_API_URL;
type SignupStep = "details" | "verify";

interface WorkspaceSignupResponse {
  success?: boolean;
  message?: string;
  code?: string;
  email?: string;
  accessToken?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    workspaceId: string;
    workspaceName: string;
    workspaceSlug: string;
  };
}

export default function CreateWorkspacePage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [step, setStep] = useState<SignupStep>("details");
  const [workspaceName, setWorkspaceName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);

  useEffect(() => {
    const pendingEmail = window.sessionStorage.getItem("tenant-workspace.verify-email");
    if (pendingEmail) {
      setEmail(pendingEmail);
      setStep("verify");
    }
  }, []);

  async function post(path: string, body: Record<string, string>) {
    if (!API) throw new Error("Workspace creation is unavailable. Contact your administrator.");
    let response: Response;
    try {
      response = await fetch(`${API}/workspaces/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
    } catch {
      throw new Error("Can't connect right now. Please try again shortly.");
    }
    const result = await response.json() as WorkspaceSignupResponse;
    if (!response.ok || !result.success) {
      throw new Error(result.message || "Workspace creation could not be completed.");
    }
    return result;
  }

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await post("register", {
        workspaceName: workspaceName.trim(),
        ownerName: ownerName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      const normalizedEmail = result.email || email.trim().toLowerCase();
      window.sessionStorage.setItem("tenant-workspace.verify-email", normalizedEmail);
      setEmail(normalizedEmail);
      setPassword("");
      setConfirmPassword("");
      setStep("verify");
      setMessage(result.message || "Check your email for a verification code.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Workspace creation could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await post("verify", { email, otp });
      if (!result.accessToken || !result.user) throw new Error("Verification response was incomplete.");
      saveAccessToken(result.accessToken);
      window.sessionStorage.removeItem("tenant-workspace.verify-email");
      window.sessionStorage.setItem("tenant-workspace.user", JSON.stringify(result.user));
      window.location.assign("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Email verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await post("resend-code", { email });
      setMessage(result.message || "If signup is waiting for verification, a new code has been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A new code could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell-single">
        <section className="auth-panel" aria-labelledby="create-workspace-heading">
          <div className="auth-card">
            <div className="recovery-brand-mark" aria-hidden="true"><Building2 size={19} /></div>
            <p className="auth-form-kicker">NEW WORKSPACE</p>
            <h2 id="create-workspace-heading">{step === "details" ? "Create your workspace" : "Verify your email"}</h2>
            <p className="auth-subtitle">
              {step === "details"
                ? "Set up a secure workspace for your commercial real estate team."
                : `Enter the one-time code sent to ${email}. Your workspace activates after verification.`}
            </p>

            <ol className="recovery-steps workspace-steps" aria-label="Workspace setup steps">
              <li className={step === "details" ? "current" : "complete"}><span>1</span><b>Workspace details</b></li>
              <li className={step === "verify" ? "current" : "upcoming"}><span>2</span><b>Verify email</b></li>
            </ol>

            {message && <div className="auth-success" role="status" aria-live="polite">{message}</div>}
            {error && <div className="auth-error" role="alert" aria-live="polite">{error}</div>}

            {step === "details" ? (
              <form onSubmit={requestCode} className="auth-form">
                <Input
                  label="Workspace name"
                  name="workspaceName"
                  autoComplete="organization"
                  placeholder="Acme Realty Advisors"
                  minLength={2}
                  maxLength={120}
                  required
                  value={workspaceName}
                  onChange={event => setWorkspaceName(event.target.value)}
                />
                <Input
                  label="Your name"
                  name="ownerName"
                  autoComplete="name"
                  placeholder="Full name"
                  minLength={2}
                  maxLength={100}
                  required
                  value={ownerName}
                  onChange={event => setOwnerName(event.target.value)}
                />
                <Input
                  label="Work email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  required
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                />
                <Input
                  label="Password"
                  name="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  hint="At least 12 characters with uppercase, lowercase, number, and symbol."
                />
                <Input
                  label="Confirm password"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                />
                <Button type="submit" loading={busy} className="auth-submit">
                  {!busy && <Mail size={16} />}
                  {busy ? "Creating workspace…" : "Create workspace and send code"}
                </Button>
              </form>
            ) : (
              <form onSubmit={verifyCode} className="auth-form">
                <Input label="Work email" type="email" value={email} readOnly />
                <Input
                  label="Six-digit verification code"
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                  value={otp}
                  onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <Button type="submit" loading={busy} className="auth-submit">
                  {!busy && <ShieldCheck size={16} />}
                  {busy ? "Verifying…" : "Verify and open workspace"}
                </Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => void resendCode()}>
                  <Mail size={15} /> Send a new code
                </Button>
                <p className="recovery-security-note"><Clock3 size={14} /> Codes expire after 10 minutes and can only be used once.</p>
              </form>
            )}

            <div className="auth-secure-note">
              <LockKeyhole size={15} />
              <span>Your company’s records are kept in its own workspace.</span>
            </div>
            <Link className="auth-back-link" href="/login">Already have an account? Sign in</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
