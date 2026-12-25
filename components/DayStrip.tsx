"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { addDays, dayNumber, longDay, shortWeekday } from "@/lib/time";

export function DayStrip({ from, count, day, base }: { from: string; count: number; day: string; base: string }) {
  const on = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = on.current, box = el?.parentElement;
    if (el && box) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, [day]);
  return (
    <nav className="days" aria-label="Elegir día">
      {Array.from({ length: count }, (_, i) => addDays(from, i)).map((d) => (
        <Link key={d} href={`${base}?dia=${d}`} scroll={false} prefetch={false} ref={d === day ? on : undefined}
          aria-current={d === day ? "date" : undefined} aria-label={longDay(d)}>
          <span>{d === from ? "hoy" : shortWeekday(d)}</span><b>{dayNumber(d)}</b>
        </Link>
      ))}
    </nav>
  );
}
