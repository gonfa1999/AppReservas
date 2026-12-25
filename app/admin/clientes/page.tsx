import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { nowLocal } from "@/lib/time";

export const metadata: Metadata = { title: "Clientes" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = String((await searchParams).q ?? "").trim().slice(0, 80), now = nowLocal();
  const rows = await query<{ id: number; name: string; email: string; phone: string; played: number; next: number; unpaid: number }>(
    `select u.id,u.name,u.email,u.phone,
       count(b.id) filter (where b.day < $1)::int as played, count(b.id) filter (where b.day >= $1)::int as next,
       count(b.id) filter (where b.day < $1 and not b.paid)::int as unpaid
     from users u left join bookings b on b.user_id=u.id and b.status='active'
     where u.role='player' and ($2='' or strpos(lower(u.name||' '||u.email||' '||replace(u.phone,' ','')), lower($2)) > 0)
     group by u.id order by u.name limit 200`, [now.day, q]);
  return (
    <>
      <h1>Clientes</h1>
      <form className="search"><label className="sr" htmlFor="q">Buscar</label><input id="q" type="search" name="q" defaultValue={q} placeholder="Nombre, correo o teléfono" /><button className="btn quiet">Buscar</button></form>
      {rows.length ? (
        <div className="scroll"><table>
          <thead><tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th className="n">Jugadas</th><th className="n">Próximas</th><th className="n">Sin cobrar</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td><b>{r.name}</b></td><td><a href={`mailto:${r.email}`}>{r.email}</a></td><td>{r.phone}</td>
              <td className="n">{r.played}</td><td className="n">{r.next}</td><td className={r.unpaid ? "n due" : "n"}>{r.unpaid}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p>{q ? `Nadie coincide con “${q}”.` : "Aún no se ha registrado nadie."}</p>}
    </>
  );
}
