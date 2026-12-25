import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/actions";
import { AccountForm } from "@/components/Form";

export const metadata: Metadata = { title: "Contraseña nueva", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <section className="narrow">
      <h1>Contraseña nueva</h1>
      <AccountForm action={resetPassword} submit="Guardar contraseña" hidden={{ token: String(token ?? "") }} fields={[
        { label: "Contraseña nueva", name: "password", type: "password", autoComplete: "new-password", required: true, minLength: 10, hint: "Al menos 10 caracteres." },
      ]} />
      <p className="alt"><Link href="/recuperar">Pedir otro enlace</Link></p>
    </section>
  );
}
