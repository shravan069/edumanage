# EduManage — Student Management System

EduManage is a full-stack student management system for a college department. Manual student records and paper-based processes make it difficult to keep information accurate, so the complete student workflow — admissions, attendance, examinations, fees and academic records — is handled in one place.

The application has three role-based workspaces: administrators manage records and finances, teachers handle attendance and marks for their own subjects, and students see their own attendance, results and fee status.

## Features

**Administration**
- Student records with roll number, admission number, guardian details and status (active, suspended, graduated)
- Teacher records with department, qualification and subject allocation
- Fee ledger with term-wise records, part payments, outstanding balances and status tracking
- Institution dashboard: headcount, attendance rate for the day, fee collection, recent payments, oldest dues and upcoming examinations

**Teaching**
- Subject list with today's attendance status and enrolled student counts
- Attendance register: pick a subject and date, mark each student present, absent, late or excused, with optional remarks
- Examinations: create exams per subject with total and pass marks, enter marks for every enrolled student, flag absentees, and publish results when ready
- Grading queue showing exams whose results are not yet published

**Students**
- Attendance percentage per subject and a full attendance history
- Published results with marks, percentage and grade
- Fee records with amounts paid, outstanding balance and due dates
- Report card consolidating subject averages, grades and attendance

**Access control**
- Session-based authentication with signed HTTP-only cookies
- Route protection in middleware plus per-page role checks; teachers can only touch subjects assigned to them, students can only read their own records

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, React Server Components, Server Actions) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| ORM | Prisma |
| Database | PostgreSQL |
| Auth | `jose` (signed JWT session cookie) with `bcryptjs` password hashing |

## Getting started

Prerequisites: Node.js 18.18 or newer and a PostgreSQL 14+ database.

```bash
git clone <repository-url>
cd edumanage

npm install

cp .env.example .env
# edit .env and set DATABASE_URL and AUTH_SECRET

npx prisma migrate deploy     # apply the schema
npm run db:seed               # load demo data
npm run dev
```

The app runs at http://localhost:3000.

To create a new migration during development, use `npm run db:migrate`. To wipe and reseed, run `npm run db:reset`.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma |
| `AUTH_SECRET` | Secret used to sign session cookies; use a long random value |

### Demo accounts

All seeded accounts use the password `Demo@1234`.

| Role | Email |
| --- | --- |
| Administrator | `admin@edumanage.dev` |
| Teacher | `priya.raman@edumanage.dev` |
| Student | `aarav.menon@edumanage.dev` |

The seed creates two sections (CSE-A and CSE-B) with 36 students, 6 teachers, 10 subjects, four weeks of attendance, unit test and midterm marks for every subject, and term-wise fee records with a mix of paid, partial, overdue and pending statuses.

## Project structure

```
prisma/
  schema.prisma          data model
  migrations/            SQL migrations
  seed.ts                demo data
src/
  app/
    (app)/               authenticated workspace (sidebar layout)
      dashboard/         role-specific dashboard
      students/          list, detail and creation
      teachers/          staff records
      attendance/        attendance register and student history
      exams/             exam list, marks entry and publication
      fees/              fee ledger and payments
      academics/         report card
    login/               sign-in page
    actions.ts           server actions (all writes)
  components/            layout and UI primitives
  lib/                   database client, auth, helpers
  middleware.ts          route protection
```

## Data model

`User` holds the login and role. `Student` and `Teacher` hold profile data and link back to a user. `Subject` belongs to a class section and a teacher. `Enrollment` connects students to subjects. `AttendanceRecord` is one row per student, subject and date. `Exam` belongs to a subject, and `ExamMark` stores each student's score. `Fee` stores a term charge with the amount paid and its status.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Generate the Prisma client and build for production |
| `npm start` | Run the production build |
| `npm run db:migrate` | Create and apply a migration |
| `npm run db:deploy` | Apply existing migrations |
| `npm run db:seed` | Load demo data |
| `npm run db:reset` | Reset the database and reseed |
| `npm run typecheck` | Run the TypeScript compiler |

## Limitations

- Fee payments are recorded by an administrator; there is no payment gateway integration.
- Attendance is recorded per subject, not per timetable period.
- Academic records are computed from published examination marks at request time; nothing is archived per term.
- Notifications, file uploads (photos, documents) and report export are not implemented.
- The seed data is for demonstration only.
