import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { createTeacherAction } from "@/app/actions";
import { Alert, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const { error, saved } = await searchParams;

  const teachers = await prisma.teacher.findMany({
    orderBy: { employeeId: "asc" },
    include: {
      user: { select: { email: true } },
      subjects: { select: { name: true, classSection: true, code: true } },
    },
  });

  return (
    <>
      <PageHeader title="Teachers" description="Teaching staff records and subject allocation." />

      {error ? (
        <Alert tone="rose">
          {error === "duplicate"
            ? "A user with that email address already exists."
            : "Please fill in all required fields."}
        </Alert>
      ) : null}
      {saved ? <Alert tone="emerald">Teacher record created.</Alert> : null}

      <details className="mb-6">
        <summary className="btn-primary list-none">Add teacher</summary>
        <Card className="mt-4">
          <form action={createTeacherAction} className="card-body grid gap-4 sm:grid-cols-2">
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
              <label className="label" htmlFor="department">Department</label>
              <input id="department" name="department" required className="input" placeholder="Computer Science" />
            </div>
            <div>
              <label className="label" htmlFor="qualification">Qualification</label>
              <input id="qualification" name="qualification" className="input" placeholder="M.Tech" />
            </div>
            <div>
              <label className="label" htmlFor="phone">Phone</label>
              <input id="phone" name="phone" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="joiningDate">Joining date</label>
              <input id="joiningDate" name="joiningDate" type="date" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="password">Initial password</label>
              <input id="password" name="password" className="input" placeholder="Defaults to Demo@1234" />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" className="btn-primary">Create teacher</button>
            </div>
          </form>
        </Card>
      </details>

      <Card>
        {teachers.length === 0 ? (
          <EmptyState title="No teachers yet" description="Add the first teaching staff record." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Employee</th>
                  <th className="th">Name</th>
                  <th className="th">Department</th>
                  <th className="th">Qualification</th>
                  <th className="th">Subjects</th>
                  <th className="th">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-slate-50">
                    <td className="td font-mono text-xs text-slate-600">{teacher.employeeId}</td>
                    <td className="td">
                      <p className="font-medium text-slate-900">
                        {teacher.firstName} {teacher.lastName}
                      </p>
                      <p className="text-xs text-slate-500">{teacher.user.email}</p>
                    </td>
                    <td className="td">{teacher.department}</td>
                    <td className="td">{teacher.qualification}</td>
                    <td className="td">
                      <div className="flex flex-wrap gap-1">
                        {teacher.subjects.length === 0 ? (
                          <span className="text-xs text-slate-400">Not assigned</span>
                        ) : (
                          teacher.subjects.map((subject) => (
                            <Badge key={subject.code} tone="indigo">
                              {subject.code}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="td">{formatDate(teacher.joiningDate)}</td>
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
