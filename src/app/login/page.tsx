import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { loginAction } from "@/app/actions";
import { Alert } from "@/components/ui";

const DEMO_ACCOUNTS = [
  { role: "Administrator", email: "admin@edumanage.dev", note: "Full access to records, fees and staff" },
  { role: "Teacher", email: "priya.raman@edumanage.dev", note: "Attendance and marks for assigned subjects" },
  { role: "Student", email: "aarav.menon@edumanage.dev", note: "Own attendance, results and fee status" },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getSession();
  if (session) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500 text-sm font-bold">
            EM
          </div>
          <span className="text-lg font-semibold tracking-tight">EduManage</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            One place for the whole academic year.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Student and teacher records, daily attendance, examinations with marks entry, fee
            collection and academic records, all in a single system with separate dashboards for
            administrators, teachers and students.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            <li className="flex gap-3">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              Role-based access for administrators, teaching staff and students
            </li>
            <li className="flex gap-3">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              Attendance and marks recorded against enrolled subjects
            </li>
            <li className="flex gap-3">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              Fee records with payment status and outstanding balances
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">Academic year 2026-27</p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
                EM
              </div>
              <span className="text-lg font-semibold tracking-tight text-slate-900">EduManage</span>
            </div>
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your institutional email address.</p>

          {error ? (
            <div className="mt-5">
              <Alert tone="rose">
                {error === "missing"
                  ? "Enter both your email address and password."
                  : "Those credentials were not recognised. Check the address and password and try again."}
              </Alert>
            </div>
          ) : null}

          <form action={loginAction} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="input"
                placeholder="you@edumanage.dev"
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="input"
                placeholder="••••••••"
              />
            </div>
            <button type="submit" className="btn-primary w-full">
              Sign in
            </button>
          </form>

          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Demo accounts
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Password for every seeded account: <span className="font-medium text-slate-700">Demo@1234</span>
            </p>
            <ul className="mt-3 space-y-2">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.email} className="text-xs">
                  <span className="font-medium text-slate-700">{account.role}</span>
                  <span className="text-slate-500"> &middot; {account.email}</span>
                  <p className="text-slate-400">{account.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
