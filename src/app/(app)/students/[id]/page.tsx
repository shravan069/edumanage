import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { updateStudentStatusAction } from "@/app/actions";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, ProgressBar, StatCard } from "@/components/ui";
import { formatCurrency, formatDate, gradeFor, percent, titleCase } from "@/lib/utils";

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const { saved, error } = await searchParams;

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: { select: { email: true } },
      enrollments: {
        where: { status: "ACTIVE" },
        include: { subject: { select: { id: true, name: true, code: true, classSection: true, teacher: { select: { firstName: true, lastName: true } } } } },
      },
    },
  });
  if (!student) notFound();

  if (session.role === "STUDENT" && session.studentId !== student.id) redirect("/dashboard");
  if (session.role === "TEACHER") {
    const teaches = await prisma.enrollment.findFirst({
      where: { studentId: student.id, subject: { teacherId: session.teacherId ?? "" } },
      select: { id: true },
    });
    if (!teaches) redirect("/students");
  }

  const [attendance, marks, fees] = await Promise.all([
    prisma.attendanceRecord.groupBy({
      by: ["subjectId", "status"],
      where: { studentId: student.id },
      _count: { _all: true },
    }),
    prisma.examMark.findMany({
      where: { studentId: student.id },
      orderBy: { exam: { examDate: "desc" } },
      include: { exam: { include: { subject: { select: { name: true } } } } },
    }),
    prisma.fee.findMany({ where: { studentId: student.id }, orderBy: { dueDate: "asc" } }),
  ]);

  const subjectNames = new Map(student.enrollments.map((row) => [row.subject.id, row.subject]));
  const bySubject = new Map<string, { present: number; total: number }>();
  for (const row of attendance) {
    const entry = bySubject.get(row.subjectId) ?? { present: 0, total: 0 };
    entry.total += row._count._all;
    if (row.status === "PRESENT" || row.status === "LATE") entry.present += row._count._all;
    bySubject.set(row.subjectId, entry);
  }
  const totalPresent = [...bySubject.values()].reduce((sum, row) => sum + row.present, 0);
  const totalClasses = [...bySubject.values()].reduce((sum, row) => sum + row.total, 0);
  const scored = marks.filter((mark) => !mark.isAbsent && mark.marksObtained !== null);
  const averageScore = scored.length
    ? Math.round(
        (scored.reduce((sum, mark) => sum + (mark.marksObtained ?? 0) / mark.exam.totalMarks, 0) /
          scored.length) *
          1000,
      ) / 10
    : 0;
  const outstanding = fees.reduce((sum, fee) => sum + Math.max(0, fee.amount - fee.amountPaid), 0);

  return (
    <>
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.classSection} · ${student.rollNo} · Admitted ${formatDate(student.admissionDate)}`}
      >
        <Link href="/students" className="btn-secondary">
          Back to students
        </Link>
        {session.role === "ADMIN" ? (
          <form action={updateStudentStatusAction} className="flex items-center gap-2">
            <input type="hidden" name="studentId" value={student.id} />
            <select name="status" defaultValue={student.status} className="input w-36">
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="GRADUATED">Graduated</option>
            </select>
            <button type="submit" className="btn-primary">
              Update status
            </button>
          </form>
        ) : null}
      </PageHeader>

      {saved ? <Alert tone="emerald">Record updated.</Alert> : null}
      {error ? <Alert tone="rose">That update could not be applied.</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Attendance"
          value={`${percent(totalPresent, totalClasses)}%`}
          hint={`${totalPresent} of ${totalClasses} classes`}
          tone={percent(totalPresent, totalClasses) >= 75 ? "emerald" : "amber"}
        />
        <StatCard label="Average score" value={`${averageScore}%`} hint={`${marks.length} exam entries`} tone="slate" />
        <StatCard
          label="Fees outstanding"
          value={formatCurrency(outstanding)}
          hint={outstanding === 0 ? "All settled" : "Payment pending"}
          tone={outstanding === 0 ? "emerald" : "amber"}
        />
        <StatCard label="Subjects" value={student.enrollments.length} hint={`Batch ${student.batch}`} tone="slate" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Profile" />
          <dl className="card-body space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Badge tone={student.status === "ACTIVE" ? "emerald" : "slate"}>{titleCase(student.status)}</Badge>
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Admission no</dt>
              <dd className="font-mono text-xs text-slate-700">{student.admissionNo}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Email</dt>
              <dd className="truncate text-slate-700">{student.user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Phone</dt>
              <dd className="text-slate-700">{student.phone ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Date of birth</dt>
              <dd className="text-slate-700">{formatDate(student.dateOfBirth)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Gender</dt>
              <dd className="text-slate-700">{student.gender}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Guardian</dt>
              <dd className="text-right text-slate-700">
                {student.guardianName}
                <br />
                <span className="text-xs text-slate-500">{student.guardianPhone}</span>
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Address</dt>
              <dd className="text-right text-slate-700">{student.address ?? "—"}</dd>
            </div>
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Attendance by subject" description="Present and late classes counted as attended" />
          {bySubject.size === 0 ? (
            <EmptyState title="No attendance recorded" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...bySubject.entries()].map(([subjectId, stats]) => {
                const rate = percent(stats.present, stats.total);
                return (
                  <li key={subjectId} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-slate-800">
                        {subjectNames.get(subjectId)?.name ?? "Subject"}
                      </p>
                      <span className="text-xs font-medium text-slate-600">{rate}%</span>
                    </div>
                    <div className="mt-2">
                      <ProgressBar value={rate} tone={rate >= 75 ? "emerald" : rate >= 60 ? "amber" : "rose"} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {stats.present} of {stats.total} classes attended
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Examination results"
          description="All recorded marks, including unpublished exams"
          action={
            <Link href={`/academics?studentId=${student.id}`} className="text-xs font-medium text-indigo-600">
              Report card
            </Link>
          }
        />
        {marks.length === 0 ? (
          <EmptyState title="No marks recorded" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Subject</th>
                  <th className="th">Date</th>
                  <th className="th">Marks</th>
                  <th className="th">Grade</th>
                  <th className="th">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {marks.map((mark) => {
                  const pct = mark.isAbsent ? 0 : percent(mark.marksObtained ?? 0, mark.exam.totalMarks);
                  return (
                    <tr key={mark.id}>
                      <td className="td font-medium text-slate-900">{mark.exam.title}</td>
                      <td className="td">{mark.exam.subject.name}</td>
                      <td className="td">{formatDate(mark.exam.examDate)}</td>
                      <td className="td">
                        {mark.isAbsent ? "Absent" : `${mark.marksObtained ?? 0} / ${mark.exam.totalMarks}`}
                      </td>
                      <td className="td">{mark.isAbsent ? "—" : gradeFor(pct)}</td>
                      <td className="td">
                        <Badge tone={mark.exam.published ? "emerald" : "slate"}>
                          {mark.exam.published ? "Published" : "Draft"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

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
                      <Badge tone={fee.status === "PAID" ? "emerald" : fee.status === "OVERDUE" ? "rose" : "amber"}>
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
