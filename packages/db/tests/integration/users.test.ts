import { describe, expect, it } from "vitest";
import {
  EmailTakenError,
  authenticate,
  changePassword,
  createSession,
  createUser,
  deleteSession,
  findUserByEmail,
  getSessionUser,
  purgeExpiredSessions,
  updateUserName,
} from "../../src/repositories/users.js";
import { sessions } from "../../src/schema.js";
import { useTestDb } from "./helpers.js";

const db = useTestDb();

describe("users and sessions", () => {
  it("registers with a normalized email and never returns the hash", async () => {
    const user = await createUser(db, {
      email: " Ada@Example.com ",
      password: "analytical-engine",
      name: " Ada ",
    });
    expect(user).toMatchObject({ email: "ada@example.com", name: "Ada", role: "customer" });
    expect(user).not.toHaveProperty("passwordHash");
    expect(await findUserByEmail(db, "ADA@example.com")).toMatchObject({ id: user.id });
  });

  it("rejects duplicate emails regardless of case", async () => {
    await createUser(db, { email: "a@example.com", password: "password-1", name: "A" });
    await expect(
      createUser(db, { email: "A@EXAMPLE.COM", password: "password-2", name: "B" }),
    ).rejects.toBeInstanceOf(EmailTakenError);
  });

  it("authenticates only with the right password", async () => {
    await createUser(db, { email: "b@example.com", password: "right-password", name: "B" });
    expect(await authenticate(db, "B@example.com", "right-password")).toMatchObject({
      email: "b@example.com",
    });
    expect(await authenticate(db, "b@example.com", "wrong-password")).toBeNull();
    expect(await authenticate(db, "nobody@example.com", "right-password")).toBeNull();
  });

  it("stores only hashed session tokens and resolves them to users", async () => {
    const user = await createUser(db, {
      email: "c@example.com",
      password: "password-c",
      name: "C",
    });
    const { token } = await createSession(db, user.id);
    const [stored] = await db.select().from(sessions);
    expect(stored?.id).not.toBe(token);
    expect(await getSessionUser(db, token)).toMatchObject({ id: user.id });
    expect(await getSessionUser(db, "forged-token")).toBeNull();
    await deleteSession(db, token);
    expect(await getSessionUser(db, token)).toBeNull();
  });

  it("expires sessions", async () => {
    const user = await createUser(db, {
      email: "d@example.com",
      password: "password-d",
      name: "D",
    });
    const past = new Date("2020-01-01T00:00:00Z");
    const { token, expiresAt } = await createSession(db, user.id, past);
    expect(await getSessionUser(db, token, past)).not.toBeNull();
    expect(await getSessionUser(db, token, expiresAt)).toBeNull();
    expect(await purgeExpiredSessions(db)).toBe(1);
  });

  it("changes password and signs out other sessions", async () => {
    const user = await createUser(db, {
      email: "e@example.com",
      password: "old-password",
      name: "E",
    });
    const { token } = await createSession(db, user.id);
    expect(await changePassword(db, user.id, "not-it", "new-password")).toBe(false);
    expect(await changePassword(db, user.id, "old-password", "new-password")).toBe(true);
    expect(await getSessionUser(db, token)).toBeNull();
    expect(await authenticate(db, "e@example.com", "new-password")).not.toBeNull();
    await updateUserName(db, user.id, "  Eve ");
    expect((await findUserByEmail(db, "e@example.com"))?.name).toBe("Eve");
  });
});
