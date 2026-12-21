import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { saveMarksAction, setExamPublishedAction } from "@/app/actions";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { formatDate, gradeFor, percent, titleCase } from "@/lib/utils";

export default async function ExamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const { saved, error } = await searchParams;

  const exam = await prisma.exam.findUnique({
    where: { id },
    include: {
      subject: { select: { id: true, name: true, code: true, classSection: true, teacherId: true } },
      marks: { include: { student: { select: { id: true, firstName: true, lastName: true, rollNo: true } } } },
    },
  });
  if (!exam) notFound();

  if (session.role === "STUDENT") {
    const own = exam.marks.find((mark) => mark.studentId === session.studentId);
    return (
      <>
        <PageHeader
          title={exam.title}
          description={`${exam.subject.name} · ${formatDate(exam.examDate)} · ${exam.totalMarks} marks`}
        >
          <Link href="/exams" className="btn-secondary">
            Back to exams
          </Link>
        </PageHeader>

        {!exam.published ? (
          <Card>
            <EmptyState
              title="Results not published yet"
              description="Your subject teacher has not released the marks for this exam."
            />
          </Card>
        ) : (
          <Card>
            <CardHeader title="Your result" />
            <div className="card-body">
              {own ? (
                <div className="flex flex-wrap items-end gap-8">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Marks obtained</p>
                    <p className="mt-1 text-3xl font-semibold text-slate-900">
                      {own.isAbsent ? "Absent" : `${own.marksObtained ?? 0} / ${exam.totalMarks}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Percentage</p>
                    <p className="mt-1 text-3xl font-semibold text-slate-900">
                      {own.isAbsent ? "—" : `${percent(own.marksObtained ?? 0, exam.totalMarks)}%`}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Grade</p>
                    <p className="mt-1 text-3xl font-semibold text-slate-900">
                      {own.isAbsent ? "—" : gradeFor(percent(own.marksObtained ?? 0, exam.totalMarks))}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-500">Outcome</p>
                    <p className="mt-1">
                      <Badge
                        tone={
                          !own.isAbsent && (own.marksObtained ?? 0) >= exam.passMarks ? "emerald" : "rose"
                        }
                      >
                        {own.isAbsent
                          ? "Absent"
                          : (own.marksObtained ?? 0) >= exam.passMarks
                            ? "Passed"
                            : "Below pass mark"}
                      </Badge>
                    </p>
                  </div>
                </div>
              ) : (
                <EmptyState title="No marks recorded" description="Your teacher has not recorded a score for you." />
              )}
              {own?.remarks ? (
                <p className="mt-6 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <span className="font-medium text-slate-700">Teacher remark:</span> {own.remarks}
                </p>
              ) : null}
            </div>
          </Card>
        )}
      </>
    );
  }

  if (session.role === "TEACHER" && exam.subject.teacherId !== session.teacherId) redirect("/exams");

  const enrollments = await prisma.enrollment.findMany({
    where: { subjectId: exam.subjectId, status: "ACTIVE" },
    orderBy: { student: { rollNo: "asc" } },
    include: { student: { select: { id: true, firstName: true, lastName: true, rollNo: true } } },
  });

  const markByStudent = new Map(exam.marks.map((mark) => [mark.studentId, mark]));
  const recorded = exam.marks.filter((mark) => mark.marksObtained !== null || mark.isAbsent);
  const passed = recorded.filter((mark) => !mark.isAbsent && (mark.marksObtained ?? 0) >= exam.passMarks);
  const average = recorded.length
    ? Math.round(
        (recorded.reduce((sum, mark) => sum + (mark.isAbsent ? 0 : mark.marksObtained ?? 0), 0) /
          recorded.length /
          exam.totalMarks) *
          1000,
      ) / 10
    : 0;

  return (
    <>
      <PageHeader
        title={exam.title}
        description={`${exam.subject.classSection} · ${exam.subject.name} (${exam.subject.code}) · ${formatDate(exam.examDate)}`}
      >
        <Link href="/exams" className="btn-secondary">
          Back to exams
        </Link>
        <form action={setExamPublishedAction}>
          <input type="hidden" name="examId" value={exam.id} />
          <input type="hidden" name="published" value={exam.published ? "false" : "true"} />
          <button type="submit" className={exam.published ? "btn-secondary" : "btn-primary"}>
            {exam.published ? "Unpublish results" : "Publish results"}
          </button>
        </form>
      </PageHeader>

      {saved ? <Alert tone="emerald">Changes saved.</Alert> : null}
      {error ? <Alert tone="rose">That change could not be applied.</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={enrollments.length} hint="Enrolled in subject" />
        <StatCard label="Marks recorded" value={recorded.length} hint={`of ${enrollments.length}`} tone="slate" />
        <StatCard
          label="Class average"
          value={`${average}%`}
          hint={`Pass mark ${exam.passMarks}/${exam.totalMarks}`}
          tone={average >= 50 ? "emerald" : "amber"}
        />
        <StatCard
          label="Passed"
          value={passed.length}
          hint={`${recorded.length ? percent(passed.length, recorded.length) : 0}% of recorded`}
          tone="slate"
        />
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Marks entry"
          description="Leave a field blank to skip a student. Absent students are excluded from the average."
          action={
            <Badge tone={exam.published ? "emerald" : "amber"}>
              {exam.published ? "Published" : "Draft"}
            </Badge>
          }
        />
        {enrollments.length === 0 ? (
          <EmptyState title="No students enrolled" />
        ) : (
          <form action={saveMarksAction}>
            <input type="hidden" name="examId" value={exam.id} />
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Roll no</th>
                    <th className="th">Student</th>
                    <th className="th">Marks (out of {exam.totalMarks})</th>
                    <th className="th text-center">Absent</th>
                    <th className="th">Grade</th>
                    <th className="th">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((enrollment) => {
                    const existing = markByStudent.get(enrollment.studentId);
                    const pct = existing?.marksObtained
                      ? percent(existing.marksObtained, exam.totalMarks)
                      : null;
                    return (
                      <tr key={enrollment.studentId}>
                        <td className="td font-mono text-xs text-slate-600">{enrollment.student.rollNo}</td>
                        <td className="td font-medium text-slate-900">
                          {enrollment.student.firstName} {enrollment.student.lastName}
                        </td>
                        <td className="td">
                          <input
                            name={`marks-${enrollment.studentId}`}
                            type="number"
                            min="0"
                            max={exam.totalMarks}
                            step="0.5"
                            defaultValue={existing?.marksObtained ?? ""}
                            className="input w-24 py-1"
                          />
                        </td>
                        <td className="td text-center">
                          <input
                            type="checkbox"
                            name={`absent-${enrollment.studentId}`}
                            defaultChecked={existing?.isAbsent ?? false}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="td">{pct === null ? "—" : gradeFor(pct)}</td>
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
              <button type="submit" className="btn-primary">Save marks</button>
            </div>
          </form>
        )}
      </Card>
    </>
  );
}
