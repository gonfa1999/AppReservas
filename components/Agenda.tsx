"use client";
import { useActionState, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { adminBook, adminCancel, book, setPaid, type State } from "@/app/actions";
import { euros, hhmm, longDay } from "@/lib/time";
import { Field, Form, Message } from "./Form";

export type Item = {
  id: number; court: number; start: number; end: number; tone: "busy" | "mine" | "booking" | "block"; label: string;
  detail?: { name: string; phone: string; email: string; paid: boolean; price: number };
};
type Props = {
  mode: "player" | "admin"; day: string; courts: { id: number; name: string; active: boolean }[]; items: Item[];
  open: number; close: number; duration: number; step: number; price: number; cancelHours: number;
  /** Minuto actual si se ve hoy; 0 si es un día futuro; 1440 si es pasado. */
  nowMin: number; loggedIn: boolean; initial?: { court: number; start: number };
};
type Sel = { court: number; start: number } | { item: number } | null;

export function Agenda(p: Props) {
  const admin = p.mode === "admin";
  const [sel, setSel] = useState<Sel>(p.initial ?? null);
  const total = (p.close - p.open) / 30;
  const place = (a: number, b: number): CSSProperties => ({
    gridRow: `${Math.max(0, Math.floor((a - p.open) / 30)) + 1} / ${Math.min(total, Math.ceil((b - p.open) / 30)) + 1}`,
  });
  const step = admin ? 30 : p.step;
  const slot = sel && "court" in sel ? sel : null;
  const item = sel && "item" in sel ? p.items.find((i) => i.id === sel.item) : undefined;
  const free = (court: number, a: number, b: number) =>
    b <= p.close && !p.items.some((i) => i.court === court && i.start < b && i.end > a);
  const court = p.courts.find((c) => c.id === (slot?.court ?? item?.court));

  return (
    <>
      <div className="agenda" style={{ "--courts": p.courts.length, "--rows": total } as CSSProperties}>
        <div className="corner" />
        {p.courts.map((c) => (
          <div key={c.id} className="court-head">
            <svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 15H100M50 15V50" fill="none" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            <h2>{c.name}</h2>
          </div>
        ))}
        <div className="hours" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => p.open + i * 30).filter((m) => m % 60 === 0).map((m) => (
            <span key={m} style={place(m, m + 30)}>{hhmm(m)}</span>
          ))}
        </div>
        {p.courts.map((c) => (
          <div key={c.id} className="court" role="group" aria-label={c.name}>
            {Array.from({ length: Math.ceil((p.close - p.open) / step) }, (_, i) => p.open + i * step).map((m) => {
              const taken = p.items.some((i) => i.court === c.id && i.start <= m && i.end >= Math.min(m + step, p.close));
              if (taken) return null;
              const past = admin ? m + 30 <= p.nowMin : m <= p.nowMin && p.nowMin > 0;
              const ok = c.active && !past && free(c.id, m, m + (admin ? 30 : p.duration));
              if (!ok) return <span key={m} className={past ? "slot past" : "slot short"} style={place(m, m + step)} />;
              return (
                <button key={m} type="button" className="slot" style={place(m, m + step)}
                  aria-label={`${c.name}, ${hhmm(m)}, libre`} aria-pressed={slot?.court === c.id && slot.start === m}
                  onClick={() => setSel({ court: c.id, start: m })}>
                  <span>{hhmm(m)}</span>
                </button>
              );
            })}
            {p.items.filter((i) => i.court === c.id).map((i) => {
              const body = (
                <>
                  <b>{i.label}</b>
                  <span>{hhmm(i.start)}–{hhmm(i.end)}</span>
                  {i.detail && i.tone === "booking" && !i.detail.paid && <em>Por cobrar</em>}
                </>
              );
              return admin ? (
                <button key={i.id} type="button" className={`item ${i.tone}`} style={place(i.start, i.end)}
                  aria-pressed={item?.id === i.id} onClick={() => setSel({ item: i.id })}>{body}</button>
              ) : (
                <div key={i.id} className={`item ${i.tone}`} style={place(i.start, i.end)}>{body}</div>
              );
            })}
            {slot?.court === c.id && (
              <div className="ghost" style={place(slot.start, Math.min(p.close, slot.start + p.duration))}>
                <b>{hhmm(slot.start)}</b>
              </div>
            )}
          </div>
        ))}
      </div>

      {slot && court && (
        <Sheet title={`${court.name}, ${hhmm(slot.start)}`} onClose={() => setSel(null)}>
          {admin
            ? <AdminNew key={`${slot.court}-${slot.start}`} {...p} slot={slot} maxEnd={maxEnd(p, slot)} onDone={() => setSel(null)} />
            : <PlayerNew key={`${slot.court}-${slot.start}`} {...p} slot={slot} />}
        </Sheet>
      )}
      {item && court && item.detail && (
        <Sheet title={item.label} onClose={() => setSel(null)}>
          <p>{court.name}, {longDay(p.day)}, {hhmm(item.start)} a {hhmm(item.end)}</p>
          {item.tone === "booking" && (
            <p>
              {item.detail.phone ? <a href={`tel:${item.detail.phone.replace(/\s/g, "")}`}>{item.detail.phone}</a> : "Sin teléfono"}
              <br />{item.detail.email ? <a href={`mailto:${item.detail.email}`}>{item.detail.email}</a> : "Sin correo"}
            </p>
          )}
          <div className="row">
            {item.tone === "booking" && (
              <Form key={`p${item.id}${item.detail.paid}`} className="inline" action={setPaid} tone={item.detail.paid ? "quiet" : "main"}
                submit={item.detail.paid ? "Marcar como no cobrada" : `Cobrar ${euros(item.detail.price)}`}>
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="paid" value={item.detail.paid ? "0" : "1"} />
              </Form>
            )}
            <Form key={`c${item.id}`} className="inline" action={adminCancel} tone="danger"
              submit={item.tone === "block" ? "Quitar bloqueo" : "Cancelar reserva"}
              confirm={item.tone === "block" ? "¿Quitar este bloqueo?" : "¿Cancelar esta reserva? Si hay correo, avisaremos al jugador."}>
              <input type="hidden" name="id" value={item.id} />
            </Form>
          </div>
        </Sheet>
      )}
    </>
  );
}

