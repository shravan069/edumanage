import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const ACADEMIC_YEAR = "2026-27";
const PASSWORD = "Demo@1234";

function utc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20261221);

function pick<T>(items: T[]): T {
  return items[Math.floor(random() * items.length)];
}

function gaussian(mean: number, sd: number): number {
  const u = Math.max(random(), 1e-9);
  const v = Math.max(random(), 1e-9);
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const TEACHERS = [
  { first: "Priya", last: "Raman", dept: "Computer Science", qual: "M.Tech (CSE)", joined: utc(2019, 6, 17) },
  { first: "Arjun", last: "Nair", dept: "Computer Science", qual: "Ph.D (Computer Science)", joined: utc(2017, 7, 3) },
  { first: "Kavita", last: "Iyer", dept: "Mathematics", qual: "M.Sc (Mathematics)", joined: utc(2020, 1, 6) },
  { first: "Rakesh", last: "Menon", dept: "Electronics", qual: "M.Tech (VLSI)", joined: utc(2018, 8, 20) },
  { first: "Sneha", last: "Kulkarni", dept: "Computer Science", qual: "M.Tech (Information Security)", joined: utc(2021, 6, 14) },
  { first: "Vikram", last: "Desai", dept: "Management Studies", qual: "MBA", joined: utc(2016, 4, 11) },
];

const SUBJECT_TEMPLATE = [
  { name: "Database Management Systems", teacher: "Priya Raman", credits: 4 },
  { name: "Operating Systems", teacher: "Arjun Nair", credits: 4 },
  { name: "Computer Networks", teacher: "Sneha Kulkarni", credits: 3 },
  { name: "Discrete Mathematics", teacher: "Kavita Iyer", credits: 3 },
  { name: "Digital Signal Processing", teacher: "Rakesh Menon", credits: 3 },
];

const SECTION_A = [
  ["Aarav", "Menon"], ["Diya", "Sharma"], ["Rohan", "Gupta"], ["Ananya", "Iyer"],
  ["Karthik", "Subramanian"], ["Meera", "Pillai"], ["Aditya", "Verma"], ["Ishita", "Bose"],
  ["Naveen", "Kumar"], ["Pooja", "Reddy"], ["Sanjay", "Krishnan"], ["Tanvi", "Joshi"],
  ["Harish", "Raghavan"], ["Sneha", "Patil"], ["Vivek", "Anand"], ["Lakshmi", "Narayanan"],
  ["Rahul", "Bhat"], ["Divya", "Chandran"],
];

const SECTION_B = [
  ["Nikhil", "Rao"], ["Shreya", "Deshmukh"], ["Manoj", "Pandey"], ["Aishwarya", "Suresh"],
  ["Pranav", "Kulkarni"], ["Reshma", "Nair"], ["Siddharth", "Jain"], ["Kavya", "Balan"],
  ["Arun", "Prakash"], ["Neha", "Agarwal"], ["Vishnu", "Prasad"], ["Anjali", "Menon"],
  ["Deepak", "Shetty"], ["Ritu", "Saxena"], ["Ganesh", "Iyer"], ["Swati", "Mishra"],
  ["Farhan", "Ahmed"], ["Kiran", "Thomas"],
];

const GUARDIAN_FIRST = ["Suresh", "Latha", "Ramesh", "Geetha", "Anil", "Sunita", "Prakash", "Vidya", "Mahesh", "Rekha"];
const ADDRESSES = [
  "12/4 Anna Nagar, Chennai 600040",
  "45 T. Nagar Main Road, Chennai 600017",
  "8 Velachery Link Road, Chennai 600042",
  "221 Adyar, Chennai 600020",
  "37 Porur Gardens, Chennai 600116",
  "5 Chromepet, Chennai 600044",
];

async function main() {
  console.log("Clearing existing data...");
  await prisma.examMark.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.fee.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.student.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  console.log("Creating administrator...");
  await prisma.user.create({
    data: {
      email: "admin@edumanage.dev",
      name: "Registrar Office",
      passwordHash,
      role: "ADMIN",
    },
  });

  console.log("Creating teachers...");
  const teacherByFullName = new Map<string, { id: string; userId: string }>();
  for (let index = 0; index < TEACHERS.length; index += 1) {
    const teacher = TEACHERS[index];
    const email = `${teacher.first.toLowerCase()}.${teacher.last.toLowerCase()}@edumanage.dev`;
    const created = await prisma.teacher.create({
      data: {
        employeeId: `EMP-${String(index + 1).padStart(3, "0")}`,
        firstName: teacher.first,
        lastName: teacher.last,
        department: teacher.dept,
        qualification: teacher.qual,
        phone: `+91 90${String(10000000 + index * 137).slice(0, 8)}`,
        joiningDate: teacher.joined,
        user: {
          create: {
            email,
            name: `${teacher.first} ${teacher.last}`,
            passwordHash,
            role: "TEACHER",
          },
        },
      },
    });
    teacherByFullName.set(`${teacher.first} ${teacher.last}`, { id: created.id, userId: created.userId });
  }

  const now = new Date();

  console.log("Creating subjects...");
  const sections = [
    { section: "CSE-A", prefix: "CS3", base: 0 },
    { section: "CSE-B", prefix: "CS3", base: 50 },
  ];
  const subjectBySection = new Map<string, { id: string; teacherId: string; name: string; code: string }[]>();

  for (const { section, prefix, base } of sections) {
    const created: { id: string; teacherId: string; name: string; code: string }[] = [];
    for (let index = 0; index < SUBJECT_TEMPLATE.length; index += 1) {
      const template = SUBJECT_TEMPLATE[index];
      const teacher = teacherByFullName.get(template.teacher)!;
      const code = `${prefix}${String(base + index + 1).padStart(2, "0")}`;
      const subject = await prisma.subject.create({
        data: {
          code,
          name: template.name,
          classSection: section,
          credits: template.credits,
          teacherId: teacher.id,
        },
      });
      created.push({ id: subject.id, teacherId: teacher.id, name: subject.name, code: subject.code });
    }
    subjectBySection.set(section, created);
  }

  const FEMALE = new Set(["Diya","Ananya","Meera","Ishita","Pooja","Tanvi","Sneha","Lakshmi","Divya","Shreya","Aishwarya","Reshma","Kavya","Neha","Anjali","Ritu","Swati"]);

  console.log("Creating students...");
  const studentsBySection = new Map<string, { id: string; userId: string; rollNo: string }[]>();
  const sectionList = [
    { section: "CSE-A", names: SECTION_A, rollPrefix: "CSEA", admissionBase: 0 },
    { section: "CSE-B", names: SECTION_B, rollPrefix: "CSEB", admissionBase: 18 },
  ];

  for (const { section, names, rollPrefix, admissionBase } of sectionList) {
    const created: { id: string; userId: string; rollNo: string }[] = [];
    for (let index = 0; index < names.length; index += 1) {
      const [first, last] = names[index];
      const email = `${first.toLowerCase()}.${last.toLowerCase()}@edumanage.dev`;
      const guardianFirst = GUARDIAN_FIRST[index % GUARDIAN_FIRST.length];
      const student = await prisma.student.create({
        data: {
          rollNo: `${rollPrefix}-${String(index + 1).padStart(3, "0")}`,
          admissionNo: `ADM2023${String(admissionBase + index + 1).padStart(3, "0")}`,
          firstName: first,
          lastName: last,
          dateOfBirth: utc(2005, (index % 12) + 1, ((index * 3) % 27) + 1),
          gender: FEMALE.has(first) ? "Female" : "Male",
          phone: `+91 98${String(10000000 + index * 97 + admissionBase * 5000).slice(0, 8)}`,
          address: ADDRESSES[index % ADDRESSES.length],
          guardianName: `${guardianFirst} ${last}`,
          guardianPhone: `+91 94${String(20000000 + index * 131 + admissionBase * 7000).slice(0, 8)}`,
          classSection: section,
          batch: "2023-2027",
          admissionDate: utc(2023, 8, 1),
          user: { create: { email, name: `${first} ${last}`, passwordHash, role: "STUDENT" } },
        },
      });
      created.push({ id: student.id, userId: student.userId, rollNo: student.rollNo });
    }
    studentsBySection.set(section, created);
  }

  console.log("Creating enrolments...");
  const enrollmentRows: { studentId: string; subjectId: string; academicYear: string }[] = [];
  for (const [section, students] of studentsBySection) {
    const subjects = subjectBySection.get(section)!;
    for (const student of students) {
      for (const subject of subjects) {
        enrollmentRows.push({ studentId: student.id, subjectId: subject.id, academicYear: ACADEMIC_YEAR });
      }
    }
  }
  await prisma.enrollment.createMany({ data: enrollmentRows });

  console.log("Creating attendance history...");
  const schoolDays: Date[] = [];
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  while (schoolDays.length < 20) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) schoolDays.push(new Date(cursor.getTime()));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  schoolDays.reverse();

  const attendanceRows: {
    studentId: string;
    subjectId: string;
    date: Date;
    status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
    markedById: string;
  }[] = [];

  for (const [section, students] of studentsBySection) {
    const subjects = subjectBySection.get(section)!;
    for (const student of students) {
      const punctuality = 0.74 + random() * 0.22;
      for (const subject of subjects) {
        const teacher = teacherByFullName.get(SUBJECT_TEMPLATE.find((t) => t.name === subject.name)!.teacher)!;
        for (const day of schoolDays) {
          const roll = random();
          const status =
            roll < punctuality ? "PRESENT" : roll < punctuality + 0.08 ? "LATE" : roll < punctuality + 0.14 ? "ABSENT" : "EXCUSED";
          attendanceRows.push({
            studentId: student.id,
            subjectId: subject.id,
            date: day,
            status,
            markedById: teacher.userId,
          });
        }
      }
    }
  }
  for (let i = 0; i < attendanceRows.length; i += 1000) {
    await prisma.attendanceRecord.createMany({ data: attendanceRows.slice(i, i + 1000) });
  }

  console.log("Creating examinations and marks...");
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (const [section, students] of studentsBySection) {
    const subjects = subjectBySection.get(section)!;
    for (let s = 0; s < subjects.length; s += 1) {
      const subject = subjects[s];
      const teacherUserId = teacherByFullName.get(
        SUBJECT_TEMPLATE.find((t) => t.name === subject.name)!.teacher,
      )!.userId;

      const unitTest = await prisma.exam.create({
        data: {
          title: "Unit Test 1",
          subjectId: subject.id,
          type: "UNIT_TEST",
          examDate: utc(now.getUTCFullYear(), now.getUTCMonth(), Math.max(1, now.getUTCDate() - 40)),
          totalMarks: 50,
          passMarks: 20,
          published: true,
          createdById: teacherUserId,
        },
      });

      const midterm = await prisma.exam.create({
        data: {
          title: "Midterm Examination",
          subjectId: subject.id,
          type: "MIDTERM",
          examDate: utc(now.getUTCFullYear(), now.getUTCMonth(), Math.max(1, now.getUTCDate() - 12)),
          totalMarks: 100,
          passMarks: 40,
          published: true,
          createdById: teacherUserId,
        },
      });

      for (const student of students) {
        const ability = 0.5 + random() * 0.42;
        for (const exam of [unitTest, midterm]) {
          const absent = random() < 0.04;
          const score = absent
            ? null
            : Math.round(Math.min(1, Math.max(0.12, gaussian(ability, 0.12))) * exam.totalMarks * 2) / 2;
          await prisma.examMark.create({
            data: {
              examId: exam.id,
              studentId: student.id,
              marksObtained: score,
              isAbsent: absent,
              remarks: absent ? "Medical leave" : null,
            },
          });
        }
      }

      if (s === 2) {
        await prisma.exam.create({
          data: {
            title: "Final Examination",
            subjectId: subject.id,
            type: "FINAL",
            examDate: new Date(today.getTime() + 18 * 24 * 60 * 60 * 1000),
            totalMarks: 100,
            passMarks: 40,
            published: false,
            createdById: teacherUserId,
          },
        });
      }
    }
  }

  console.log("Creating fee records...");
  const feeRows: {
    studentId: string;
    term: string;
    description: string;
    amount: number;
    amountPaid: number;
    dueDate: Date;
    status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";
    paidAt: Date | null;
    method: string | null;
  }[] = [];

  function feeStatus(amount: number, paid: number, dueDate: Date): "PENDING" | "PARTIAL" | "PAID" | "OVERDUE" {
    if (paid >= amount) return "PAID";
    if (paid > 0) return "PARTIAL";
    return dueDate < today ? "OVERDUE" : "PENDING";
  }

  for (const students of studentsBySection.values()) {
    for (const student of students) {
      const termOneDue = utc(2026, 7, 15);
      const termTwoDue = utc(2026, 11, 30);
      const termThreeDue = utc(2027, 2, 15);

      const t1 = random() < 0.88 ? 45000 : random() < 0.5 ? 22500 : 0;
      feeRows.push({
        studentId: student.id,
        term: "2026 Term 1",
        description: "Tuition fee",
        amount: 45000,
        amountPaid: t1,
        dueDate: termOneDue,
        status: feeStatus(45000, t1, termOneDue),
        paidAt: t1 >= 45000 ? utc(2026, 7, 10) : null,
        method: t1 > 0 ? pick(["UPI", "Bank transfer", "Card"]) : null,
      });

      const t2Roll = random();
      const t2 = t2Roll < 0.55 ? 45000 : t2Roll < 0.75 ? 20000 : 0;
      feeRows.push({
        studentId: student.id,
        term: "2026 Term 2",
        description: "Tuition fee",
        amount: 45000,
        amountPaid: t2,
        dueDate: termTwoDue,
        status: feeStatus(45000, t2, termTwoDue),
        paidAt: t2 >= 45000 ? utc(2026, 11, 24) : null,
        method: t2 > 0 ? pick(["UPI", "Card", "Cash"]) : null,
      });

      const lab = random() < 0.7 ? 8000 : 0;
      feeRows.push({
        studentId: student.id,
        term: "2026 Term 2",
        description: "Laboratory fee",
        amount: 8000,
        amountPaid: lab,
        dueDate: termTwoDue,
        status: feeStatus(8000, lab, termTwoDue),
        paidAt: lab >= 8000 ? utc(2026, 11, 26) : null,
        method: lab > 0 ? pick(["UPI", "Cash"]) : null,
      });

      const t3 = random() < 0.25 ? 15000 : 0;
      feeRows.push({
        studentId: student.id,
        term: "2027 Term 3",
        description: "Tuition fee",
        amount: 45000,
        amountPaid: t3,
        dueDate: termThreeDue,
        status: feeStatus(45000, t3, termThreeDue),
        paidAt: null,
        method: t3 > 0 ? "UPI" : null,
      });
    }
  }
  await prisma.fee.createMany({ data: feeRows });

  console.log(
    `Seed complete: 1 admin, ${TEACHERS.length} teachers, ${enrollmentRows.length / 5} students, ${attendanceRows.length} attendance records, ${feeRows.length} fee records`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
