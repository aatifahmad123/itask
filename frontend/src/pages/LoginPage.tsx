import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { errorMessage } from "../api/client";
import PasswordInput from "../components/PasswordInput";
import { Logo } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { ROLE_HOME } from "../types";

export default function LoginPage() {
  const { user, login, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    clearSessionMessage();
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const u = await login(email.trim(), password);
      navigate(ROLE_HOME[u.role], { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const notice = error ?? sessionMessage;

  return (
    <div className="flex min-h-screen">
      {/* Brand panel (desktop) */}
      <div className="hidden w-1/2 flex-col justify-between bg-brand p-12 text-white lg:flex">
        <Logo light size="lg" />
        <div>
          <h2 className="text-4xl font-bold leading-tight">Plan, assign and track<br />your team's work.</h2>
          <p className="mt-4 max-w-md text-white/85">
            iTask keeps team leads and members on the same page - with clear ownership, due dates and status for every task.
          </p>
        </div>
        <p className="text-sm text-white/70">© iTask - Team Task Management, Mumbai</p>
      </div>

      {/* Form */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo size="lg" />
          </div>
          <h1 className="text-2xl font-semibold text-ink">Welcome back</h1>
          <p className="mt-1 text-sm text-ink-muted">Sign in to your iTask account</p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            {notice && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {notice}
              </div>
            )}
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" type="email" autoComplete="email" className="input py-2.5" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
            <div>
              <label htmlFor="password" className="label">Password</label>
              <PasswordInput id="password" autoComplete="current-password" className="py-2.5" placeholder="••••••••" value={password} onChange={setPassword} />
            </div>
            <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
          <p className="mt-6 text-center text-xs text-ink-muted">Accounts are created by your administrator.</p>
        </div>
      </div>
    </div>
  );
}
