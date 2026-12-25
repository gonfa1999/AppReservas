import type { Metadata } from "next";
import Link from "next/link";
import { register } from "@/app/actions";
import { AccountForm } from "@/components/Form";
import { safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <section className="narrow">
      <h1>Crear cuenta</h1>
      <AccountForm action={register} submit="Crear cuenta" hidden={{ next }} fields={[
        { label: "Nombre y apellidos", name: "name", autoComplete: "name", required: true, maxLength: 80 },
        { label: "Correo", name: "email", type: "email", autoComplete: "email", required: true, hint: "Aquí llegan las confirmaciones y los recordatorios." },
        { label: "Teléfono (opcional)", name: "phone", type: "tel", autoComplete: "tel", maxLength: 30 },
        { label: "Contraseña", name: "password", type: "password", autoComplete: "new-password", required: true, minLength: 10, hint: "Al menos 10 caracteres." },
      ]} />
      <p className="alt"><Link href={`/entrar?next=${encodeURIComponent(next)}`}>Ya tengo cuenta</Link></p>
    </section>
  );
}
