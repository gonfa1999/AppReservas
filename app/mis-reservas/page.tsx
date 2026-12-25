import type { Metadata } from "next";
import Link from "next/link";
import { cancelMine } from "@/app/actions";
import { Form } from "@/components/Form";
import { requireUser } from "@/lib/auth";
import { bookingsOf, canCancel, type Booking } from "@/lib/bookings";
import { smtpReady } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { dayNumber, euros, hhmm, longDay, minutesUntil, nowLocal, shortMonth } from "@/lib/time";

export const metadata: Metadata = { title: "Mis reservas" };

export default async function Page({ searchParams }: { searchParams: Promise<{ nueva?: string }> }) {
  const u = await requireUser(), now = nowLocal(), nueva = Number((await searchParams).nueva);
  const [all, s] = await Promise.all([bookingsOf(u.id), getSettings()]);
  const next = all.filter((b) => b.status === "active" && minutesUntil(now, b.day, b.end_min) > 0).reverse();
  const old = all.filter((b) => !next.includes(b)).slice(0, 20);
  const fresh = next.find((b) => b.id === nueva);
  const when = (b: Booking) => (
    <>
      <div className="date"><b>{dayNumber(b.day)}</b><span>{shortMonth(b.day)}</span></div>
      <div><h3>{b.court}, {hhmm(b.start_min)} a {hhmm(b.end_min)}</h3><p>{longDay(b.day)}</p></div>
    </>
  );
  return (
    <section className="mid">
      <h1>Mis reservas</h1>
      {fresh && <p className="msg good" role="status">Pista reservada. {smtpReady() ? `Te enviamos la confirmación a ${u.email}.` : "El correo de confirmación se ve en Administración, Correos."}</p>}
      {next.length ? (
        <ul className="list">
          {next.map((b) => (
            <li key={b.id} className={b.id === nueva ? "fresh" : ""}>
              {when(b)}
              <div className="end">
                <span>{b.paid ? "Pagada" : `${euros(b.price_cents)} en el club`}</span>
                {canCancel(b, s.cancel_hours, now)
                  ? <Form className="inline" action={cancelMine} submit="Cancelar reserva" tone="danger" confirm={`¿Cancelar ${b.court}, ${longDay(b.day)} a las ${hhmm(b.start_min)}?`}><input type="hidden" name="id" value={b.id} /></Form>
                  : <small>Para cancelar, llama al club{s.club_phone && `: ${s.club_phone}`}</small>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p>No tienes partidos pendientes.</p>}
      <p><Link className="btn main" href="/">Reservar una pista</Link></p>
      {old.length > 0 && (
        <>
          <h2>Anteriores</h2>
          <ul className="list old">
            {old.map((b) => <li key={b.id}>{when(b)}<div className="end"><span>{b.status === "cancelled" ? "Cancelada" : "Jugada"}</span></div></li>)}
          </ul>
        </>
      )}
    </section>
  );
}
