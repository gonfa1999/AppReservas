import type { Metadata } from "next";
import { Fragment } from "react";
import { restartDemo, saveCourts, saveSettings } from "@/app/actions";
import { Field, Form } from "@/components/Form";
import { requireAdmin } from "@/lib/auth";
import { isDemo } from "@/lib/db";
import { getCourts, getSettings } from "@/lib/settings";
import { hhmm } from "@/lib/time";

export const metadata: Metadata = { title: "Ajustes" };

export default async function Page() {
  await requireAdmin();
  const [s, courts] = await Promise.all([getSettings(), getCourts()]);
  const pick = (name: string, label: string, value: number, opts: [number, string][]) => (
    <label className="field"><span>{label}</span><select name={name} defaultValue={value}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <>
      <h1>Ajustes</h1>
      <div className="settings">
        <Form action={saveSettings} submit="Guardar ajustes" className="form grid2"><Fragment key={JSON.stringify(s)}>
          <h2>Reservas</h2>
          <Field label="Abre" name="open" type="time" step={1800} defaultValue={hhmm(s.open_min)} required />
          <Field label="Cierra" name="close" type="time" step={1800} defaultValue={hhmm(s.close_min % 1440)} required />
          {pick("duration", "Duración", s.duration, [[60, "60 minutos"], [90, "90 minutos"], [120, "120 minutos"]])}
          {pick("step", "Se puede empezar cada", s.step, [[30, "30 minutos"], [60, "60 minutos"], [90, "90 minutos"]])}
          <Field label="Precio por pista (€)" name="price" inputMode="decimal" defaultValue={(s.price_cents / 100).toLocaleString("es-ES", { useGrouping: false })} required />
          <Field label="Días de antelación" name="ahead" type="number" min={1} max={60} defaultValue={s.days_ahead} required />
          <Field label="Reservas pendientes por jugador" name="max" type="number" min={1} max={50} defaultValue={s.max_active} required />
          <Field label="Cancelar hasta (horas antes)" name="cancel" type="number" min={0} max={168} defaultValue={s.cancel_hours} required />
          <h2>Club</h2>
          <Field label="Nombre" name="club_name" defaultValue={s.club_name} required />
          <Field label="Dirección" name="club_address" defaultValue={s.club_address} />
          <Field label="Teléfono" name="club_phone" type="tel" defaultValue={s.club_phone} />
          <Field label="Correo del club" name="club_email" type="email" defaultValue={s.club_email} hint="Recibe un aviso con cada reserva y cancelación." />
          </Fragment>
        </Form>
        <div>
          <Form action={saveCourts} submit="Guardar pistas"><Fragment key={JSON.stringify(courts)}>
            <h2>Pistas</h2>
            <p>Una pista cerrada no admite reservas nuevas. Las que ya tenía se mantienen.</p>
            {courts.map((c) => (
              <div className="court-row" key={c.id}>
                <input name={`name-${c.id}`} defaultValue={c.name} aria-label={`Nombre de ${c.name}`} required maxLength={30} />
                <label><input type="checkbox" name={`active-${c.id}`} defaultChecked={c.active} />Abierta</label>
              </div>
            ))}
            <Field label="Añadir pista" name="new" placeholder="Pista 6" maxLength={30} />
          </Fragment></Form>
          {isDemo() && (
            <form action={restartDemo} className="demo"><p>Borra lo que hayas probado y genera datos nuevos a partir de hoy.</p><button className="btn quiet">Reiniciar demo</button></form>
          )}
        </div>
      </div>
    </>
  );
}
