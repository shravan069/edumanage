import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { saveAttendanceAction } from "@/app/actions";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { formatDate, percent, startOfTodayUtc, titleCase, todayInput } from "@/lib/utils";

const STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ subjectId?: string; date?: string; saved?: string; error?: string }>;
}) {
  const session = await requireSession();
  if (session.role === "STUDENT") return <StudentAttendance studentId={session.studentId} />;

  const { subjectId, date, saved, error } = await searchParams;
  const selectedDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayInput();
  const dateValue = new Date(`${selectedDate}T00:00:00.000Z`);

  const subjects = await prisma.subject.findMany({
    where: session.role === "TEACHER" ? { teacherId: session.teacherId ?? "" } : {},
    orderBy: [{ classSection: "asc" }, { code: "asc" }],
    select: { id: true, name: true, code: true, classSection: true },
  });

  const activeSubject = subjects.find((subject) => subject.id === subjectId) ?? null;

  const enrollments = activeSubject
    ? await prisma.enrollment.findMany({
        where: { subjectId: activeSubject.id, status: "ACTIVE" },
        orderBy: { student: { rollNo: "asc" } },
        include: { student: { select: { id: true, firstName: true, lastName: true, rollNo: true } } },
      })
    : [];

  const records = activeSubject
    ? await prisma.attendanceRecord.findMany({
        where: { subjectId: activeSubject.id, date: dateValue },
      })
    : [];

  const recordByStudent = new Map(records.map((record) => [record.studentId, record]));
  const marked = records.length;

  const today = startOfTodayUtc();
  const todaysRecords = await prisma.attendanceRecord.findMany({
    where: {
      date: today,
      subject: session.role === "TEACHER" ? { teacherId: session.teacherId ?? "" } : {},
    },
    include: {
      subject: { select: { code: true, name: true, classSection: true } },
      student: { select: { firstName: true, lastName: true, rollNo: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const todayPresent = todaysRecords.filter(
    (record) => record.status === "PRESENT" || record.status === "LATE",
  ).length;

  return (
    <>
      <PageHeader title="Attendance" description="Record daily attendance against enrolled subjects." />

      {saved ? <Alert tone="emerald">Attendance saved for {formatDate(dateValue)}.</Alert> : null}
      {error ? (
        <Alert tone="rose">
          {error === "forbidden"
            ? "You can only record attendance for subjects assigned to you."
            : "Select a subject and a date before saving."}
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Records today" value={todaysRecords.length} hint="Across your subjects" />
        <StatCard
          label="Present today"
          value={`${percent(todayPresent, todaysRecords.length)}%`}
          hint={`${todayPresent} of ${todaysRecords.length} marked`}
          tone={percent(todayPresent, todaysRecords.length) >= 75 ? "emerald" : "amber"}
        />
        <StatCard label="Subjects" value={subjects.length} hint="Available to you" tone="slate" />
      </div>

      <Card className="mt-6">
        <CardHeader title="Attendance register" description="Choose a subject and date, then mark each student." />
        <form
          method="get"
          action="/attendance"
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-5 py-4"
        >
          <div className="min-w-64">
            <label className="label" htmlFor="subjectId">Subject</label>
            <select id="subjectId" name="subjectId" defaultValue={subjectId ?? ""} className="input">
              <option value="">Select a subject</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.classSection} · {subject.name} ({subject.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="date">Date</label>
            <input id="date" name="date" type="date" defaultValue={selectedDate} className="input" />
          </div>
          <button type="submit" className="btn-secondary">Load register</button>
        </form>

        {!activeSubject ? (
          <EmptyState
            title="No subject selected"
            description="Pick a subject above to load the attendance register."
          />
        ) : enrollments.length === 0 ? (
          <EmptyState title="No students enrolled" description="Enrol students in this subject to mark attendance." />
        ) : (
          <form action={saveAttendanceAction}>
            <input type="hidden" name="subjectId" value={activeSubject.id} />
            <input type="hidden" name="date" value={selectedDate} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3">
              <p className="text-xs text-slate-600">
                {activeSubject.classSection} · {activeSubject.name} · {formatDate(dateValue)}
              </p>
              <p className="text-xs text-slate-500">
                {marked} of {enrollments.length} already marked
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Roll no</th>
                    <th className="th">Student</th>
                    {STATUSES.map((status) => (
                      <th key={status} className="th text-center">{titleCase(status)}</th>
                    ))}
                    <th className="th">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((enrollment) => {
                    const existing = recordByStudent.get(enrollment.studentId);
                    const current = existing?.status ?? "PRESENT";
                    return (
                      <tr key={enrollment.studentId}>
                        <td className="td font-mono text-xs text-slate-600">{enrollment.student.rollNo}</td>
                        <td className="td font-medium text-slate-900">
                          {enrollment.student.firstName} {enrollment.student.lastName}
                        </td>
                        {STATUSES.map((status) => (
                          <td key={status} className="td text-center">
                            <input
                              type="radio"
                              name={`status-${enrollment.studentId}`}
                              value={status}
                              defaultChecked={current === status}
                              aria-label={`${enrollment.student.firstName} ${titleCase(status)}`}
                              className="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                          </td>
                        ))}
                        <td className="td">
                          <input
                            name={`remarks-${enrollment.studentId}`}
                            defaultValue={existing?.remarks ?? ""}
                            placeholder="Optional"
                            className="input py-1 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end px-5 py-4">
              <button type="submit" className="btn-primary">Save attendance</button>
            </div>
          </form>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Latest records today" description={`${todaysRecords.length} records across your subjects`} />
        {todaysRecords.length === 0 ? (
          <EmptyState title="Nothing recorded today" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {todaysRecords.slice(0, 8).map((record) => (
              <li key={record.id} className="flex items-center justify-between px-5 py-2 text-sm">
                <span className="text-slate-700">
                  <span className="font-mono text-xs text-slate-500">{record.student.rollNo}</span>{" "}
                  {record.student.firstName} {record.student.lastName}
                  <span className="ml-2 text-xs text-slate-400">{record.subject.code}</span>
                </span>
                <Badge
                  tone={
                    record.status === "PRESENT"
                      ? "emerald"
                      : record.status === "LATE"
                        ? "amber"
                        : record.status === "EXCUSED"
                          ? "slate"
                          : "rose"
                  }
                >
                  {titleCase(record.status)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

async function StudentAttendance({ studentId }: { studentId: string | null }) {
  if (!studentId) return <EmptyState title="Student profile missing" />;

  const [records, summary] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { studentId },
      orderBy: { date: "desc" },
      take: 40,
      include: { subject: { select: { name: true, code: true } } },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: { studentId },
      _count: { _all: true },
    }),
  ]);

  const total = summary.reduce((sum, row) => sum + row._count._all, 0);
  const attended = summary
    .filter((row) => row.status === "PRESENT" || row.status === "LATE")
    .reduce((sum, row) => sum + row._count._all, 0);
  const counts = new Map(summary.map((row) => [row.status, row._count._all]));

  return (
    <>
      <PageHeader title="My attendance" description="Attendance recorded against your enrolled subjects." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall attendance"
          value={`${percent(attended, total)}%`}
          hint={`${attended} of ${total} classes`}
          tone={percent(attended, total) >= 75 ? "emerald" : "amber"}
        />
        <StatCard label="Present" value={counts.get("PRESENT") ?? 0} tone="emerald" />
        <StatCard label="Late" value={counts.get("LATE") ?? 0} tone="amber" />
        <StatCard label="Absent" value={counts.get("ABSENT") ?? 0} tone="rose" />
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent records" description="Latest 40 entries" />
        {records.length === 0 ? (
          <EmptyState title="No attendance recorded yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Date</th>
                  <th className="th">Subject</th>
                  <th className="th">Status</th>
                  <th className="th">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((record) => (
                  <tr key={record.id}>
                    <td className="td">{formatDate(record.date)}</td>
                    <td className="td">{record.subject.name}</td>
                    <td className="td">
                      <Badge
                        tone={
                          record.status === "PRESENT"
                            ? "emerald"
                            : record.status === "LATE"
                              ? "amber"
                              : record.status === "EXCUSED"
                                ? "slate"
                                : "rose"
                        }
                      >
                        {titleCase(record.status)}
                      </Badge>
                    </td>
                    <td className="td">{record.remarks ?? "—"}</td>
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
