import type { ReactNode } from "react";
import { AdminNav } from "@/components/AdminNav";
import { requireAdmin } from "@/lib/auth";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return <><AdminNav />{children}</>;
}
