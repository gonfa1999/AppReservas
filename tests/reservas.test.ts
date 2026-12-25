import assert from "node:assert/strict";
import { before, test } from "node:test";

process.env.PGLITE_DIR = "memory://";
process.env.DEMO_MODE = "0";
process.env.ADMIN_EMAIL = "admin@club.test";
process.env.ADMIN_PASSWORD = "una-clave-larga";
delete process.env.DATABASE_URL;
delete process.env.SMTP_HOST;

const { query } = await import("../lib/db");
const { createBooking, cancelBooking, BookingError } = await import("../lib/bookings");
const { sendReminders, icsFor } = await import("../lib/mail");
const { addDays, isDay, nowLocal, toUTC } = await import("../lib/time");
const { checkPassword, hashPassword } = await import("../lib/password");

const now = { day: "2027-03-10", min: 600 };
let ana = 0, luis = 0;
const book = (userId: number, courtId: number, day: string, start: number) =>
  createBooking({ by: "player", userId, courtId, day, start, now });
const refuses = (p: Promise<unknown>, re: RegExp) =>
  assert.rejects(p, (e: Error) => e instanceof BookingError && re.test(e.message));

before(async () => {
  const add = async (n: string) => (await query<{ id: number }>(
    "insert into users (email,name,password_hash) values ($1,$2,'x') returning id", [`${n}@club.test`, n]))[0].id;
  ana = await add("ana");
  luis = await add("luis");
});

test("crea 5 pistas y un administrador", async () => {
  assert.equal((await query("select 1 from courts")).length, 5);
  assert.equal((await query("select 1 from users where role='admin'")).length, 1);
});

test("impide solapes, pero permite reservas seguidas y otras pistas", async () => {
  await book(ana, 1, "2027-03-12", 1080);
  await refuses(book(luis, 1, "2027-03-12", 1110), /acaba de ocupar/);
  await refuses(book(luis, 1, "2027-03-12", 1020), /acaba de ocupar/);
  await book(luis, 1, "2027-03-12", 1170);
  await book(luis, 2, "2027-03-12", 1080);
});

test("si llegan a la vez, solo una gana", async () => {
  const r = await Promise.allSettled([book(ana, 3, "2027-03-13", 600), book(luis, 3, "2027-03-13", 600)]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
});

test("respeta horario, pasado, antelación y tramos", async () => {
  await refuses(book(ana, 4, "2027-03-12", 1260), /fuera del horario/);
  await refuses(book(ana, 4, "2027-03-12", 480), /fuera del horario/);
  await refuses(book(ana, 4, "2027-03-12", 615), /fuera del horario/);
  await refuses(book(ana, 4, "2027-03-10", 570), /ya ha pasado/);
  await refuses(book(ana, 4, "2027-03-25", 600), /14 días/);
  await refuses(book(ana, 99, "2027-03-12", 600), /no está disponible/);
  await refuses(book(ana, 4, "2027-02-30", 600), /no son válidas/);
});

test("el último turno acaba a la hora de cierre", async () => {
  const b = await createBooking({ by: "admin", kind: "booking", name: "Eva", courtId: 5, day: "2027-03-12", start: 1230, now });
  assert.equal(b.end_min, 1320);
});

test("limita las reservas pendientes, también con clics simultáneos", async () => {
  const [{ id }] = await query<{ id: number }>("insert into users (email,name,password_hash) values ('z@club.test','Z','x') returning id");
  const r = await Promise.allSettled([1, 2, 3, 4, 5].map((c) => book(id, c, "2027-03-16", 600)));
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 3);
});

test("cancelar: solo la propia, con antelación, y libera el hueco", async () => {
  const b = await book(ana, 5, "2027-03-11", 600);
  await refuses(cancelBooking(b.id, { id: luis, role: "player" }, now), /No encontramos/);
  await refuses(cancelBooking(b.id, { id: ana, role: "player" }, { day: "2027-03-10", min: 1330 }), /12 h/);
  await cancelBooking(b.id, { id: ana, role: "player" }, now);
  await refuses(cancelBooking(b.id, { id: ana, role: "player" }, now), /ya estaba cancelada/);
  await createBooking({ by: "admin", kind: "block", name: "Clase", courtId: 5, day: "2027-03-11", start: 600, end: 720, now });
});

test("cada recordatorio sale una sola vez", async () => {
  const at = { day: "2027-03-11", min: 600 };
  assert.deepEqual(await sendReminders(at), { sent: 3, failed: 0 });
  assert.deepEqual(await sendReminders(at), { sent: 0, failed: 0 });
});

test("fechas, cambio de hora y contraseñas", async () => {
  assert.equal(isDay("2027-02-29"), false);
  assert.equal(addDays("2027-12-31", 1), "2028-01-01");
  assert.equal(toUTC("2027-01-15", 600).toISOString(), "2027-01-15T09:00:00.000Z");
  assert.equal(toUTC("2027-07-15", 600).toISOString(), "2027-07-15T08:00:00.000Z");
  assert.equal(nowLocal(new Date("2027-07-15T22:30:00Z")).day, "2027-07-16");
  const h = await hashPassword("pádel");
  assert.equal(await checkPassword("pádel", h), true);
  assert.equal(await checkPassword("padel", h), false);
  const [s] = await query<any>("select * from settings");
  assert.match(icsFor({ id: 1, day: "2027-07-15", start_min: 600, end_min: 690, court: "Pista 1" } as any, s), /DTSTART:20270715T080000Z/);
});
