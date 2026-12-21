import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { createStudentAction } from "@/app/actions";
import { Alert, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { percent, titleCase } from "@/lib/utils";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; saved?: string }>;
}) {
  const session = await requireRole(["ADMIN", "TEACHER"]);
  if (session.role === "STUDENT") redirect("/dashboard");

  const { q, error, saved } = await searchParams;
  const query = (q ?? "").trim();

  const where: Prisma.StudentWhereInput = {};
  if (query) {
    where.OR = [
      { firstName: { contains: query, mode: "insensitive" } },
      { lastName: { contains: query, mode: "insensitive" } },
      { rollNo: { contains: query, mode: "insensitive" } },
      { admissionNo: { contains: query, mode: "insensitive" } },
      { classSection: { contains: query, mode: "insensitive" } },
    ];
  }
  if (session.role === "TEACHER" && session.teacherId) {
    where.enrollments = { some: { status: "ACTIVE", subject: { teacherId: session.teacherId } } };
  }

  const [students, sections, attendance] = await Promise.all([
    prisma.student.findMany({
      where,
      orderBy: [{ classSection: "asc" }, { rollNo: "asc" }],
      take: 100,
      include: { _count: { select: { enrollments: true } } },
    }),
    prisma.subject.findMany({ distinct: ["classSection"], select: { classSection: true }, orderBy: { classSection: "asc" } }),
    prisma.attendanceRecord.groupBy({
      by: ["studentId", "status"],
      _count: { _all: true },
    }),
  ]);

  const attendanceByStudent = new Map<string, { present: number; total: number }>();
  for (const row of attendance) {
    const entry = attendanceByStudent.get(row.studentId) ?? { present: 0, total: 0 };
    entry.total += row._count._all;
    if (row.status === "PRESENT" || row.status === "LATE") entry.present += row._count._all;
    attendanceByStudent.set(row.studentId, entry);
  }

  return (
    <>
      <PageHeader
        title="Students"
        description={
          session.role === "ADMIN"
            ? "Student records, enrolment and guardian details."
            : "Students enrolled in the subjects you teach."
        }
      >
        <form action="/students" className="flex items-center gap-2">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search name, roll no, section"
            className="input w-64"
          />
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>
      </PageHeader>

      {error ? (
        <Alert tone="rose">
          {error === "duplicate"
            ? "A user with that email address already exists."
            : "Please fill in all required fields."}
        </Alert>
      ) : null}
      {saved ? <Alert tone="emerald">Student record updated.</Alert> : null}

      {session.role === "ADMIN" ? (
        <details className="mb-6">
          <summary className="btn-primary list-none">Add student</summary>
          <Card className="mt-4">
            <form action={createStudentAction} className="card-body grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="firstName">First name</label>
                <input id="firstName" name="firstName" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="lastName">Last name</label>
                <input id="lastName" name="lastName" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="email">Email address</label>
                <input id="email" name="email" type="email" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="classSection">Class section</label>
                <input
                  id="classSection"
                  name="classSection"
                  required
                  list="sections"
                  className="input"
                  placeholder="CSE-A"
                />
                <datalist id="sections">
                  {sections.map((section) => (
                    <option key={section.classSection} value={section.classSection} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="label" htmlFor="dateOfBirth">Date of birth</label>
                <input id="dateOfBirth" name="dateOfBirth" type="date" className="input" defaultValue="2006-01-01" />
              </div>
              <div>
                <label className="label" htmlFor="gender">Gender</label>
                <select id="gender" name="gender" className="input" defaultValue="Female">
                  <option>Female</option>
                  <option>Male</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="guardianName">Guardian name</label>
                <input id="guardianName" name="guardianName" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="guardianPhone">Guardian phone</label>
                <input id="guardianPhone" name="guardianPhone" required className="input" placeholder="+91 90000 00000" />
              </div>
              <div>
                <label className="label" htmlFor="phone">Student phone</label>
                <input id="phone" name="phone" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="batch">Batch</label>
                <input id="batch" name="batch" className="input" defaultValue="2023-2027" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="address">Address</label>
                <input id="address" name="address" className="input" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="password">Initial password</label>
                <input id="password" name="password" className="input" placeholder="Defaults to Demo@1234" />
                <p className="mt-1 text-xs text-slate-500">
                  The roll number and admission number are generated automatically.
                </p>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="submit" className="btn-primary">Create student</button>
              </div>
            </form>
          </Card>
        </details>
      ) : null}

      <Card>
        {students.length === 0 ? (
          <EmptyState title="No students found" description="Try a different search term." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Roll no</th>
                  <th className="th">Name</th>
                  <th className="th">Class</th>
                  <th className="th">Guardian</th>
                  <th className="th">Attendance</th>
                  <th className="th">Status</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((student) => {
                  const stats = attendanceByStudent.get(student.id) ?? { present: 0, total: 0 };
                  const rate = percent(stats.present, stats.total);
                  return (
                    <tr key={student.id} className="hover:bg-slate-50">
                      <td className="td font-mono text-xs text-slate-600">{student.rollNo}</td>
                      <td className="td">
                        <p className="font-medium text-slate-900">
                          {student.firstName} {student.lastName}
                        </p>
                        <p className="text-xs text-slate-500">{student.admissionNo}</p>
                      </td>
                      <td className="td">{student.classSection}</td>
                      <td className="td">
                        <p>{student.guardianName}</p>
                        <p className="text-xs text-slate-500">{student.guardianPhone}</p>
                      </td>
                      <td className="td">
                        {stats.total ? (
                          <Badge tone={rate >= 75 ? "emerald" : rate >= 60 ? "amber" : "rose"}>{rate}%</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">No records</span>
                        )}
                      </td>
                      <td className="td">
                        <Badge tone={student.status === "ACTIVE" ? "emerald" : "slate"}>
                          {titleCase(student.status)}
                        </Badge>
                      </td>
                      <td className="td text-right">
                        <Link
                          href={`/students/${student.id}`}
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
      <p className="mt-3 text-xs text-slate-500">
        Showing {students.length} record{students.length === 1 ? "" : "s"}
        {query ? ` matching "${query}"` : ""}.
      </p>
    </>
  );
}
