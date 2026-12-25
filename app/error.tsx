"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <section className="narrow">
      <h1>La página no se ha cargado</h1>
      <p>Tus reservas están a salvo. Vuelve a intentarlo.</p>
      <button className="btn main" onClick={reset}>Reintentar</button>
    </section>
  );
}
