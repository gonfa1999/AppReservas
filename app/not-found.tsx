import Link from "next/link";
export default function NotFound() {
  return <section className="narrow"><h1>Bola fuera</h1><p>Esta página no existe.</p><Link className="btn main" href="/">Ver las pistas</Link></section>;
}
