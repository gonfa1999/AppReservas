"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addAttempt, endSession, getUser, requireAdmin, requireUser, safeNext, startSession, tooMany } from "@/lib/auth";
import { BookingError, cancelBooking, createBooking } from "@/lib/bookings";
import { isDemo, query, tx } from "@/lib/db";
import { mailBooked, mailCancelled, mailReset, mailWelcome, sendReminders, smtpReady } from "@/lib/mail";
import { checkPassword, hashPassword, hashToken, newToken } from "@/lib/password";
import { DEMO_ADMIN, DEMO_PLAYER, resetDemo } from "@/lib/seed";
import { getSettings } from "@/lib/settings";
import { parseHHMM } from "@/lib/time";

export type State = { error?: string; ok?: string; values?: Record<string, string> } | null;

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string) => (/^\d{1,9}$/.test(str(f, k)) ? Number(str(f, k)) : NaN);
const validEmail = (e: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(e);
const PW_MIN = 10;
let dummy: Promise<string> | undefined;

/* ---------- Cuenta ---------- */

export async function login(_: State, f: FormData): Promise<State> {
  const email = str(f, "email").toLowerCase(), pw = String(f.get("password") ?? "").slice(0, 200);
  const values = { email };
  const key = `login:${email}`;
  if (await tooMany(key, 8, 15)) return { error: "Demasiados intentos. Espera 15 minutos o cambia la contraseña.", values };
  const [u] = await query<{ id: number; password_hash: string; role: string }>(
    "select id,password_hash,role from users where email=$1", [email]);
  // Se comprueba siempre una contraseña para no revelar por el tiempo si el correo existe.
  const good = await checkPassword(pw, u?.password_hash ?? (await (dummy ??= hashPassword("x"))));
  if (!u || !good) {
    await addAttempt(key);
    return { error: "El correo o la contraseña no coinciden.", values };
  }
  await query("delete from attempts where key=$1", [key]);
  await startSession(u.id);
  redirect(safeNext(f.get("next"), u.role === "admin" ? "/admin" : "/"));
}

export async function demoLogin(f: FormData) {
  if (!isDemo()) redirect("/entrar");
  const admin = f.get("as") === "admin";
  const [u] = await query<{ id: number }>("select id from users where email=$1", [admin ? DEMO_ADMIN : DEMO_PLAYER]);
  if (!u) redirect("/entrar");
  await startSession(u.id);
  redirect(admin ? "/admin" : safeNext(f.get("next")));
}

export async function register(_: State, f: FormData): Promise<State> {
  const v = { name: str(f, "name", 80), email: str(f, "email").toLowerCase(), phone: str(f, "phone", 30) };
  const pw = String(f.get("password") ?? "");
  if (!v.name) return { error: "Escribe tu nombre.", values: v };
  if (!validEmail(v.email)) return { error: "Revisa el correo: no parece una dirección válida.", values: v };
  if (pw.length < PW_MIN || pw.length > 200) return { error: `La contraseña necesita al menos ${PW_MIN} caracteres.`, values: v };
  const [u] = await query<{ id: number }>(
    "insert into users (email,name,phone,password_hash) values ($1,$2,$3,$4) on conflict (email) do nothing returning id",
    [v.email, v.name, v.phone, await hashPassword(pw)]);
  if (!u) return { error: "Ya hay una cuenta con ese correo. Entra o cambia la contraseña.", values: v };
  await startSession(u.id);
  const s = await getSettings();
  after(() => mailWelcome(v, s));
  redirect(safeNext(f.get("next")));
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function forgot(_: State, f: FormData): Promise<State> {
  const email = str(f, "email").toLowerCase();
  if (!validEmail(email)) return { error: "Escribe el correo de tu cuenta.", values: { email } };
  const key = `reset:${email}`;
  if (!(await tooMany(key, 3, 60))) {
    await addAttempt(key);
    const [u] = await query<{ id: number; name: string; email: string }>("select id,name,email from users where email=$1", [email]);
    if (u) {
      const token = newToken(), s = await getSettings();
      await query("insert into password_resets values ($1,$2, now() + interval '1 hour')", [hashToken(token), u.id]);
      after(() => mailReset(u, token, s));
    }
  }
  return { ok: "Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Mira también en la carpeta de spam." };
}

export async function resetPassword(_: State, f: FormData): Promise<State> {
  const pw = String(f.get("password") ?? "");
  if (pw.length < PW_MIN || pw.length > 200) return { error: `La contraseña necesita al menos ${PW_MIN} caracteres.` };
  const hash = await hashPassword(pw);
  const id = await tx(async (db) => {
    const [r] = await db.query<{ user_id: number }>(
      "delete from password_resets where token_hash=$1 and expires_at > now() returning user_id", [hashToken(str(f, "token"))]);
    if (!r) return null;
    await db.query("update users set password_hash=$1 where id=$2", [hash, r.user_id]);
    // Cierra las sesiones abiertas y anula otros enlaces pendientes.
    await db.query("delete from sessions where user_id=$1", [r.user_id]);
    await db.query("delete from password_resets where user_id=$1", [r.user_id]);
    return r.user_id;
  });
  if (!id) return { error: "Este enlace ha caducado o ya se usó. Pide uno nuevo." };
  await startSession(id);
  redirect("/");
}

/* ---------- Reservas ---------- */

const explain = (e: unknown): State => {
  if (e instanceof BookingError) return { error: e.message };
  throw e;
};

export async function book(_: State, f: FormData): Promise<State> {
  const day = str(f, "day"), courtId = int(f, "court"), start = int(f, "start");
  const u = await getUser();
  if (!u) redirect(`/entrar?next=${encodeURIComponent(`/?dia=${day}&pista=${courtId}&hora=${start}`)}`);
  let id: number;
  try {
    const b = await createBooking({ by: "player", userId: u.id, courtId, day, start });
    const s = await getSettings();
    after(() => mailBooked(b, s, "player"));
    id = b.id;
  } catch (e) {
    revalidatePath("/");
    return explain(e);
  }
  redirect(`/mis-reservas?nueva=${id}`);
}

export async function cancelMine(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  try {
    const b = await cancelBooking(int(f, "id"), { id: u.id, role: "player" });
    const s = await getSettings();
    after(() => mailCancelled(b, s, "player"));
  } catch (e) {
    return explain(e);
  }
  revalidatePath("/mis-reservas");
  return { ok: "Reserva cancelada." };
}

/* ---------- Administración ---------- */

export async function adminBook(_: State, f: FormData): Promise<State> {
  await requireAdmin();
  const email = str(f, "email").toLowerCase();
  if (email && !validEmail(email)) return { error: "Revisa el correo: no parece una dirección válida." };
  try {
    const b = await createBooking({
      by: "admin", kind: f.get("kind") === "block" ? "block" : "booking", courtId: int(f, "court"),
      day: str(f, "day"), start: int(f, "start"), end: int(f, "end") || undefined,
      name: str(f, "name", 80), phone: str(f, "phone", 30), email,
    });
    const s = await getSettings();
    if (b.kind === "booking") after(() => mailBooked(b, s, "admin"));
  } catch (e) {
    return explain(e);
  }
  revalidatePath("/admin");
  return { ok: "Guardado." };
}

export async function adminCancel(_: State, f: FormData): Promise<State> {
  const u = await requireAdmin();
  try {
    const b = await cancelBooking(int(f, "id"), u);
    const s = await getSettings();
    if (b.kind === "booking") after(() => mailCancelled(b, s, "admin"));
  } catch (e) {
    return explain(e);
  }
  revalidatePath("/admin");
  return { ok: "Cancelada." };
}

export async function setPaid(_: State, f: FormData): Promise<State> {
  await requireAdmin();
  await query("update bookings set paid=$2 where id=$1 and status='active' and kind='booking'", [int(f, "id"), f.get("paid") === "1"]);
  revalidatePath("/admin");
  return { ok: "Guardado." };
}

export async function saveSettings(_: State, f: FormData): Promise<State> {
  await requireAdmin();
  const open = parseHHMM(f.get("open")), close = parseHHMM(f.get("close")) || 1440; // 00:00 es medianoche
  const duration = int(f, "duration"), step = int(f, "step");
  const price = Math.round(Number(str(f, "price").replace(",", ".")) * 100);
  const ahead = int(f, "ahead"), max = int(f, "max"), cancel = int(f, "cancel");
  const club = str(f, "club_name", 60), email = str(f, "club_email").toLowerCase();
  if (!club) return { error: "Escribe el nombre del club." };
  if (email && !validEmail(email)) return { error: "Revisa el correo del club." };
  if (open === null || !parseHHMM(f.get("close"))?.toString() || open % 30 || close % 30) return { error: "El horario va en horas o medias horas, por ejemplo 9:00 o 9:30." };
  if (![60, 90, 120].includes(duration) || ![30, 60, 90].includes(step)) return { error: "Elige una duración y un intervalo de la lista." };
  if (close - open < duration) return { error: "El cierre tiene que dejar sitio al menos para una reserva." };
  if (!(price >= 0 && price <= 100000)) return { error: "El precio tiene que estar entre 0 y 1000 €." };
  if (!(ahead >= 1 && ahead <= 60)) return { error: "La antelación va de 1 a 60 días." };
  if (!(max >= 1 && max <= 50)) return { error: "El máximo de reservas va de 1 a 50." };
  if (!(cancel >= 0 && cancel <= 168)) return { error: "El plazo para cancelar va de 0 a 168 horas." };
  await query(
    `update settings set club_name=$1,club_address=$2,club_phone=$3,club_email=$4,open_min=$5,close_min=$6,
       duration=$7,step=$8,price_cents=$9,days_ahead=$10,max_active=$11,cancel_hours=$12`,
    [club, str(f, "club_address", 120), str(f, "club_phone", 30), email, open, close, duration, step, price, ahead, max, cancel]);
  revalidatePath("/", "layout");
  return { ok: "Ajustes guardados. Las reservas ya hechas no cambian." };
}

export async function saveCourts(_: State, f: FormData): Promise<State> {
  await requireAdmin();
  const rows = (await query<{ id: number }>("select id from courts")).map(({ id }) => ({
    id, name: str(f, `name-${id}`, 30), active: f.get(`active-${id}`) === "on",
  }));
  if (rows.some((r) => !r.name)) return { error: "Todas las pistas necesitan un nombre." };
  if (!rows.some((r) => r.active)) return { error: "Deja al menos una pista abierta." };
  await query(`update courts c set name=x.name, active=x.active
    from jsonb_to_recordset($1::jsonb) as x(id int,name text,active boolean) where x.id=c.id`, [JSON.stringify(rows)]);
  const extra = str(f, "new", 30);
  if (extra) await query("insert into courts (name) values ($1)", [extra]);
  revalidatePath("/", "layout");
  return { ok: "Pistas guardadas." };
}

export async function runReminders(): Promise<State> {
  await requireAdmin();
  const { sent, failed } = await sendReminders();
  revalidatePath("/admin/correos");
  if (failed) return { error: `${failed} recordatorios han fallado. Revisa la lista.` };
  return { ok: sent ? `Recordatorios ${smtpReady() ? "enviados" : "generados"}: ${sent}.` : "No queda ningún recordatorio pendiente para mañana." };
}

export async function restartDemo() {
  await requireAdmin();
  if (!isDemo()) redirect("/admin/ajustes");
  await tx(resetDemo);
  const [u] = await query<{ id: number }>("select id from users where email=$1", [DEMO_ADMIN]);
  await startSession(u.id);
  redirect("/admin");
}
