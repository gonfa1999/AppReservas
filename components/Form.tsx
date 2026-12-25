"use client";
import { startTransition, useActionState, type ReactNode } from "react";
import type { State } from "@/app/actions";

type Action = (s: State, f: FormData) => Promise<State>;

export function Form({ action, submit, children, className = "form", tone = "main", confirm }: {
  action: Action; submit: string; children?: ReactNode; className?: string; tone?: "main" | "quiet" | "danger"; confirm?: string;
}) {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form action={run} className={className} onSubmit={(e) => {
      // Se envía a mano para que React no vacíe los campos si hay un error que corregir.
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      if (!confirm || window.confirm(confirm)) startTransition(() => run(data));
    }}>
      {children}
      <Message state={state} />
      <button className={`btn ${tone}`} disabled={busy}>{busy ? "Un momento…" : submit}</button>
    </form>
  );
}

export function Message({ state }: { state: State }) {
  if (!state?.error && !state?.ok) return null;
  return <p className={state.error ? "msg bad" : "msg good"} role={state.error ? "alert" : "status"}>{state.error ?? state.ok}</p>;
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };
export function Field({ label, hint, ...p }: FieldProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...p} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Formulario de cuenta: conserva lo escrito si el servidor devuelve un error. */
export function AccountForm({ action, submit, fields, hidden }: {
  action: Action; submit: string; fields: FieldProps[]; hidden?: Record<string, string>;
}) {
  const [state, run, busy] = useActionState(action, null);
  if (state?.ok) return <Message state={state} />;
  return (
    <form action={run} className="form">
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f) => <Field key={f.name} {...f} defaultValue={state?.values?.[f.name!]} />)}
      <Message state={state} />
      <button className="btn main" disabled={busy}>{busy ? "Un momento…" : submit}</button>
    </form>
  );
}
