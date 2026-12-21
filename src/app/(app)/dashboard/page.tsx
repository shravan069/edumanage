import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { Badge, Card, CardHeader, EmptyState, PageHeader, ProgressBar, StatCard } from "@/components/ui";
import {
  formatCurrency,
  formatDate,
  gradeFor,
  percent,
  startOfTodayUtc,
  titleCase,
} from "@/lib/utils";

export default async function DashboardPage() {
  const session = await requireSession();
  const today = startOfTodayUtc();

  if (session.role === "ADMIN") return <AdminDashboard today={today} name={session.name} />;
  if (session.role === "TEACHER")
    return <TeacherDashboard today={today} name={session.name} teacherId={session.teacherId} />;
  return <StudentDashboard name={session.name} studentId={session.studentId} today={today} />;
}

async function AdminDashboard({ today, name }: { today: Date; name: string }) {
  const [students, teachers, subjects, todayAttendance, feeTotals, recentPayments, upcomingExams, dues] =
    await Promise.all([
      prisma.student.count({ where: { status: "ACTIVE" } }),
      prisma.teacher.count(),
      prisma.subject.count(),
      prisma.attendanceRecord.groupBy({ by: ["status"], where: { date: today }, _count: { _all: true } }),
      prisma.fee.aggregate({ _sum: { amount: true, amountPaid: true } }),
      prisma.fee.findMany({
        where: { paidAt: { not: null } },
        orderBy: { paidAt: "desc" },
        take: 5,
        include: { student: { select: { firstName: true, lastName: true, rollNo: true } } },
      }),
      prisma.exam.findMany({
        where: { examDate: { gte: today } },
        orderBy: { examDate: "asc" },
        take: 5,
        include: { subject: { select: { name: true, classSection: true } } },
      }),
      prisma.fee.findMany({
        where: { status: { in: ["PENDING", "PARTIAL", "OVERDUE"] } },
        orderBy: { dueDate: "asc" },
        take: 5,
        include: { student: { select: { firstName: true, lastName: true, rollNo: true } } },
      }),
    ]);

  const marked = todayAttendance.reduce((sum, row) => sum + row._count._all, 0);
  const present = todayAttendance
    .filter((row) => row.status === "PRESENT" || row.status === "LATE")
    .reduce((sum, row) => sum + row._count._all, 0);
  const attendanceRate = percent(present, marked);
  const billed = feeTotals._sum.amount ?? 0;
  const collected = feeTotals._sum.amountPaid ?? 0;

  return (
    <>
      <PageHeader
        title={`Welcome back, ${name.split(" ")[0]}`}
        description="Institution overview for the current academic year."
      >
        <Link href="/students" className="btn-secondary">
          Student records
        </Link>
        <Link href="/attendance" className="btn-primary">
          Attendance register
        </Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={students} hint="Enrolled this year" />
        <StatCard label="Teaching staff" value={teachers} hint={`${subjects} subjects`} tone="slate" />
        <StatCard
          label="Attendance today"
          value={marked ? `${attendanceRate}%` : "Not marked"}
          hint={marked ? `${present} of ${marked} records` : "No classes recorded yet"}
          tone={attendanceRate >= 75 ? "emerald" : "amber"}
        />
        <StatCard
          label="Fees collected"
          value={formatCurrency(collected)}
          hint={`${formatCurrency(Math.max(0, billed - collected))} outstanding`}
          tone="slate"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Fee collection" description={`${formatCurrency(billed)} billed across all terms`} />
          <div className="card-body">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-semibold text-slate-900">{formatCurrency(collected)}</p>
                <p className="text-xs text-slate-500">collected of {formatCurrency(billed)}</p>
              </div>
              <Badge tone="emerald">{percent(collected, billed)}%</Badge>
            </div>
            <div className="mt-4">
              <ProgressBar value={percent(collected, billed)} tone="emerald" />
            </div>

            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recent payments
            </h3>
            {recentPayments.length === 0 ? (
              <EmptyState title="No payments recorded yet" />
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {recentPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-800">
                        {payment.student.firstName} {payment.student.lastName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {payment.student.rollNo} &middot; {payment.term}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-slate-800">{formatCurrency(payment.amountPaid)}</p>
                      <p className="text-xs text-slate-500">
                        {payment.paidAt ? formatDate(payment.paidAt) : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Outstanding fees"
            description="Oldest dues first"
            action={
              <Link href="/fees" className="text-xs font-medium text-indigo-600">
                View all
              </Link>
            }
          />
          {dues.length === 0 ? (
            <EmptyState title="No outstanding dues" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {dues.map((fee) => (
                <li key={fee.id} className="px-5 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-800">
                      {fee.student.firstName} {fee.student.lastName}
                    </p>
                    <Badge tone={fee.status === "OVERDUE" ? "rose" : "amber"}>{titleCase(fee.status)}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatCurrency(fee.amount - fee.amountPaid)} due &middot; {formatDate(fee.dueDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Upcoming examinations"
          description="Scheduled across all sections"
          action={
            <Link href="/exams" className="text-xs font-medium text-indigo-600">
              View all
            </Link>
          }
        />
        {upcomingExams.length === 0 ? (
          <EmptyState title="Nothing scheduled" description="Create an exam from the Examinations page." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Subject</th>
                  <th className="th">Section</th>
                  <th className="th">Date</th>
                  <th className="th">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {upcomingExams.map((exam) => (
                  <tr key={exam.id}>
                    <td className="td font-medium text-slate-900">
                      <Link href={`/exams/${exam.id}`} className="hover:text-indigo-600">
                        {exam.title}
                      </Link>
                    </td>
                    <td className="td">{exam.subject.name}</td>
                    <td className="td">{exam.subject.classSection}</td>
                    <td className="td">{formatDate(exam.examDate)}</td>
                    <td className="td">{exam.totalMarks}</td>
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

async function TeacherDashboard({
  today,
  name,
  teacherId,
}: {
  today: Date;
  name: string;
  teacherId: string | null;
}) {
  if (!teacherId) {
    return (
      <EmptyState title="Teacher profile missing" description="This account is not linked to a teacher record." />
    );
  }

  const subjects = await prisma.subject.findMany({
    where: { teacherId },
    orderBy: { code: "asc" },
    include: { _count: { select: { enrollments: true } } },
  });
  const subjectIds = subjects.map((subject) => subject.id);

  const [todayRecords, pendingExams, upcomingExams, enrollments] = await Promise.all([
    prisma.attendanceRecord.groupBy({
      by: ["subjectId"],
      where: { subjectId: { in: subjectIds }, date: today },
      _count: { _all: true },
    }),
    prisma.exam.findMany({
      where: { subjectId: { in: subjectIds }, published: false },
      orderBy: { examDate: "asc" },
      include: {
        subject: { select: { name: true, classSection: true } },
        _count: { select: { marks: true } },
      },
    }),
    prisma.exam.findMany({
      where: { subjectId: { in: subjectIds }, examDate: { gte: today } },
      orderBy: { examDate: "asc" },
      take: 5,
      include: { subject: { select: { name: true, classSection: true } } },
    }),
    prisma.enrollment.findMany({
      where: { subjectId: { in: subjectIds }, status: "ACTIVE" },
      select: { studentId: true },
    }),
  ]);

  const markedBySubject = new Map(todayRecords.map((row) => [row.subjectId, row._count._all]));
  const studentsTaught = new Set(enrollments.map((row) => row.studentId));
  const markedSubjects = subjects.filter((subject) => (markedBySubject.get(subject.id) ?? 0) > 0).length;

  return (
    <>
      <PageHeader
        title={`Welcome back, ${name.split(" ")[0]}`}
        description="Your teaching load, attendance and grading queue."
      >
        <Link href="/attendance" className="btn-primary">
          Mark attendance
        </Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Subjects assigned" value={subjects.length} hint="Current academic year" />
        <StatCard label="Students taught" value={studentsTaught.size} hint="Across all subjects" tone="slate" />
        <StatCard
          label="Classes marked today"
          value={`${markedSubjects}/${subjects.length}`}
          hint={markedSubjects === subjects.length && subjects.length > 0 ? "All done" : "Attendance pending"}
          tone={markedSubjects === subjects.length && subjects.length > 0 ? "emerald" : "amber"}
        />
        <StatCard
          label="Awaiting marks"
          value={pendingExams.length}
          hint="Unpublished exams"
          tone={pendingExams.length ? "amber" : "emerald"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="My subjects" description="Attendance status for today" />
          {subjects.length === 0 ? (
            <EmptyState
              title="No subjects assigned"
              description="An administrator can assign subjects to your profile."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {subjects.map((subject) => {
                const marked = markedBySubject.get(subject.id) ?? 0;
                return (
                  <li key={subject.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {subject.name} <span className="text-slate-400">({subject.code})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {subject.classSection} &middot; {subject._count.enrollments} students
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={marked ? "emerald" : "amber"}>{marked ? "Marked" : "Not marked"}</Badge>
                      <Link
                        href={`/attendance?subjectId=${subject.id}`}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Open
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Grading queue" description="Exams created but not published" />
          {pendingExams.length === 0 ? (
            <EmptyState title="Nothing pending" description="Every exam you created has been published." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingExams.map((exam) => (
                <li key={exam.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{exam.title}</p>
                    <p className="text-xs text-slate-500">
                      {exam.subject.name} &middot; {formatDate(exam.examDate)} &middot; {exam._count.marks} entries
                    </p>
                  </div>
                  <Link
                    href={`/exams/${exam.id}`}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Enter marks
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Upcoming examinations" />
        {upcomingExams.length === 0 ? (
          <EmptyState title="Nothing scheduled" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Subject</th>
                  <th className="th">Section</th>
                  <th className="th">Date</th>
                  <th className="th">Total marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {upcomingExams.map((exam) => (
                  <tr key={exam.id}>
                    <td className="td font-medium text-slate-900">{exam.title}</td>
                    <td className="td">{exam.subject.name}</td>
                    <td className="td">{exam.subject.classSection}</td>
                    <td className="td">{formatDate(exam.examDate)}</td>
                    <td className="td">{exam.totalMarks}</td>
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

async function StudentDashboard({
  name,
  studentId,
  today,
}: {
  name: string;
  studentId: string | null;
  today: Date;
}) {
  if (!studentId) {
    return (
      <EmptyState title="Student profile missing" description="This account is not linked to a student record." />
    );
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      enrollments: {
        where: { status: "ACTIVE" },
        include: { subject: { select: { id: true, name: true, code: true, classSection: true } } },
      },
    },
  });
  if (!student) return <EmptyState title="Student record not found" />;

  const subjectIds = student.enrollments.map((row) => row.subject.id);

  const [attendance, marks, fees, upcoming] = await Promise.all([
    prisma.attendanceRecord.groupBy({
      by: ["subjectId", "status"],
      where: { studentId },
      _count: { _all: true },
    }),
    prisma.examMark.findMany({
      where: { studentId, exam: { published: true } },
      orderBy: { exam: { examDate: "desc" } },
      include: { exam: { include: { subject: { select: { name: true } } } } },
    }),
    prisma.fee.findMany({ where: { studentId }, orderBy: { dueDate: "asc" } }),
    prisma.exam.findMany({
      where: { subjectId: { in: subjectIds }, examDate: { gte: today } },
      orderBy: { examDate: "asc" },
      take: 5,
      include: { subject: { select: { name: true } } },
    }),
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
        title={`Hello, ${name.split(" ")[0]}`}
        description={`${student.classSection} · Roll number ${student.rollNo} · Batch ${student.batch}`}
      >
        <Link href="/academics" className="btn-secondary">
          Full report card
        </Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Attendance"
          value={`${percent(totalPresent, totalClasses)}%`}
          hint={`${totalPresent} of ${totalClasses} classes`}
          tone={percent(totalPresent, totalClasses) >= 75 ? "emerald" : "amber"}
        />
        <StatCard
          label="Average score"
          value={`${averageScore}%`}
          hint={`${marks.length} published results`}
          tone="slate"
        />
        <StatCard
          label="Fees outstanding"
          value={formatCurrency(outstanding)}
          hint={outstanding === 0 ? "All settled" : "Payment pending"}
          tone={outstanding === 0 ? "emerald" : "amber"}
        />
        <StatCard label="Upcoming exams" value={upcoming.length} hint="Next 5 scheduled" tone="slate" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Attendance by subject" description="Present and late classes counted as attended" />
          {bySubject.size === 0 ? (
            <EmptyState title="No attendance recorded yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...bySubject.entries()].map(([subjectId, stats]) => {
                const subject = subjectNames.get(subjectId);
                const rate = percent(stats.present, stats.total);
                return (
                  <li key={subjectId} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-slate-800">{subject?.name ?? "Subject"}</p>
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

        <Card>
          <CardHeader title="Recent results" description="Published examination scores" />
          {marks.length === 0 ? (
            <EmptyState title="No results published yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {marks.slice(0, 5).map((mark) => {
                const pct = mark.isAbsent ? 0 : percent(mark.marksObtained ?? 0, mark.exam.totalMarks);
                return (
                  <li key={mark.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{mark.exam.subject.name}</p>
                      <p className="text-xs text-slate-500">
                        {mark.exam.title} &middot; {formatDate(mark.exam.examDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-slate-800">
                        {mark.isAbsent ? "Absent" : `${mark.marksObtained ?? 0}/${mark.exam.totalMarks}`}
                      </p>
                      {!mark.isAbsent ? <p className="text-xs text-slate-500">Grade {gradeFor(pct)}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Fee status"
          action={
            <Link href="/fees" className="text-xs font-medium text-indigo-600">
              Details
            </Link>
          }
        />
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
