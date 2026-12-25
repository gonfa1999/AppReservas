import nodemailer from "nodemailer";
import type { Booking } from "./bookings";
import { query } from "./db";
import type { Settings } from "./settings";
import { addDays, euros, hhmm, longDay, nowLocal, toUTC } from "./time";

export const appUrl = () =>
  (process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")).replace(/\/$/, "");

export const smtpReady = () => Boolean(process.env.SMTP_HOST);

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Content = { title: string; text: string[]; facts?: [string, string][]; button?: [string, string] };

function layout(club: string, c: Content) {
  const f = "font-family:Arial,Helvetica,sans-serif;color:#2E1454";
  return `<!doctype html><html lang="es"><body style="margin:0;background:#F3EEF9;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff">
<tr><td style="background:#0B7A4B;padding:18px 28px;font:bold 18px Arial,sans-serif;color:#fff">${esc(club)}</td></tr>
<tr><td style="padding:28px;${f};font-size:16px;line-height:1.5">
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2">${esc(c.title)}</h1>
${c.text.map((t) => `<p style="margin:0 0 14px">${esc(t)}</p>`).join("")}
${c.facts ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;${f};font-size:16px">${c.facts
    .map(([k, v]) => `<tr><td style="padding:5px 24px 5px 0;color:#655A78">${esc(k)}</td><td style="padding:5px 0"><b>${esc(v)}</b></td></tr>`)
    .join("")}</table>` : ""}
${c.button ? `<a href="${esc(c.button[1])}" style="display:inline-block;background:#2E1454;color:#fff;padding:12px 20px;text-decoration:none;font-weight:bold">${esc(c.button[0])}</a>` : ""}
</td></tr></table></td></tr></table></body></html>`;
}

const plain = (c: Content) =>
  [c.title, ...c.text, ...(c.facts ?? []).map(([k, v]) => `${k}: ${v}`), c.button ? `${c.button[0]}: ${c.button[1]}` : ""]
    .filter(Boolean).join("\n\n");

/** Envía y deja constancia. Nunca lanza: un fallo de correo no debe tumbar una reserva. */
async function deliver(s: Settings, to: string, subject: string, c: Content, ics?: string) {
  if (!to) return true;
  const html = layout(s.club_name, c);
  let status = "simulated", error = "";
  // Las direcciones de ejemplo de la demo no existen: no se envía nada a ellas.
  if (smtpReady() && !/@example\.(com|org|net)$/i.test(to)) {
    try {
      const port = Number(process.env.SMTP_PORT || 465);
      await nodemailer.createTransport({
        host: process.env.SMTP_HOST, port, secure: port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
      }).sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, html, text: plain(c),
        replyTo: s.club_email || undefined,
        attachments: ics ? [{ filename: "reserva-padel.ics", content: ics, contentType: "text/calendar; charset=utf-8" }] : undefined,
      });
      status = "sent";
    } catch (e: any) {
      status = "failed";
      error = String(e?.message ?? e).slice(0, 300);
      console.error("No se pudo enviar un correo:", error);
    }
  }
  // Los enlaces de contraseña son secretos: no se guardan en el registro.
  const stored = c.button?.[1].includes("token=") ? html.replaceAll(/token=[\w-]+/g, "token=oculto") : html;
  await query("insert into emails (recipient,subject,html,status,error) values ($1,$2,$3,$4,$5)",
    [to, subject, stored, status, error]).catch((e) => console.error("No se pudo registrar un correo:", e.message));
  return status !== "failed";
}

export function icsFor(b: Booking, s: Settings) {
  const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const t = (x: string) => x.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Reservas Padel//ES", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:reserva-${b.id}@${new URL(appUrl()).hostname}`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(toUTC(b.day, b.start_min))}`, `DTEND:${z(toUTC(b.day, b.end_min))}`,
    `SUMMARY:${t(`Pádel en ${s.club_name}, ${b.court}`)}`, `LOCATION:${t(s.club_address)}`,
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

const facts = (b: Booking): [string, string][] => [
  ["Pista", b.court], ["Día", longDay(b.day)], ["Hora", `${hhmm(b.start_min)} a ${hhmm(b.end_min)}`],
  ["Precio", `${euros(b.price_cents)}, se paga en el club`],
];
const when = (b: Booking) => `${longDay(b.day)} a las ${hhmm(b.start_min)}`;
const mine = (b: Booking): [string, string] | undefined =>
  b.user_id ? ["Ver mis reservas", `${appUrl()}/mis-reservas`] : undefined;

export async function mailBooked(b: Booking, s: Settings, by: "player" | "admin") {
  await deliver(s, b.email, `Reserva confirmada: ${when(b)}`, {
    title: "Pista reservada", facts: facts(b), button: mine(b),
    text: [`Hola, ${b.name}. Tu reserva está confirmada.`,
      `Si no puedes venir, cancela al menos ${s.cancel_hours} horas antes para que otra persona pueda jugar.`],
  }, icsFor(b, s));
  if (by === "player")
    await deliver(s, s.club_email, `Nueva reserva: ${b.court}, ${when(b)}`, {
      title: "Nueva reserva", text: [`${b.name} ha reservado por la web.`],
      facts: [...facts(b), ["Teléfono", b.phone || "Sin teléfono"]],
      button: ["Abrir la agenda", `${appUrl()}/admin?dia=${b.day}`],
    });
}

export async function mailCancelled(b: Booking, s: Settings, by: "player" | "admin") {
  await deliver(s, b.email, `Reserva cancelada: ${when(b)}`, {
    title: "Reserva cancelada", facts: facts(b).slice(0, 3),
    text: [by === "admin"
      ? `Hola, ${b.name}. El club ha cancelado tu reserva. Si tienes dudas, responde a este correo${s.club_phone ? ` o llama al ${s.club_phone}` : ""}.`
      : `Hola, ${b.name}. Hemos cancelado tu reserva, como nos has pedido.`],
    button: ["Reservar otra pista", appUrl()],
  });
  if (by === "player")
    await deliver(s, s.club_email, `Cancelada: ${b.court}, ${when(b)}`, {
      title: "Un jugador ha cancelado", text: [`${b.name} ha cancelado su reserva. El hueco vuelve a estar libre.`],
      facts: facts(b).slice(0, 3),
    });
}

export const mailWelcome = (u: { name: string; email: string }, s: Settings) =>
  deliver(s, u.email, `Tu cuenta en ${s.club_name}`, {
    title: "Ya puedes reservar", button: ["Ver pistas libres", appUrl()],
    text: [`Hola, ${u.name}. Tu cuenta está creada. Elige día, pista y hora en el calendario.`],
  });

export const mailReset = (u: { name: string; email: string }, token: string, s: Settings) =>
  deliver(s, u.email, "Cambia tu contraseña", {
    title: "Cambia tu contraseña", button: ["Elegir contraseña nueva", `${appUrl()}/restablecer?token=${token}`],
    text: [`Hola, ${u.name}. El enlace caduca en una hora. Si no lo has pedido tú, ignora este correo.`],
  });

/** Avisa de las reservas de mañana. Se puede ejecutar varias veces: cada reserva se avisa una sola vez. */
export async function sendReminders(now = nowLocal()) {
  const s = (await query<Settings>("select * from settings"))[0];
  const list = await query<Booking>(
    `with claimed as (update bookings set reminded_at=now()
       where status='active' and kind='booking' and reminded_at is null and day=$1 returning *)
     select b.id, b.court_id, c.name as court, b.user_id, b.kind, coalesce(u.name,b.guest_name) as name,
       '' as phone, coalesce(u.email,b.guest_email) as email, b.day::text as day, b.start_min, b.end_min,
       b.price_cents, b.paid, b.status
     from claimed b join courts c on c.id=b.court_id left join users u on u.id=b.user_id
     order by b.start_min`, [addDays(now.day, 1)]);
  let sent = 0, failed = 0;
  for (const b of list) {
    if (!b.email) continue;
    const ok = await deliver(s, b.email, `Mañana juegas a las ${hhmm(b.start_min)}`, {
      title: "Mañana hay partido", text: [`Hola, ${b.name}. Te esperamos.`], facts: facts(b), button: mine(b),
    });
    if (ok) sent++;
    else {
      failed++;
      await query("update bookings set reminded_at=null where id=$1", [b.id]);
    }
  }
  return { sent, failed };
}
