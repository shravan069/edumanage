import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { Badge, Card, CardHeader, EmptyState, PageHeader, ProgressBar, StatCard } from "@/components/ui";
import { formatDate, gradeFor, percent } from "@/lib/utils";

export default async function AcademicsPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const session = await requireSession();
  const { studentId } = await searchParams;

  const isStudent = session.role === "STUDENT";
  const targetId = isStudent ? session.studentId : studentId;

  const studentList = isStudent
    ? []
    : await prisma.student.findMany({
        where:
          session.role === "TEACHER"
            ? { enrollments: { some: { subject: { teacherId: session.teacherId ?? "" } } } }
            : {},
        orderBy: [{ classSection: "asc" }, { rollNo: "asc" }],
        select: { id: true, firstName: true, lastName: true, rollNo: true, classSection: true },
      });

  const activeId = targetId ?? studentList[0]?.id ?? null;

  if (!activeId) {
    return (
      <>
        <PageHeader title="Academic records" description="Consolidated results and attendance per student." />
        <Card>
          <EmptyState title="No students available" description="Add a student record to view academic records." />
        </Card>
      </>
    );
  }

  const student = await prisma.student.findUnique({
    where: { id: activeId },
    include: {
      enrollments: {
        where: { status: "ACTIVE" },
        include: { subject: { select: { id: true, name: true, code: true } } },
      },
      marks: {
        include: {
          exam: {
            select: {
              id: true,
              title: true,
              totalMarks: true,
              passMarks: true,
              published: true,
              examDate: true,
              subjectId: true,
            },
          },
        },
      },
      attendance: { select: { subjectId: true, status: true } },
    },
  });

  if (!student) {
    return (
      <>
        <PageHeader title="Academic records" />
        <Card>
          <EmptyState title="Student not found" />
        </Card>
      </>
    );
  }

  if (isStudent && student.id !== session.studentId) {
    return (
      <Card>
        <EmptyState title="Not available" description="You can only view your own academic record." />
      </Card>
    );
  }

  const attendanceBySubject = new Map<string, { present: number; total: number }>();
  for (const record of student.attendance) {
    const entry = attendanceBySubject.get(record.subjectId) ?? { present: 0, total: 0 };
    entry.total += 1;
    if (record.status === "PRESENT" || record.status === "LATE") entry.present += 1;
    attendanceBySubject.set(record.subjectId, entry);
  }

  const rows = student.enrollments.map((enrollment) => {
    const subjectMarks = student.marks.filter((mark) => mark.exam.subjectId === enrollment.subject.id);
    const published = subjectMarks.filter((mark) => mark.exam.published);
    const scored = published.filter((mark) => !mark.isAbsent && mark.marksObtained !== null);
    const average = scored.length
      ? Math.round(
          (scored.reduce((sum, mark) => sum + (mark.marksObtained ?? 0) / mark.exam.totalMarks, 0) /
            scored.length) *
            1000,
        ) / 10
      : null;
    const attendance = attendanceBySubject.get(enrollment.subject.id) ?? { present: 0, total: 0 };
    const attendanceRate = percent(attendance.present, attendance.total);
    return {
      subject: enrollment.subject,
      exams: subjectMarks.length,
      published: published.length,
      average,
      attendanceRate,
      attendanceTotal: attendance.total,
    };
  });

  const withAverage = rows.filter((row) => row.average !== null);
  const overallAverage = withAverage.length
    ? Math.round((withAverage.reduce((sum, row) => sum + (row.average ?? 0), 0) / withAverage.length) * 10) / 10
    : 0;
  const overallAttendance = percent(
    student.attendance.filter((record) => record.status === "PRESENT" || record.status === "LATE").length,
    student.attendance.length,
  );
  const allPublished = student.marks.filter((mark) => mark.exam.published);

  return (
    <>
      <PageHeader
        title="Academic records"
        description="Consolidated results and attendance, computed from published examination marks."
      >
        {!isStudent ? (
          <form method="get" action="/academics" className="flex items-center gap-2">
            <select name="studentId" defaultValue={activeId} className="input w-72">
              {studentList.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.rollNo} · {option.firstName} {option.lastName} ({option.classSection})
                </option>
              ))}
            </select>
            <button type="submit" className="btn-secondary">View</button>
          </form>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall average"
          value={`${overallAverage}%`}
          hint={`Grade ${gradeFor(overallAverage)}`}
          tone={overallAverage >= 60 ? "emerald" : "amber"}
        />
        <StatCard
          label="Attendance"
          value={`${overallAttendance}%`}
          hint={`${student.attendance.length} classes recorded`}
          tone={overallAttendance >= 75 ? "emerald" : "amber"}
        />
        <StatCard label="Published results" value={allPublished.length} hint="Across all subjects" tone="slate" />
        <StatCard
          label="Subjects"
          value={student.enrollments.length}
          hint={`${student.firstName} ${student.lastName}`}
          tone="slate"
        />
      </div>

      <Card className="mt-6">
        <CardHeader
          title={`${student.firstName} ${student.lastName} · ${student.rollNo}`}
          description={`${student.classSection} · Batch ${student.batch} · Admitted ${formatDate(student.admissionDate)}`}
        />
        {rows.length === 0 ? (
          <EmptyState title="No subjects enrolled" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Subject</th>
                  <th className="th">Code</th>
                  <th className="th">Exams</th>
                  <th className="th">Published</th>
                  <th className="th">Average</th>
                  <th className="th">Grade</th>
                  <th className="th">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.subject.id}>
                    <td className="td font-medium text-slate-900">{row.subject.name}</td>
                    <td className="td font-mono text-xs text-slate-600">{row.subject.code}</td>
                    <td className="td">{row.exams}</td>
                    <td className="td">{row.published}</td>
                    <td className="td">
                      {row.average === null ? (
                        <span className="text-xs text-slate-400">No published results</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="w-12 text-sm font-medium text-slate-800">{row.average}%</span>
                          <div className="w-24">
                            <ProgressBar value={row.average} tone={row.average >= 60 ? "emerald" : "amber"} />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="td">
                      {row.average === null ? (
                        "—"
                      ) : (
                        <Badge tone={row.average >= 60 ? "emerald" : "amber"}>{gradeFor(row.average)}</Badge>
                      )}
                    </td>
                    <td className="td">
                      {row.attendanceTotal === 0 ? (
                        <span className="text-xs text-slate-400">No records</span>
                      ) : (
                        <Badge
                          tone={
                            row.attendanceRate >= 75 ? "emerald" : row.attendanceRate >= 60 ? "amber" : "rose"
                          }
                        >
                          {row.attendanceRate}%
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Examination history" description="Every recorded exam for this student" />
        {student.marks.length === 0 ? (
          <EmptyState title="No marks recorded" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Date</th>
                  <th className="th">Marks</th>
                  <th className="th">Percentage</th>
                  <th className="th">Grade</th>
                  <th className="th">Outcome</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {student.marks
                  .slice()
                  .sort((a, b) => b.exam.examDate.getTime() - a.exam.examDate.getTime())
                  .map((mark) => {
                    const pct = mark.isAbsent ? 0 : percent(mark.marksObtained ?? 0, mark.exam.totalMarks);
                    const passed = !mark.isAbsent && (mark.marksObtained ?? 0) >= mark.exam.passMarks;
                    return (
                      <tr key={mark.id}>
                        <td className="td font-medium text-slate-900">{mark.exam.title}</td>
                        <td className="td">{formatDate(mark.exam.examDate)}</td>
                        <td className="td">
                          {mark.isAbsent ? "Absent" : `${mark.marksObtained ?? 0} / ${mark.exam.totalMarks}`}
                        </td>
                        <td className="td">{mark.isAbsent ? "—" : `${pct}%`}</td>
                        <td className="td">{mark.isAbsent ? "—" : gradeFor(pct)}</td>
                        <td className="td">
                          <Badge tone={passed ? "emerald" : "rose"}>{passed ? "Pass" : "Fail"}</Badge>
                        </td>
                        <td className="td">
                          <Badge tone={mark.exam.published ? "indigo" : "slate"}>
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
    </>
  );
}
