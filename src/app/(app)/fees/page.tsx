import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { createFeeAction, recordPaymentAction } from "@/app/actions";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { formatCurrency, formatDate, titleCase, todayInput } from "@/lib/utils";

const STATUS_FILTERS = ["ALL", "PENDING", "PARTIAL", "PAID", "OVERDUE"] as const;

export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string; saved?: string }>;
}) {
  const session = await requireSession();
  if (session.role === "TEACHER") {
    return (
      <Card>
        <EmptyState
          title="Fee records are managed by the administration"
          description="Teachers do not have access to fee data."
        />
      </Card>
    );
  }
  if (session.role === "STUDENT") return <StudentFees studentId={session.studentId} />;

  const { status, error, saved } = await searchParams;
  const filter = STATUS_FILTERS.includes((status ?? "ALL") as (typeof STATUS_FILTERS)[number])
    ? (status ?? "ALL")
    : "ALL";

  const [fees, totals, students] = await Promise.all([
    prisma.fee.findMany({
      where: filter === "ALL" ? {} : { status: filter as "PENDING" | "PARTIAL" | "PAID" | "OVERDUE" },
      orderBy: [{ dueDate: "asc" }],
      take: 100,
      include: { student: { select: { id: true, firstName: true, lastName: true, rollNo: true, classSection: true } } },
    }),
    prisma.fee.aggregate({ _sum: { amount: true, amountPaid: true } }),
    prisma.student.findMany({
      orderBy: [{ classSection: "asc" }, { rollNo: "asc" }],
      select: { id: true, firstName: true, lastName: true, rollNo: true, classSection: true },
    }),
  ]);

  const billed = totals._sum.amount ?? 0;
  const collected = totals._sum.amountPaid ?? 0;

  return (
    <>
      <PageHeader title="Fees" description="Fee records, payment status and outstanding balances." />

      {error ? (
        <Alert tone="rose">
          {error === "amount" ? "Enter an amount greater than zero." : "Please complete all required fields."}
        </Alert>
      ) : null}
      {saved ? <Alert tone="emerald">Fee record updated.</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total billed" value={formatCurrency(billed)} hint="All terms" />
        <StatCard label="Collected" value={formatCurrency(collected)} hint="Payments received" tone="emerald" />
        <StatCard label="Outstanding" value={formatCurrency(Math.max(0, billed - collected))} hint="Pending" tone="amber" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Fee ledger"
            description={`${fees.length} record${fees.length === 1 ? "" : "s"} shown`}
            action={
              <form method="get" action="/fees" className="flex items-center gap-2">
                <select name="status" defaultValue={filter} className="input w-36 py-1 text-xs">
                  {STATUS_FILTERS.map((option) => (
                    <option key={option} value={option}>
                      {option === "ALL" ? "All statuses" : titleCase(option)}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-secondary py-1 text-xs">Filter</button>
              </form>
            }
          />
          {fees.length === 0 ? (
            <EmptyState title="No fee records" description="Add a fee record to get started." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Student</th>
                    <th className="th">Term</th>
                    <th className="th">Amount</th>
                    <th className="th">Paid</th>
                    <th className="th">Due</th>
                    <th className="th">Status</th>
                    <th className="th">Record payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fees.map((fee) => (
                    <tr key={fee.id} className="hover:bg-slate-50">
                      <td className="td">
                        <p className="font-medium text-slate-900">
                          {fee.student.firstName} {fee.student.lastName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {fee.student.rollNo} · {fee.student.classSection}
                        </p>
                      </td>
                      <td className="td">
                        {fee.term}
                        <span className="block text-xs text-slate-500">{fee.description}</span>
                      </td>
                      <td className="td">{formatCurrency(fee.amount)}</td>
                      <td className="td">{formatCurrency(fee.amountPaid)}</td>
                      <td className="td">{formatDate(fee.dueDate)}</td>
                      <td className="td">
                        <Badge
                          tone={
                            fee.status === "PAID" ? "emerald" : fee.status === "OVERDUE" ? "rose" : "amber"
                          }
                        >
                          {titleCase(fee.status)}
                        </Badge>
                      </td>
                      <td className="td">
                        {fee.status === "PAID" ? (
                          <span className="text-xs text-slate-400">Settled</span>
                        ) : (
                          <form action={recordPaymentAction} className="flex items-center gap-1">
                            <input type="hidden" name="feeId" value={fee.id} />
                            <input
                              name="amount"
                              type="number"
                              min="1"
                              step="1"
                              placeholder="Amount"
                              aria-label={`Payment amount for ${fee.student.rollNo}`}
                              className="input w-24 py-1 text-xs"
                            />
                            <select name="method" className="input w-20 py-1 text-xs" defaultValue="UPI">
                              <option value="UPI">UPI</option>
                              <option value="Card">Card</option>
                              <option value="Cash">Cash</option>
                              <option value="Bank transfer">Bank</option>
                            </select>
                            <button type="submit" className="btn-primary px-2 py-1 text-xs">
                              Record
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Add fee record" description="Create a new term fee for a student." />
          <form action={createFeeAction} className="card-body space-y-4">
            <div>
              <label className="label" htmlFor="studentId">Student</label>
              <select id="studentId" name="studentId" required className="input" defaultValue="">
                <option value="" disabled>Select a student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.rollNo} · {student.firstName} {student.lastName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="term">Term</label>
              <input id="term" name="term" required className="input" placeholder="2026 Term 1" />
            </div>
            <div>
              <label className="label" htmlFor="description">Description</label>
              <input id="description" name="description" required className="input" placeholder="Tuition fee" />
            </div>
            <div>
              <label className="label" htmlFor="amount">Amount (INR)</label>
              <input id="amount" name="amount" type="number" min="1" step="1" required className="input" placeholder="45000" />
            </div>
            <div>
              <label className="label" htmlFor="dueDate">Due date</label>
              <input id="dueDate" name="dueDate" type="date" required className="input" defaultValue={todayInput()} />
            </div>
            <button type="submit" className="btn-primary w-full">Create fee record</button>
          </form>
        </Card>
      </div>
    </>
  );
}

async function StudentFees({ studentId }: { studentId: string | null }) {
  if (!studentId) return <EmptyState title="Student profile missing" />;

  const fees = await prisma.fee.findMany({ where: { studentId }, orderBy: { dueDate: "asc" } });
  const billed = fees.reduce((sum, fee) => sum + fee.amount, 0);
  const paid = fees.reduce((sum, fee) => sum + fee.amountPaid, 0);
  const outstanding = fees.reduce((sum, fee) => sum + Math.max(0, fee.amount - fee.amountPaid), 0);

  return (
    <>
      <PageHeader title="My fees" description="Term fees, payments and outstanding balances." />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total billed" value={formatCurrency(billed)} hint={`${fees.length} records`} />
        <StatCard label="Paid" value={formatCurrency(paid)} hint="Received" tone="emerald" />
        <StatCard
          label="Outstanding"
          value={formatCurrency(outstanding)}
          hint={outstanding === 0 ? "All settled" : "Payment pending"}
          tone={outstanding === 0 ? "emerald" : "amber"}
        />
      </div>

      <Card className="mt-6">
        <CardHeader title="Fee records" />
        {fees.length === 0 ? (
          <EmptyState title="No fee records" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Term</th>
                  <th className="th">Description</th>
                  <th className="th">Amount</th>
                  <th className="th">Paid</th>
                  <th className="th">Due date</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fees.map((fee) => (
                  <tr key={fee.id}>
                    <td className="td font-medium text-slate-900">{fee.term}</td>
                    <td className="td">{fee.description}</td>
                    <td className="td">{formatCurrency(fee.amount)}</td>
                    <td className="td">{formatCurrency(fee.amountPaid)}</td>
                    <td className="td">{formatDate(fee.dueDate)}</td>
                    <td className="td">
                      <Badge
                        tone={fee.status === "PAID" ? "emerald" : fee.status === "OVERDUE" ? "rose" : "amber"}
                      >
                        {titleCase(fee.status)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
