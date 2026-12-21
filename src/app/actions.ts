"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  authenticate,
  createSession,
  destroySession,
  hashPassword,
  requireRole,
} from "@/lib/auth";
import { parseDateInput } from "@/lib/utils";

const DEFAULT_PASSWORD = "Demo@1234";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function num(formData: FormData, key: string): number {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? value : 0;
}

function optional(formData: FormData, key: string): string | null {
  const value = text(formData, key);
  return value.length ? value : null;
}

async function nextRollNo(prefix: string, start: number): Promise<string> {
  let serial = start;
  for (let i = 0; i < 500; i += 1) {
    const candidate = `${prefix}-${String(serial).padStart(3, "0")}`;
    const existing = await prisma.student.findUnique({ where: { rollNo: candidate }, select: { id: true } });
    if (!existing) return candidate;
    serial += 1;
  }
  return `${prefix}-${Date.now()}`;
}

async function nextAdmissionNo(start: number): Promise<string> {
  let serial = start;
  for (let i = 0; i < 500; i += 1) {
    const candidate = `ADM${new Date().getFullYear()}${String(serial).padStart(3, "0")}`;
    const existing = await prisma.student.findUnique({
      where: { admissionNo: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    serial += 1;
  }
  return `ADM${Date.now()}`;
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=missing");

  const user = await authenticate(email, password);
  if (!user) redirect("/login?error=invalid");

  await createSession(user);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function createStudentAction(formData: FormData): Promise<void> {
  await requireRole(["ADMIN"]);

  const firstName = text(formData, "firstName");
  const lastName = text(formData, "lastName");
  const email = text(formData, "email").toLowerCase();
  const classSection = text(formData, "classSection");
  const guardianName = text(formData, "guardianName");
  const guardianPhone = text(formData, "guardianPhone");

  if (!firstName || !lastName || !email || !classSection || !guardianName || !guardianPhone) {
    redirect("/students?error=required");
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) redirect("/students?error=duplicate");

  const prefix = classSection.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const count = await prisma.student.count({ where: { classSection } });
  const rollNo = await nextRollNo(prefix, count + 1);
  const admissionNo = await nextAdmissionNo(count + 1);

  const passwordHash = await hashPassword(text(formData, "password") || DEFAULT_PASSWORD);

  const student = await prisma.student.create({
    data: {
      rollNo,
      admissionNo,
      firstName,
      lastName,
      dateOfBirth: parseDateInput(text(formData, "dateOfBirth") || "2006-01-01"),
      gender: text(formData, "gender") || "Not specified",
      phone: optional(formData, "phone"),
      address: optional(formData, "address"),
      guardianName,
      guardianPhone,
      classSection,
      batch: text(formData, "batch") || "2023-2027",
      admissionDate: parseDateInput(
        text(formData, "admissionDate") || new Date().toISOString().slice(0, 10),
      ),
      user: {
        create: {
          email,
          name: `${firstName} ${lastName}`,
          passwordHash,
          role: "STUDENT",
        },
      },
    },
  });

  const subjects = await prisma.subject.findMany({
    where: { classSection },
    select: { id: true },
  });
  if (subjects.length) {
    await prisma.enrollment.createMany({
      data: subjects.map((subject) => ({
        studentId: student.id,
        subjectId: subject.id,
        academicYear: "2026-27",
      })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/students");
  redirect(`/students/${student.id}`);
}

export async function updateStudentStatusAction(formData: FormData): Promise<void> {
  await requireRole(["ADMIN"]);
  const studentId = text(formData, "studentId");
  const status = text(formData, "status");
  if (!studentId || !["ACTIVE", "GRADUATED", "SUSPENDED"].includes(status)) {
    redirect(`/students/${studentId}?error=invalid`);
  }
  await prisma.student.update({
    where: { id: studentId },
    data: { status: status as "ACTIVE" | "GRADUATED" | "SUSPENDED" },
  });
  revalidatePath(`/students/${studentId}`);
  revalidatePath("/students");
  redirect(`/students/${studentId}?saved=status`);
}

export async function createTeacherAction(formData: FormData): Promise<void> {
  await requireRole(["ADMIN"]);

  const firstName = text(formData, "firstName");
  const lastName = text(formData, "lastName");
  const email = text(formData, "email").toLowerCase();
  const department = text(formData, "department");

  if (!firstName || !lastName || !email || !department) {
    redirect("/teachers?error=required");
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) redirect("/teachers?error=duplicate");

  const count = await prisma.teacher.count();
  let serial = count + 1;
  let employeeId = `EMP-${String(serial).padStart(3, "0")}`;
  while (await prisma.teacher.findUnique({ where: { employeeId }, select: { id: true } })) {
    serial += 1;
    employeeId = `EMP-${String(serial).padStart(3, "0")}`;
  }

  const passwordHash = await hashPassword(text(formData, "password") || DEFAULT_PASSWORD);

  await prisma.teacher.create({
    data: {
      employeeId,
      firstName,
      lastName,
      department,
      qualification: text(formData, "qualification") || "M.Tech",
      phone: optional(formData, "phone"),
      joiningDate: parseDateInput(
        text(formData, "joiningDate") || new Date().toISOString().slice(0, 10),
      ),
      user: {
        create: {
          email,
          name: `${firstName} ${lastName}`,
          passwordHash,
          role: "TEACHER",
        },
      },
    },
  });

  revalidatePath("/teachers");
  redirect("/teachers?saved=1");
}

export async function saveAttendanceAction(formData: FormData): Promise<void> {
  const session = await requireRole(["ADMIN", "TEACHER"]);
  const subjectId = text(formData, "subjectId");
  const dateValue = text(formData, "date");
  if (!subjectId || !dateValue) redirect("/attendance?error=missing");

  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, teacherId: true },
  });
  if (!subject) redirect("/attendance?error=subject");
  if (session.role === "TEACHER" && subject.teacherId !== session.teacherId) {
    redirect("/attendance?error=forbidden");
  }

  const date = parseDateInput(dateValue);
  const enrollments = await prisma.enrollment.findMany({
    where: { subjectId, status: "ACTIVE" },
    select: { studentId: true },
  });

  const valid = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
  type Status = (typeof valid)[number];

  for (const enrollment of enrollments) {
    const raw = text(formData, `status-${enrollment.studentId}`);
    if (!valid.includes(raw as Status)) continue;
    const status = raw as Status;
    const remarks = optional(formData, `remarks-${enrollment.studentId}`);
    await prisma.attendanceRecord.upsert({
      where: {
        studentId_subjectId_date: { studentId: enrollment.studentId, subjectId, date },
      },
      create: {
        studentId: enrollment.studentId,
        subjectId,
        date,
        status,
        remarks,
        markedById: session.userId,
      },
      update: { status, remarks, markedById: session.userId },
    });
  }

  revalidatePath("/attendance");
  redirect(`/attendance?subjectId=${subjectId}&date=${dateValue}&saved=1`);
}

export async function createExamAction(formData: FormData): Promise<void> {
  const session = await requireRole(["ADMIN", "TEACHER"]);
  const subjectId = text(formData, "subjectId");
  const title = text(formData, "title");
  const type = text(formData, "type");
  const examDate = text(formData, "examDate");
  if (!subjectId || !title || !examDate) redirect("/exams?error=required");

  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, teacherId: true },
  });
  if (!subject) redirect("/exams?error=subject");
  if (session.role === "TEACHER" && subject.teacherId !== session.teacherId) {
    redirect("/exams?error=forbidden");
  }

  const exam = await prisma.exam.create({
    data: {
      title,
      subjectId,
      type: (["UNIT_TEST", "MIDTERM", "FINAL", "PRACTICAL"].includes(type) ? type : "UNIT_TEST") as
        | "UNIT_TEST"
        | "MIDTERM"
        | "FINAL"
        | "PRACTICAL",
      examDate: parseDateInput(examDate),
      totalMarks: num(formData, "totalMarks") || 100,
      passMarks: num(formData, "passMarks") || 40,
      createdById: session.userId,
    },
  });

  revalidatePath("/exams");
  redirect(`/exams/${exam.id}`);
}

export async function saveMarksAction(formData: FormData): Promise<void> {
  const session = await requireRole(["ADMIN", "TEACHER"]);
  const examId = text(formData, "examId");

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, subjectId: true, totalMarks: true, subject: { select: { teacherId: true } } },
  });
  if (!exam) redirect("/exams?error=exam");
  if (session.role === "TEACHER" && exam.subject.teacherId !== session.teacherId) {
    redirect(`/exams/${examId}?error=forbidden`);
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { subjectId: exam.subjectId, status: "ACTIVE" },
    select: { studentId: true },
  });

  for (const enrollment of enrollments) {
    const rawMarks = text(formData, `marks-${enrollment.studentId}`);
    const isAbsent = formData.get(`absent-${enrollment.studentId}`) === "on";
    const remarks = optional(formData, `remarks-${enrollment.studentId}`);

    if (!rawMarks && !isAbsent && !remarks) continue;

    let marksObtained: number | null = rawMarks === "" ? null : Number(rawMarks);
    if (marksObtained !== null && (!Number.isFinite(marksObtained) || marksObtained < 0)) {
      marksObtained = null;
    }
    if (marksObtained !== null && marksObtained > exam.totalMarks) {
      marksObtained = exam.totalMarks;
    }

    await prisma.examMark.upsert({
      where: { examId_studentId: { examId, studentId: enrollment.studentId } },
      create: { examId, studentId: enrollment.studentId, marksObtained, isAbsent, remarks },
      update: { marksObtained, isAbsent, remarks },
    });
  }

  revalidatePath(`/exams/${examId}`);
  redirect(`/exams/${examId}?saved=marks`);
}

