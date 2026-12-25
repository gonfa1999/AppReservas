import type { Metadata } from "next";
import Link from "next/link";
import { Agenda, type Item } from "@/components/Agenda";
import { requireAdmin } from "@/lib/auth";
import { bookingsOn } from "@/lib/bookings";
import { getCourts, getSettings } from "@/lib/settings";
import { addDays, daysBetween, euros, isDay, longDay, nowLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Agenda" };

export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  await requireAdmin();
  const { dia } = await searchParams, now = nowLocal(), day = isDay(dia) ? dia : now.day;
  const [s, allCourts, list] = await Promise.all([getSettings(), getCourts(), bookingsOn(day)]);
  const courts = allCourts.filter((c) => c.active || list.some((b) => b.court_id === c.id));
  const items: Item[] = list.map((b) => ({
    id: b.id, court: b.court_id, start: b.start_min, end: b.end_min, tone: b.kind, label: b.name || "Cuenta eliminada",
    detail: { name: b.name, phone: b.phone, email: b.email, paid: b.paid, price: b.price_cents },
  }));
  // Si se recorta el horario, las reservas antiguas que quedan fuera se siguen viendo.
  const open = Math.min(s.open_min, ...list.map((b) => b.start_min)), close = Math.max(s.close_min, ...list.map((b) => b.end_min));
  const real = list.filter((b) => b.kind === "booking");
  const sum = (paid: boolean) => real.filter((b) => b.paid === paid).reduce((a, b) => a + b.price_cents, 0);
  const activeCourts = courts.filter((c) => c.active).length || 1;
  const used = Math.min(100, Math.round((100 * list.reduce((a, b) => a + b.end_min - b.start_min, 0)) / (activeCourts * (s.close_min - s.open_min))));
  const diff = daysBetween(now.day, day);
  return (
    <>
      <div className="admin-day">
        <h1>{longDay(day)}</h1>
        <div className="row">
          <Link className="btn quiet" href={`/admin?dia=${addDays(day, -1)}`}>Día anterior</Link>
          {diff !== 0 && <Link className="btn quiet" href="/admin">Hoy</Link>}
          <Link className="btn quiet" href={`/admin?dia=${addDays(day, 1)}`}>Día siguiente</Link>
          <form className="jump"><label><span className="sr">Ir a una fecha</span><input key={day} type="date" name="dia" defaultValue={day} required /></label><button className="btn quiet">Ir</button></form>
        </div>
        <p className="sums"><span><b>{real.length}</b> reservas</span><span><b>{used} %</b> de ocupación</span>
          <span><b>{euros(sum(true))}</b> cobrados</span><span><b>{euros(sum(false))}</b> por cobrar</span></p>
      </div>
      <Agenda key={day} mode="admin" day={day} courts={courts} items={items} open={open} close={close}
        duration={s.duration} step={s.step} price={s.price_cents} cancelHours={s.cancel_hours}
        nowMin={diff === 0 ? now.min : diff < 0 ? 1440 : 0} loggedIn />
    </>
  );
}
