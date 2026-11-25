"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";

import Button from "@/components/ui/button";
import Input from "@/components/ui/input";

const API = process.env.NEXT_PUBLIC_API_URL;
const RESET_EMAIL_KEY = "tenant-workspace.reset-email";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [stage, setStage] = useState<"otp" | "password" | "done">("otp");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setEmail(window.sessionStorage.getItem(RESET_EMAIL_KEY) || "");
  }, []);

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSubmitting(true);
    try {
      if (!API) throw new Error("Password reset is unavailable. Contact your workspace administrator.");
      const response = await fetch(`${API}/auth/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
        cache: "no-store",
      });
      const result = await response.json() as { success?: boolean; resetToken?: string; message?: string };
      if (!response.ok || !result.success || !result.resetToken) {
        throw new Error(result.message || "That code is invalid or expired. Request a new one and try again.");
      }
      setResetToken(result.resetToken);
      setStage("password");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify the code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!resetToken) {
      setError("Verify your email code before choosing a new password.");
      setStage("otp");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      if (!API) throw new Error("Password reset is unavailable. Contact your workspace administrator.");
      const response = await fetch(`${API}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, password }),
        cache: "no-store",
      });
      const result = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to reset password. Verify your code again.");
      }
      window.sessionStorage.removeItem(RESET_EMAIL_KEY);
      setResetToken("");
      setStage("done");
      setMessage(result.message || "Password updated. You can sign in now.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell-single">
        <section className="auth-panel" aria-labelledby="reset-heading">
          <div className="auth-card">
            <div className="recovery-brand-mark" aria-hidden="true">{stage === "done" ? <Check size={19} /> : <ShieldCheck size={19} />}</div>
            <p className="auth-form-kicker">ACCOUNT RECOVERY</p>
            <h2 id="reset-heading">{stage === "otp" ? "Verify your email" : stage === "password" ? "Choose a new password" : "Password updated"}</h2>
            <p className="auth-subtitle">
              {stage === "otp"
                ? email ? `Enter the six-digit code sent to ${email}.` : "Start with your email address to request a verification code."
                : stage === "password"
                  ? "Use 12 or more characters with uppercase and lowercase letters, a number, and a symbol."
                  : "Your password has been changed. You can sign in with the new password."}
            </p>

            {stage !== "done" && <ol className="recovery-steps" aria-label="Password recovery steps">
              <li className={!email ? "current" : "complete"}><span>{email ? <Check size={12} /> : "1"}</span><b>Request code</b></li>
              <li className={email ? stage === "otp" ? "current" : "complete" : ""}><span>{email && stage === "password" ? <Check size={12} /> : "2"}</span><b>Verify email</b></li>
              <li className={stage === "password" ? "current" : ""}><span>3</span><b>Set password</b></li>
            </ol>}

            {message && <div className="auth-success" role="status" aria-live="polite">{message}</div>}
            {error && <div className="auth-error" role="alert" aria-live="polite">{error}</div>}

            {stage === "otp" && email && (
              <form onSubmit={verifyCode} className="auth-form">
                <Input
                  label="Six-digit verification code"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  aria-describedby="otp-help"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={otp}
                  onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <p id="otp-help" className="recovery-security-note"><ShieldCheck size={14} /> The code expires in 10 minutes. Five incorrect attempts will invalidate it.</p>
                <Button type="submit" loading={submitting} className="auth-submit">
                  {!submitting && <KeyRound size={16} />}
                  {submitting ? "Verifying code…" : "Verify code"}
                </Button>
              </form>
            )}

            {stage === "password" && (
              <form onSubmit={updatePassword} className="auth-form">
                <div className="auth-password-field">
                  <Input
                    label="New password"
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
                  <button
                    className="auth-password-toggle"
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(value => !value)}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                <Input
                  label="Confirm new password"
                  name="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{12,128}"
                  title="Use 12–128 characters with uppercase and lowercase letters, a number, and a symbol."
                  required
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                />
                <Button type="submit" loading={submitting} className="auth-submit">
                  {!submitting && <LockKeyhole size={16} />}
                  {submitting ? "Updating password…" : "Update password"}
                </Button>
              </form>
            )}

            {stage === "done" ? (
              <Link className="auth-back-link" href="/login">Continue to sign in <ArrowLeft size={15} /></Link>
            ) : !email ? (
              <Link className="auth-back-link" href="/forgot-password"><ArrowLeft size={15} /> Request a verification code</Link>
            ) : (
              <Link className="auth-back-link" href="/forgot-password"><ArrowLeft size={15} /> Request a new code</Link>
            )}
            {stage !== "done" && <Link className="auth-back-link" href="/login"><ArrowLeft size={15} /> Back to sign in</Link>}
          </div>
        </section>
      </div>
    </main>
  );
}
