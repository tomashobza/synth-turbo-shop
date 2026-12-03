import { and, eq, gt, lte } from "drizzle-orm";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { generateToken, hashToken } from "../auth/tokens.js";
import type { Executor } from "../client.js";
import { type UserRole, sessions, users } from "../schema.js";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export const SESSION_TTL_DAYS = 30;

// Verifying against a real hash for unknown emails keeps response time from revealing which accounts exist.
const DUMMY_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class EmailTakenError extends Error {
  constructor() {
    super("An account with this email already exists");
    this.name = "EmailTakenError";
  }
}

const publicColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  createdAt: users.createdAt,
};

export async function createUser(
  db: Executor,
  input: { email: string; password: string; name: string; role?: UserRole },
): Promise<User> {
  const passwordHash = await hashPassword(input.password);
  try {
    const [user] = await db
      .insert(users)
      .values({
        email: normalizeEmail(input.email),
        name: input.name.trim(),
        passwordHash,
        role: input.role ?? "customer",
      })
      .returning(publicColumns);
    return user!;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause ?? error;
    if ((cause as { code?: string }).code === "23505") throw new EmailTakenError();
    throw error;
  }
}

export async function findUserByEmail(db: Executor, email: string): Promise<User | null> {
  const [user] = await db
    .select(publicColumns)
    .from(users)
    .where(eq(users.email, normalizeEmail(email)));
  return user ?? null;
}

export async function authenticate(
  db: Executor,
  email: string,
  password: string,
): Promise<User | null> {
  const [row] = await db
    .select({ ...publicColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, normalizeEmail(email)));
  const valid = await verifyPassword(password, row?.passwordHash ?? DUMMY_HASH);
  if (!row || !valid) return null;
  const { passwordHash: _, ...user } = row;
  return user;
}

export async function updateUserName(db: Executor, userId: string, name: string): Promise<void> {
  await db.update(users).set({ name: name.trim() }).where(eq(users.id, userId));
}

export async function changePassword(
  db: Executor,
  userId: string,
  current: string,
  next: string,
): Promise<boolean> {
  const [row] = await db
    .select({ hash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId));
  if (!row || !(await verifyPassword(current, row.hash))) return false;
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(next) })
    .where(eq(users.id, userId));
  // Force other devices to sign in again with the new password.
  await db.delete(sessions).where(eq(sessions.userId, userId));
  return true;
}

/** Returns the raw token for the cookie; only its hash is stored. */
export async function createSession(
  db: Executor,
  userId: string,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86_400_000);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function getSessionUser(
  db: Executor,
  token: string,
  now = new Date(),
): Promise<User | null> {
  const [row] = await db
    .select(publicColumns)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, now)));
  return row ?? null;
}

export async function deleteSession(db: Executor, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

export async function purgeExpiredSessions(db: Executor, now = new Date()): Promise<number> {
  const deleted = await db
    .delete(sessions)
    .where(lte(sessions.expiresAt, now))
    .returning({ id: sessions.id });
  return deleted.length;
}
