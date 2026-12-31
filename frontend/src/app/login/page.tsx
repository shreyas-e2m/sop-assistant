"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, ShieldCheck, UserCheck } from "lucide-react";
import { GlassOrb } from "@/components/GlassOrb";
import { fieldClass, panelClass, primaryBtn, quietBtn } from "@/components/styles";
import { useAuth } from "@/context/AuthContext";

const DEMO_ADMIN = {
  email: "admin@sop-assistant.local",
  password: "AdminDemo123!",
};

const DEMO_EMPLOYEE = {
  email: "employee@sop-assistant.local",
  password: "EmployeeDemo123!",
};

export default function LoginPage() {
  const router = useRouter();
  const { user, loadingAuth, login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemoOptions, setShowDemoOptions] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loadingAuth && user) {
      router.replace(user.role === "admin" ? "/admin" : "/chat");
    }
  }, [user, loadingAuth, router]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      router.push(loggedIn.role === "admin" ? "/admin" : "/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role: "admin" | "employee") => {
    const creds = role === "admin" ? DEMO_ADMIN : DEMO_EMPLOYEE;
    setEmail(creds.email);
    setPassword(creds.password);
    setError(null);
  };

  return (
    <div className="relative mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute left-6 top-10 hidden opacity-80 lg:block" aria-hidden="true">
        <GlassOrb />
      </div>
      <div className={`${panelClass} relative ml-auto w-full max-w-md p-6 sm:p-8`}>
        <div className="mb-6 flex items-center gap-3 lg:hidden">
          <span className="iris-orb !h-11 !w-11" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F7F7F8]">Sign in</h1>
        <p className="mt-1 text-sm text-[#C6C6D0]">
          Use your admin or employee account to continue.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4" noValidate={false}>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-[#D4D4DC]">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-[#D4D4DC]">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className={fieldClass}
            />
          </div>

          {error && (
            <div
              id="login-error"
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="rounded-xl border border-[#FB7185]/40 bg-[#2A1519] px-3 py-2 text-sm text-[#FECDD3]"
            >
              {error}
            </div>
          )}

          <button type="submit" disabled={submitting} className={`${primaryBtn} w-full`}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 border-t border-white/10 pt-5">
          <button
            type="button"
            aria-expanded={showDemoOptions}
            aria-controls="demo-credentials"
            onClick={() => setShowDemoOptions((value) => !value)}
            className={`${quietBtn} w-full`}
          >
            <KeyRound className="h-3.5 w-3.5 text-[#C9D4FF]" aria-hidden="true" />
            Demo credentials
          </button>

          {showDemoOptions && (
            <div id="demo-credentials" className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => fillDemo("admin")} className={quietBtn}>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Admin
              </button>
              <button type="button" onClick={() => fillDemo("employee")} className={quietBtn}>
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Employee
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
