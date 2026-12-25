import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { query } from "./db";
import { hashToken, newToken } from "./password";

export type User = { id: number; email: string; name: string; phone: string; role: "player" | "admin" };
const COOKIE = "sesion";
const DAYS = 30;

export const getUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [u] = await query<User>(
    `select u.id,u.email,u.name,u.phone,u.role from sessions s join users u on u.id=s.user_id
     where s.token_hash=$1 and s.expires_at > now()`, [hashToken(t)]);
  return u ?? null;
});

export async function requireUser(next = "/mis-reservas"): Promise<User> {
  const u = await getUser();
  if (!u) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  return u;
}
export async function requireAdmin(): Promise<User> {
  const u = await requireUser("/admin");
  if (u.role !== "admin") redirect("/");
  return u;
}

export async function startSession(userId: number) {
  const t = newToken();
  await query("delete from sessions where expires_at < now()");
  await query(`insert into sessions values ($1,$2, now() + interval '${DAYS} days')`, [hashToken(t), userId]);
  (await cookies()).set(COOKIE, t, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400,
    // En producción solo viaja por HTTPS (los navegadores aceptan localhost como excepción).
    secure: process.env.NODE_ENV === "production",
  });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await query("delete from sessions where token_hash=$1", [hashToken(t)]);
  jar.delete(COOKIE);
}

/** Cuenta intentos recientes y dice si se ha pasado del límite. */
export async function tooMany(key: string, max: number, minutes: number) {
  await query("delete from attempts where at < now() - interval '1 day'");
  const [{ n }] = await query<{ n: number }>(
    "select count(*)::int as n from attempts where key=$1 and at > now() - make_interval(mins => $2)", [key, minutes]);
  return n >= max;
}
export const addAttempt = (key: string) => query("insert into attempts (key) values ($1)", [key]);

/** Solo rutas internas: evita redirigir a otra web tras iniciar sesión. */
export const safeNext = (v: unknown, fallback = "/") =>
  typeof v === "string" && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : fallback;
