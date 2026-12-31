"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FileText, LogIn, LogOut, MessageSquareText } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const NAV_ITEMS = [
  { href: "/admin", label: "Admin Dashboard", icon: FileText, adminOnly: true },
  { href: "/chat", label: "Employee Chat", icon: MessageSquareText, adminOnly: false },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const visibleNavItems = user
    ? NAV_ITEMS.filter((item) => !item.adminOnly || user.role === "admin")
    : [];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0E0E0E]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-xl">
          <span
            aria-hidden="true"
            className="iris-orb iris-mark"
          />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold tracking-tight text-[#F4F4F5]">
              SOP Assistant
            </span>
            <span className="block text-[11px] font-medium text-[#B7B7C2]">
              Grounded answers
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {visibleNavItems.length > 0 && (
            <nav aria-label="Primary" className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
              {visibleNavItems.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={label}
                    className={`flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition duration-200 motion-reduce:transition-none sm:px-3 ${
                      isActive
                        ? "bg-gradient-to-r from-[#2F6BFF] to-[#5A4CF5] text-white shadow-[0_6px_16px_rgba(47,107,255,0.28)]"
                        : "text-[#C8C8D2] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden text-right sm:block">
                <div className="text-xs font-semibold text-[#F4F4F5]">{user.name}</div>
                <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#A9B8FF]">
                  {user.role}
                </div>
              </div>
              <button
                type="button"
                aria-label="Logout"
                onClick={() => void handleLogout()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] transition hover:bg-white/[0.08]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2F6BFF] to-[#5A4CF5] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
