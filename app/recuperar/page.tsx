import type { Metadata } from "next";
import { forgot } from "@/app/actions";
import { AccountForm } from "@/components/Form";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default function Page() {
  return (
    <section className="narrow">
      <h1>Cambia tu contraseña</h1>
      <p>Te enviamos un enlace para elegir una nueva.</p>
      <AccountForm action={forgot} submit="Enviar enlace" fields={[{ label: "Correo", name: "email", type: "email", autoComplete: "email", required: true }]} />
    </section>
  );
}
