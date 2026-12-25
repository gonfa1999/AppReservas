import type { Metadata } from "next";
import { runReminders } from "@/app/actions";
import { Form } from "@/components/Form";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { smtpReady } from "@/lib/mail";
import { TZ } from "@/lib/time";

export const metadata: Metadata = { title: "Correos" };
const LABEL = { sent: "Enviado", simulated: "Simulado", failed: "Ha fallado" } as const;

export default async function Page() {
  await requireAdmin();
  const rows = await query<{ id: number; recipient: string; subject: string; html: string; status: keyof typeof LABEL; error: string; created_at: Date }>(
    "select * from emails order by id desc limit 60");
  const at = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <h1>Correos</h1>
      <p>{smtpReady() ? "Estos son los últimos correos de la app." : "No hay servidor de correo configurado: los correos se guardan aquí y no salen."}</p>
      <Form action={runReminders} submit="Enviar recordatorios de mañana" tone="quiet" className="inline" />
      {rows.length ? (
        <ul className="mails">{rows.map((m) => (
          <li key={m.id}><details>
            <summary><b>{m.subject}</b><span>{m.recipient}</span><span>{at.format(new Date(m.created_at))}</span><span className={`st ${m.status}`}>{LABEL[m.status]}</span></summary>
            {m.error && <p className="msg bad">{m.error}</p>}
            <iframe title={m.subject} sandbox="" srcDoc={m.html} loading="lazy" />
          </details></li>
        ))}</ul>
      ) : <p>Todavía no hay ninguno. Haz o cancela una reserva para ver el primero.</p>}
    </>
  );
}
