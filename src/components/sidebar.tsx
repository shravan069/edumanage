"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/jwt";

type NavItem = { href: string; label: string; roles: UserRole[]; icon: string };

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["ADMIN", "TEACHER", "STUDENT"], icon: "grid" },
  { href: "/students", label: "Students", roles: ["ADMIN", "TEACHER"], icon: "users" },
  { href: "/teachers", label: "Teachers", roles: ["ADMIN"], icon: "cap" },
  { href: "/attendance", label: "Attendance", roles: ["ADMIN", "TEACHER", "STUDENT"], icon: "check" },
  { href: "/exams", label: "Examinations", roles: ["ADMIN", "TEACHER", "STUDENT"], icon: "file" },
  { href: "/fees", label: "Fees", roles: ["ADMIN", "STUDENT"], icon: "rupee" },
  { href: "/academics", label: "Academic Records", roles: ["ADMIN", "TEACHER", "STUDENT"], icon: "chart" },
];

const ICONS: Record<string, string> = {
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  users: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M16.5 3.1a4 4 0 0 1 0 7.8",
  cap: "M22 9 12 4 2 9l10 5 10-5zM6 11.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5",
  check: "M20 6 9 17l-5-5",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
  rupee: "M6 3h12M6 8h12M15 3c0 4-3 5-7 5h-2l7 8",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};

export function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const items = NAV.filter((item) => item.roles.includes(role));

  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
          EM
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-slate-900">EduManage</p>
          <p className="text-[11px] leading-tight text-slate-500">Student Management</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden>
                <path
                  d={ICONS[item.icon]}
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 px-5 py-4">
        <p className="text-[11px] text-slate-400">Academic year 2026-27</p>
      </div>
    </aside>
  );
}