export async function setExamPublishedAction(formData: FormData): Promise<void> {
  const session = await requireRole(["ADMIN", "TEACHER"]);
  const examId = text(formData, "examId");
  const published = text(formData, "published") === "true";

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, subject: { select: { teacherId: true } } },
  });
  if (!exam) redirect("/exams");
  if (session.role === "TEACHER" && exam.subject.teacherId !== session.teacherId) {
    redirect(`/exams/${examId}?error=forbidden`);
  }

  await prisma.exam.update({ where: { id: examId }, data: { published } });
  revalidatePath(`/exams/${examId}`);
  revalidatePath("/exams");
  redirect(`/exams/${examId}?saved=published`);
}

export async function createFeeAction(formData: FormData): Promise<void> {
  await requireRole(["ADMIN"]);
  const studentId = text(formData, "studentId");
  const term = text(formData, "term");
  const description = text(formData, "description");
  const amount = num(formData, "amount");
  const dueDate = text(formData, "dueDate");

  if (!studentId || !term || !description || amount <= 0 || !dueDate) {
    redirect("/fees?error=required");
  }

  await prisma.fee.create({
    data: {
      studentId,
      term,
      description,
      amount,
      dueDate: parseDateInput(dueDate),
    },
  });

  revalidatePath("/fees");
  redirect("/fees?saved=fee");
}

export async function recordPaymentAction(formData: FormData): Promise<void> {
  await requireRole(["ADMIN"]);
  const feeId = text(formData, "feeId");
  const amount = num(formData, "amount");
  const method = text(formData, "method") || "UPI";

  const fee = await prisma.fee.findUnique({ where: { id: feeId } });
  if (!fee) redirect("/fees?error=fee");
  if (amount <= 0) redirect("/fees?error=amount");

  const amountPaid = Math.min(fee.amount, Math.round((fee.amountPaid + amount) * 100) / 100);
  const status = amountPaid >= fee.amount ? "PAID" : amountPaid > 0 ? "PARTIAL" : fee.status;

  await prisma.fee.update({
    where: { id: feeId },
    data: {
      amountPaid,
      status,
      paidAt: status === "PAID" ? new Date() : fee.paidAt,
      method,
    },
  });

  revalidatePath("/fees");
  redirect("/fees?saved=payment");
}
