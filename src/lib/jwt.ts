import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "edumanage_session";
const ALG = "HS256";

export type UserRole = "ADMIN" | "TEACHER" | "STUDENT";

export type SessionUser = {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  studentId: string | null;
  teacherId: string | null;
};

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set");
  }
  return new TextEncoder().encode(secret);
}

export async function signToken(user: SessionUser): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey());
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: [ALG] });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "TEACHER" && payload.role !== "STUDENT")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      studentId: typeof payload.studentId === "string" ? payload.studentId : null,
      teacherId: typeof payload.teacherId === "string" ? payload.teacherId : null,
    };
  } catch {
    return null;
  }
}
