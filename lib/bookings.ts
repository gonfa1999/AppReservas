import { query, tx, type Db } from "./db";
import type { Settings } from "./settings";
import { addDays, isDay, minutesUntil, nowLocal, type Now } from "./time";

export type Booking = {
  id: number; court_id: number; court: string; user_id: number | null; kind: "booking" | "block";
  name: string; phone: string; email: string; day: string; start_min: number; end_min: number;
  price_cents: number; paid: boolean; status: "active" | "cancelled";
};

/** Error con un mensaje pensado para enseñarlo tal cual. */
export class BookingError extends Error {}

const SELECT = `
  select b.id, b.court_id, c.name as court, b.user_id, b.kind,
    coalesce(u.name, b.guest_name) as name,
    coalesce(nullif(u.phone,''), b.guest_phone) as phone,
    coalesce(u.email, b.guest_email) as email,
    b.day::text as day, b.start_min, b.end_min, b.price_cents, b.paid, b.status
  from bookings b join courts c on c.id = b.court_id left join users u on u.id = b.user_id`;

export const bookingsOn = (day: string) =>
  query<Booking>(`${SELECT} where b.status='active' and b.day=$1 order by b.start_min, b.court_id`, [day]);

export const bookingsOf = (userId: number) =>
  query<Booking>(`${SELECT} where b.user_id=$1 order by b.day desc, b.start_min desc limit 100`, [userId]);

export const getBooking = async (id: number, db: Db = { query }) =>
  (await db.query<Booking>(`${SELECT} where b.id=$1`, [id]))[0] as Booking | undefined;

export type NewBooking = { courtId: number; day: string; start: number; now?: Now } & (
  | { by: "player"; userId: number }
  | { by: "admin"; kind: "booking" | "block"; end?: number; name: string; phone?: string; email?: string }
);

export async function createBooking(b: NewBooking): Promise<Booking> {
  const now = b.now ?? nowLocal();
  try {
    return await tx(async (db) => {
      const s = (await db.query<Settings>("select * from settings"))[0];
      const [court] = await db.query<{ active: boolean }>("select active from courts where id=$1", [b.courtId]);
      if (!court?.active) throw new BookingError("Esa pista no está disponible.");
      if (!isDay(b.day) || !Number.isInteger(b.start)) throw new BookingError("La fecha o la hora no son válidas.");

      const end = b.by === "admin" && b.kind === "block" && b.end ? b.end : b.start + s.duration;
      const aligned = b.by === "admin" ? b.start % 30 === 0 && end % 30 === 0 : (b.start - s.open_min) % s.step === 0;
      if (!aligned || b.start < s.open_min || end > s.close_min || end <= b.start)
        throw new BookingError("Ese horario queda fuera del horario del club.");
      const wait = minutesUntil(now, b.day, b.start);
      if (b.by === "player" ? wait <= 0 : end - b.start + wait <= 0)
        throw new BookingError("Esa hora ya ha pasado. Elige otra.");

      let userId: number | null = null, name = "", phone = "", email = "";
      if (b.by === "player") {
        userId = b.userId;
        if (b.day > addDays(now.day, s.days_ahead))
          throw new BookingError(`Solo se puede reservar con ${s.days_ahead} días de antelación.`);
        // Bloquea la ficha del jugador para que dos clics a la vez no salten el límite.
        await db.query("select 1 from users where id=$1 for update", [userId]);
        const [{ n }] = await db.query<{ n: number }>(
          `select count(*)::int as n from bookings where user_id=$1 and status='active'
             and (day > $2 or (day = $2 and end_min > $3))`, [userId, now.day, now.min]);
        if (n >= s.max_active)
          throw new BookingError(`Ya tienes ${n} reservas pendientes, el máximo permitido. Cancela una para hacer otra.`);
      } else {
        name = b.name.trim();
        if (!name) throw new BookingError(b.kind === "block" ? "Escribe el motivo del bloqueo." : "Escribe el nombre de quien reserva.");
        phone = b.phone?.trim() ?? "";
        email = b.email?.trim().toLowerCase() ?? "";
        if (email && b.kind === "booking")
          userId = (await db.query<{ id: number }>("select id from users where email=$1", [email]))[0]?.id ?? null;
      }
      const [{ id }] = await db.query<{ id: number }>(
        `insert into bookings (court_id,user_id,kind,guest_name,guest_phone,guest_email,day,start_min,end_min,price_cents)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [b.courtId, userId, b.by === "admin" ? b.kind : "booking", name, phone, email, b.day, b.start, end,
          b.by === "admin" && b.kind === "block" ? 0 : s.price_cents]);
      return (await getBooking(id, db))!;
    });
  } catch (e: any) {
    // 23P01: la restricción no_overlap ha rechazado el solape.
    if (e?.code === "23P01") throw new BookingError("Ese hueco se acaba de ocupar. Elige otro.");
    throw e;
  }
}

export const canCancel = (b: Pick<Booking, "day" | "start_min" | "status">, cancelHours: number, now: Now) => {
  const left = minutesUntil(now, b.day, b.start_min);
  return b.status === "active" && left > 0 && left >= cancelHours * 60;
};

export async function cancelBooking(id: number, who: { id: number; role: string }, now = nowLocal()) {
  return tx(async (db) => {
    const [row] = await db.query<{ user_id: number | null }>("select user_id from bookings where id=$1 for update", [id]);
    if (!row || (who.role !== "admin" && row.user_id !== who.id)) throw new BookingError("No encontramos esa reserva.");
    const b = (await getBooking(id, db))!;
    if (b.status !== "active") throw new BookingError("Esa reserva ya estaba cancelada.");
    if (who.role !== "admin") {
      const { cancel_hours } = (await db.query<Settings>("select * from settings"))[0];
      if (!canCancel(b, cancel_hours, now))
        throw new BookingError(`Ya no se puede cancelar por la web (mínimo ${cancel_hours} h antes). Llama al club.`);
    }
    await db.query("update bookings set status='cancelled', cancelled_at=now() where id=$1", [id]);
    return b;
  });
}
