import type { Db } from "./db";
import { hashPassword } from "./password";
import { addDays, nowLocal } from "./time";

export const DEMO_PLAYER = "jugador@example.com";
export const DEMO_ADMIN = "admin@example.com";
export const DEMO_PASSWORD = "demo-padel-2026";

const FIRST = ["Lucía", "Marcos", "Nerea", "Iván", "Carmen", "Hugo", "Alba", "Rubén", "Sara", "Óscar", "Paula", "Diego"];
const LAST = ["Ferrer", "Beltrán", "Soler", "Pastor", "Rico", "Esteve", "Quiles", "Tormo", "Maciá", "Navarro", "Verdú"];
const PEOPLE = Array.from({ length: 60 }, (_, i) => `${FIRST[i % 12]} ${LAST[(i * 7) % 11]}`);

async function base(db: Db) {
  await db.query(
    `insert into courts (name) select 'Pista ' || n from generate_series(1,5) n order by n`);
}

/** Club real: pistas y ajustes por defecto, más el primer administrador. */
export async function seedReal(db: Db) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD;
  if (!email || !pw || pw.length < 10)
    throw new Error("Define ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 10 caracteres) para crear el administrador.");
  await base(db);
  await db.query("insert into settings (id) values (1)");
  await db.query(
    "insert into users (email,name,password_hash,role) values ($1,'Administración',$2,'admin')",
    [email, await hashPassword(pw)]);
}

export async function seedDemo(db: Db) {
  await base(db);
  await db.query(
    `insert into settings (club_name,club_address,club_phone,club_email)
     values ('Pista Cinco','Calle de Ejemplo, 5','600 000 000','club@example.com')`);
  const hash = await hashPassword(DEMO_PASSWORD);
  const users = [
    { email: DEMO_ADMIN, name: "Recepción", phone: "", role: "admin" },
    { email: DEMO_PLAYER, name: "Alex Demo", phone: "600 000 001", role: "player" },
    ...PEOPLE.map((name, i) => ({
      email: `socio${i + 1}@example.com`, name, phone: `600 000 1${String(i).padStart(2, "0")}`, role: "player",
    })),
  ];
  const made = await db.query<{ id: number; role: string; email: string }>(
    `insert into users (email,name,phone,role,password_hash)
     select email,name,phone,role,$2 from jsonb_to_recordset($1::jsonb)
       as x(email text,name text,phone text,role text) returning id,role,email`,
    [JSON.stringify(users), hash]);
  const demo = made.find((u) => u.email === DEMO_PLAYER)!.id;
  const members = made.filter((u) => u.role === "player" && u.id !== demo).map((u) => u.id);
  const courts = (await db.query<{ id: number }>("select id from courts order by id")).map((c) => c.id);

  // Ocupación creíble: tardes y fines de semana llenos, mediodías tranquilos.
  let s = 20261;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const now = nowLocal();
  const rows: object[] = [];
  const add = (court: number, d: string, start: number, end: number, x: object) =>
    rows.push({ court_id: court, day: d, start_min: start, end_min: end, kind: "booking",
      user_id: null, guest_name: "", guest_phone: "", price_cents: 2400, paid: false, ...x });

  for (let i = -7; i <= 13; i++) {
    const d = addDays(now.day, i);
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    const weekend = wd === 0 || wd === 6;
    const free = [...members];
    courts.forEach((court, ci) => {
      const fixed: [number, number, object][] = [];
      if (ci === 4 && (wd === 2 || wd === 4))
        fixed.push([1020, 1140, { kind: "block", guest_name: "Escuela infantil", price_cents: 0 }]);
      if (ci === 2 && wd === 1)
        fixed.push([540, 660, { kind: "block", guest_name: "Mantenimiento", price_cents: 0 }]);
      if (ci === 1 && (i === 2 || i === -4)) fixed.push([1110, 1200, { user_id: demo, paid: i < 0 }]);
      if (ci === 3 && i === 6) fixed.push([660, 750, { user_id: demo }]);
      fixed.forEach(([a, b, x]) => add(court, d, a, b, x));

      let t = 540 + (rnd() < 0.35 ? 30 : 0);
      while (t + 90 <= 1320) {
        const hit = fixed.find(([a, b]) => t < b && t + 90 > a);
        if (hit) { t = hit[1]; continue; }
        const evening = t >= 1050, morning = t < 780;
        const p = (evening ? 0.8 : morning ? (weekend ? 0.75 : 0.32) : 0.2) * (i > 0 ? Math.max(0.35, 1 - i * 0.07) : 1);
        if (rnd() < p) {
          const past = i < 0 || (i === 0 && t < now.min);
          const phone = rnd() < 0.2;
          // Nadie juega dos partidos el mismo día.
          const who = phone ? null : free.splice(Math.floor(rnd() * free.length), 1)[0] ?? null;
          add(court, d, t, t + 90, {
            user_id: who,
            guest_name: !who ? "Reserva por teléfono" : "",
            guest_phone: !who ? "600 000 099" : "",
            paid: past && rnd() < 0.92,
          });
          t += 90;
        } else t += rnd() < 0.7 ? 90 : 30;
      }
    });
  }
  await db.query(
    `insert into bookings (court_id,day,start_min,end_min,kind,user_id,guest_name,guest_phone,price_cents,paid)
     select * from jsonb_to_recordset($1::jsonb) as x(court_id int,day date,start_min int,end_min int,
       kind text,user_id int,guest_name text,guest_phone text,price_cents int,paid boolean)`,
    [JSON.stringify(rows)]);
}

export async function resetDemo(db: Db) {
  await db.query(`truncate emails, bookings, attempts, password_resets, sessions, users, courts, settings restart identity cascade`);
  await seedDemo(db);
}
