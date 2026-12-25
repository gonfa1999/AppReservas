import type { Metadata } from "next";
import Link from "next/link";
import { demoLogin, login } from "@/app/actions";
import { AccountForm } from "@/components/Form";
import { safeNext } from "@/lib/auth";
import { isDemo } from "@/lib/db";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next, next = raw ? safeNext(raw) : "";
  const qs = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <section className="narrow">
      <h1>Entrar</h1>
      {isDemo() && (
        <form action={demoLogin} className="demo">
          <p>Esto es una demo. Entra sin contraseña:</p>
          <input type="hidden" name="next" value={next} />
          <div className="row"><button className="btn accent" name="as" value="player">Como jugador</button>
            <button className="btn quiet" name="as" value="admin">Como administrador</button></div>
        </form>
      )}
      <AccountForm action={login} submit="Entrar" hidden={{ next }} fields={[
        { label: "Correo", name: "email", type: "email", autoComplete: "email", required: true },
        { label: "Contraseña", name: "password", type: "password", autoComplete: "current-password", required: true },
      ]} />
      <p className="alt"><Link href={`/registro${qs}`}>Crear una cuenta</Link><Link href="/recuperar">He olvidado la contraseña</Link></p>
    </section>
  );
}
