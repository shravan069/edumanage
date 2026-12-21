import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduManage | Student Management System",
  description:
    "A centralised platform for student and teacher records, attendance, examinations, fees and academic records.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
