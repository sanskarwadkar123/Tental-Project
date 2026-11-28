"use client";

import { FormEvent, useEffect, useState } from "react";
import { Building2, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { useAuth } from "@/components/auth/auth-provider";

export default function LoginPage() {
  const router = useRouter();
  const { user, ready, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      await signIn(email.trim(), password);
      router.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <section className="auth-intro" aria-label="About the workspace">
          <a className="auth-brand" href="/login" aria-label="Tenant Workspace home">
            <span className="auth-brand-mark"><Building2 size={21} strokeWidth={1.8} /></span>
            <span>Tenant<span className="auth-brand-light">Workspace</span></span>
          </a>

          <div className="auth-intro-copy">
            <p className="auth-eyebrow">COMMERCIAL TENANT REPRESENTATION</p>
            <h1>A clearer path to your next space.</h1>
            <p className="auth-intro-text">
              Keep tenant relationships, property options, and deal progress together in one workspace.
            </p>

            <div className="auth-feature-list">
              <div className="auth-feature">
                <span className="auth-feature-icon"><Building2 size={17} /></span>
                <span><strong>Explore properties</strong><small>Compare spaces against tenant requirements.</small></span>
              </div>
              <div className="auth-feature">
                <span className="auth-feature-icon"><ShieldCheck size={17} /></span>
                <span><strong>Keep every deal connected</strong><small>Follow the process from brief to lease.</small></span>
              </div>
            </div>
          </div>

          <p className="auth-intro-foot">A focused workspace for commercial real estate teams.</p>
        </section>

        <section className="auth-panel" aria-labelledby="login-heading">
          <div className="auth-card">
            <p className="auth-mobile-eyebrow">TENANT WORKSPACE</p>
            <p className="auth-form-kicker">YOUR WORKSPACE</p>
            <h2 id="login-heading">Welcome back</h2>
            <p className="auth-subtitle">Sign in with your work account to continue.</p>

            {error && <div className="auth-error" role="alert" aria-live="polite">{error}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              <Input
                label="Work email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="name@company.com"
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
              <div className="auth-password-field">
                <Input
                  label="Password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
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
              <div className="auth-form-links">
                <Link href="/forgot-password">Forgot password?</Link>
              </div>
              <Button type="submit" loading={submitting} className="auth-submit">
                {!submitting && <LockKeyhole size={16} />}
                {submitting ? "Signing in…" : "Sign in to workspace"}
              </Button>
            </form>

            <div className="auth-secure-note">
              <ShieldCheck size={15} />
              <span>Your account is protected by your workspace access.</span>
            </div>
            <p className="auth-help">Need access? Contact your workspace administrator.</p>
            <p className="auth-help">New company? <Link href="/create-workspace">Create a workspace</Link></p>
          </div>
        </section>
      </div>
    </main>
  );
}