const maxEnd = (p: Props, s: { court: number; start: number }) =>
  Math.min(p.close, ...p.items.filter((i) => i.court === s.court && i.start >= s.start).map((i) => i.start));

function Hidden({ day, slot }: { day: string; slot: { court: number; start: number } }) {
  return (
    <>
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="court" value={slot.court} />
      <input type="hidden" name="start" value={slot.start} />
    </>
  );
}

function PlayerNew({ day, slot, duration, price, cancelHours, loggedIn }: Props & { slot: { court: number; start: number } }) {
  const [state, run, busy] = useActionState<State, FormData>(book, null);
  return (
    <form action={run} className="form">
      <Hidden day={day} slot={slot} />
      <p>
        El {longDay(day)}, de {hhmm(slot.start)} a {hhmm(slot.start + duration)}. <b>{euros(price)}</b>, se paga en el club.
        {cancelHours > 0 && ` Puedes cancelar hasta ${cancelHours} h antes.`}
      </p>
      <Message state={state} />
      <button className="btn main" disabled={busy}>
        {busy ? "Reservando…" : loggedIn ? "Reservar pista" : "Entrar y reservar"}
      </button>
    </form>
  );
}

function AdminNew({ day, slot, duration, maxEnd, onDone }: Props & { slot: { court: number; start: number }; maxEnd: number; onDone: () => void }) {
  const fits = slot.start + duration <= maxEnd;
  const [block, setBlock] = useState(!fits);
  const [state, run, busy] = useActionState<State, FormData>(async (s, f) => {
    const r = await adminBook(s, f);
    if (r?.ok) onDone();
    return r?.error ? { ...r, values: Object.fromEntries([...f].map(([k, v]) => [k, String(v)])) } : r;
  }, null);
  const v = state?.values ?? {};
  const ends = Array.from({ length: (maxEnd - slot.start) / 30 }, (_, i) => slot.start + (i + 1) * 30);
  return (
    <form action={run} className="form">
      <Hidden day={day} slot={slot} />
      <fieldset className="choice">
        <legend className="sr">Tipo</legend>
        <label><input type="radio" name="kind" value="booking" checked={!block} disabled={!fits} onChange={() => setBlock(false)} />Reserva</label>
        <label><input type="radio" name="kind" value="block" checked={block} onChange={() => setBlock(true)} />Bloqueo</label>
      </fieldset>
      {!fits && <p>Aquí no cabe una reserva de {duration} minutos, pero puedes bloquear el hueco.</p>}
      {block ? (
        <>
          <Field key="motivo" label="Motivo" name="name" required placeholder="Clase, torneo, mantenimiento" defaultValue={v.name} />
          <label className="field"><span>Hasta</span>
            <select name="end" defaultValue={ends.includes(slot.start + duration) ? slot.start + duration : ends.at(-1)}>
              {ends.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}
            </select>
          </label>
        </>
      ) : (
        <>
          <Field key="nombre" label="Nombre" name="name" required defaultValue={v.name} />
          <Field label="Teléfono" name="phone" type="tel" defaultValue={v.phone} />
          <Field label="Correo" name="email" type="email" hint="Si lo pones, le enviamos la confirmación." defaultValue={v.email} />
        </>
      )}
      <Message state={state} />
      <button className="btn main" disabled={busy}>{busy ? "Guardando…" : block ? "Bloquear pista" : "Guardar reserva"}</button>
    </form>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    addEventListener("keydown", key);
    return () => { removeEventListener("keydown", key); before?.focus?.({ preventScroll: true }); };
  }, [title]);
  return (
    <aside className="sheet" role="dialog" aria-label={title} tabIndex={-1} ref={ref}>
      <header><h2>{title}</h2><button type="button" className="close" onClick={onClose} aria-label="Cerrar">×</button></header>
      {children}
    </aside>
  );
}
