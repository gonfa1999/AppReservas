import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logout } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: { default: `${s.club_name}: reserva de pistas de pádel`, template: `%s | ${s.club_name}` }, description: `Reserva tu pista de pádel en ${s.club_name}.` };
}
// Todo depende de la sesión y de la base de datos: nada se genera al compilar.
export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#2E1454" };

export default async function Layout({ children }: { children: ReactNode }) {
  const [s, u] = await Promise.all([getSettings(), getUser()]);
  return (
    <html lang="es">
      <body>
        <a className="skip" href="#contenido">Ir al contenido</a>
        <header className="top">
          <Link href="/" className="brand"><i aria-hidden="true" />{s.club_name}</Link>
          <nav aria-label="Principal">
            <Link href="/">Pistas</Link>
            {u?.role === "admin" ? <Link href="/admin">Administración</Link> : u && <Link href="/mis-reservas">Mis reservas</Link>}
            {u ? <form action={logout}><button>Salir</button></form> : <Link href="/entrar">Entrar</Link>}
          </nav>
        </header>
        <main id="contenido">{children}</main>
        <footer>
          <span>{s.club_name}</span>
          {s.club_address && <span>{s.club_address}</span>}
          {s.club_phone && <a href={`tel:${s.club_phone.replace(/\s/g, "")}`}>{s.club_phone}</a>}
        </footer>
      </body>
    </html>
  );
}
