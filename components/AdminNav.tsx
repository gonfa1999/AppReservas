"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/admin", "Agenda"], ["/admin/clientes", "Clientes"], ["/admin/correos", "Correos"], ["/admin/ajustes", "Ajustes"]];
export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Administración">
      {LINKS.map(([h, t]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined}>{t}</Link>)}
    </nav>
  );
}
