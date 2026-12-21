import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { createExamAction } from "@/app/actions";
import { Alert, Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { formatDate, startOfTodayUtc, titleCase, todayInput } from "@/lib/utils";

export default async function ExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const session = await requireSession();
  const { error, saved } = await searchParams;

  if (session.role === "STUDENT") return <StudentExams studentId={session.studentId} />;

  const subjects = await prisma.subject.findMany({
    where: session.role === "TEACHER" ? { teacherId: session.teacherId ?? "" } : {},
    orderBy: [{ classSection: "asc" }, { code: "asc" }],
    select: { id: true, name: true, code: true, classSection: true },
  });

  const exams = await prisma.exam.findMany({
    where: session.role === "TEACHER" ? { subject: { teacherId: session.teacherId ?? "" } } : {},
    orderBy: { examDate: "desc" },
    include: {
      subject: { select: { name: true, code: true, classSection: true } },
      _count: { select: { marks: true } },
    },
  });

  const today = startOfTodayUtc();
  const upcoming = exams.filter((exam) => exam.examDate >= today);
  const drafts = exams.filter((exam) => !exam.published);

  return (
    <>
      <PageHeader title="Examinations" description="Schedule exams, record marks and publish results." />

      {error ? (
        <Alert tone="rose">
          {error === "forbidden"
            ? "You can only create exams for subjects assigned to you."
            : "Please provide a title, subject and exam date."}
        </Alert>
      ) : null}
      {saved ? <Alert tone="emerald">Exam updated.</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total exams" value={exams.length} hint="All time" />
        <StatCard label="Upcoming" value={upcoming.length} hint="Scheduled ahead" tone="slate" />
        <StatCard
          label="Draft results"
          value={drafts.length}
          hint="Not yet published"
          tone={drafts.length ? "amber" : "emerald"}
        />
      </div>

      <details className="mt-6">
        <summary className="btn-primary list-none">Create exam</summary>
        <Card className="mt-4">
          <form action={createExamAction} className="card-body grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="title">Exam title</label>
              <input id="title" name="title" required className="input" placeholder="Midterm Examination" />
            </div>
            <div>
              <label className="label" htmlFor="subjectId">Subject</label>
              <select id="subjectId" name="subjectId" required className="input" defaultValue="">
                <option value="" disabled>Select a subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.classSection} · {subject.name} ({subject.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="type">Type</label>
              <select id="type" name="type" className="input" defaultValue="MIDTERM">
                <option value="UNIT_TEST">Unit test</option>
                <option value="MIDTERM">Midterm</option>
                <option value="FINAL">Final</option>
                <option value="PRACTICAL">Practical</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="examDate">Exam date</label>
              <input id="examDate" name="examDate" type="date" required className="input" defaultValue={todayInput()} />
            </div>
            <div>
              <label className="label" htmlFor="totalMarks">Total marks</label>
              <input id="totalMarks" name="totalMarks" type="number" min="1" defaultValue={100} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="passMarks">Pass marks</label>
              <input id="passMarks" name="passMarks" type="number" min="1" defaultValue={40} className="input" />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" className="btn-primary">Create exam</button>
            </div>
          </form>
        </Card>
      </details>

      <Card className="mt-6">
        {exams.length === 0 ? (
          <EmptyState title="No exams yet" description="Create an exam to start recording marks." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Subject</th>
                  <th className="th">Type</th>
                  <th className="th">Date</th>
                  <th className="th">Marks</th>
                  <th className="th">Entries</th>
                  <th className="th">Status</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50">
                    <td className="td font-medium text-slate-900">{exam.title}</td>
                    <td className="td">
                      {exam.subject.name}
                      <span className="block text-xs text-slate-500">{exam.subject.classSection}</span>
                    </td>
                    <td className="td">{titleCase(exam.type)}</td>
                    <td className="td">{formatDate(exam.examDate)}</td>
                    <td className="td">{exam.totalMarks}</td>
                    <td className="td">{exam._count.marks}</td>
                    <td className="td">
                      <Badge tone={exam.published ? "emerald" : "amber"}>
                        {exam.published ? "Published" : "Draft"}
                      </Badge>
                    </td>
                    <td className="td text-right">
                      <Link
                        href={`/exams/${exam.id}`}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Open
                      </Link>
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

async function StudentExams({ studentId }: { studentId: string | null }) {
  if (!studentId) return <EmptyState title="Student profile missing" />;

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { enrollments: { where: { status: "ACTIVE" }, select: { subjectId: true } } },
  });
  const subjectIds = student?.enrollments.map((row) => row.subjectId) ?? [];

  const exams = await prisma.exam.findMany({
    where: { subjectId: { in: subjectIds } },
    orderBy: { examDate: "desc" },
    include: {
      subject: { select: { name: true, code: true } },
      marks: { where: { studentId }, select: { marksObtained: true, isAbsent: true } },
    },
  });

  const today = startOfTodayUtc();
  const upcoming = exams.filter((exam) => exam.examDate >= today && !exam.published);
  const published = exams.filter((exam) => exam.published);

  return (
    <>
      <PageHeader title="My examinations" description="Scheduled exams and published results." />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Upcoming exams" value={upcoming.length} hint="Scheduled ahead" />
        <StatCard label="Published results" value={published.length} hint="Available to view" tone="emerald" />
        <StatCard label="Subjects" value={subjectIds.length} hint="Enrolled this year" tone="slate" />
      </div>

      <Card className="mt-6">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">All examinations</h2>
          <p className="mt-0.5 text-xs text-slate-500">Marks appear once the subject teacher publishes results.</p>
        </div>
        {exams.length === 0 ? (
          <EmptyState title="No examinations scheduled" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Exam</th>
                  <th className="th">Subject</th>
                  <th className="th">Date</th>
                  <th className="th">Marks</th>
                  <th className="th">Result</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((exam) => {
                  const mark = exam.marks[0];
                  return (
                    <tr key={exam.id} className="hover:bg-slate-50">
                      <td className="td font-medium text-slate-900">{exam.title}</td>
                      <td className="td">{exam.subject.name}</td>
                      <td className="td">{formatDate(exam.examDate)}</td>
                      <td className="td">{exam.totalMarks}</td>
                      <td className="td">
                        {!exam.published ? (
                          <Badge tone="amber">Awaiting publication</Badge>
                        ) : mark ? (
                          mark.isAbsent ? (
                            <Badge tone="rose">Absent</Badge>
                          ) : (
                            <span className="font-medium text-slate-800">
                              {mark.marksObtained ?? 0} / {exam.totalMarks}
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">Not recorded</span>
                        )}
                      </td>
                      <td className="td text-right">
                        <Link
                          href={`/exams/${exam.id}`}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          View
                        </Link>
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
