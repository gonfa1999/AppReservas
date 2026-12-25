import { Agenda, type Item } from "@/components/Agenda";
import { DayStrip } from "@/components/DayStrip";
import { getUser } from "@/lib/auth";
import { bookingsOn } from "@/lib/bookings";
import { getCourts, getSettings } from "@/lib/settings";
import { addDays, euros, isDay, longDay, nowLocal } from "@/lib/time";

type Q = Promise<Record<string, string | string[] | undefined>>;

export default async function Home({ searchParams }: { searchParams: Q }) {
  const q = await searchParams, now = nowLocal();
  const [s, u, allCourts] = await Promise.all([getSettings(), getUser(), getCourts()]);
  const last = addDays(now.day, s.days_ahead);
  const day = isDay(q.dia) && q.dia >= now.day && q.dia <= last ? q.dia : now.day;
  const courts = allCourts.filter((c) => c.active);
  // Al navegador del jugador solo llega "ocupada": ningún nombre ni teléfono ajeno.
  const items: Item[] = (await bookingsOn(day)).map((b) => {
    const mine = !!u && b.user_id === u.id;
    return { id: b.id, court: b.court_id, start: b.start_min, end: b.end_min, tone: mine ? "mine" : "busy", label: mine ? "Tu reserva" : "Ocupada" };
  });
  const court = Number(q.pista), start = Number(q.hora);
  const initial = courts.some((c) => c.id === court) && Number.isInteger(start) && (start - s.open_min) % s.step === 0
    && start >= s.open_min && start + s.duration <= s.close_min && (day > now.day || start > now.min)
    && !items.some((i) => i.court === court && i.start < start + s.duration && i.end > start) ? { court, start } : undefined;
  return (
    <>
      <div className="lead">
        <h1>Elige pista y hora</h1>
        <p>{s.duration} minutos por {euros(s.price_cents)}. Se paga en el club.</p>
      </div>
      <DayStrip from={now.day} count={s.days_ahead + 1} day={day} base="/" />
      <div className="day-line">
        <p className="day-name">{longDay(day)}</p>
        <ul className="legend"><li className="l-free">Libre</li><li className="l-short">No cabe una reserva</li><li className="l-busy">Ocupada</li>{u && <li className="l-mine">Tuya</li>}</ul>
      </div>
      <Agenda key={day} mode="player" day={day} courts={courts} items={items} open={s.open_min} close={s.close_min}
        duration={s.duration} step={s.step} price={s.price_cents} cancelHours={s.cancel_hours}
        nowMin={day === now.day ? now.min : 0} loggedIn={!!u} initial={initial} />
    </>
  );
}
