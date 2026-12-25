// Las reservas se guardan como día + minutos desde medianoche, en hora del club.
// Así un cambio de hora nunca desplaza una reserva.
export const TZ = "Europe/Madrid";

export type Now = { day: string; min: number };

export function nowLocal(at = new Date()): Now {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(at).map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = noon(s);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addDays(day: string, n: number): string {
  const d = noon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (a: string, b: string) =>
  Math.round((noon(b).getTime() - noon(a).getTime()) / 864e5);

/** Minutos que faltan desde `now` hasta el inicio de una reserva. */
export const minutesUntil = (now: Now, day: string, start: number) =>
  daysBetween(now.day, day) * 1440 + start - now.min;

export const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function parseHHMM(s: unknown): number | null {
  const m = typeof s === "string" ? /^(\d{1,2}):(\d{2})$/.exec(s) : null;
  if (!m || +m[1] > 24 || +m[2] > 59) return null;
  const v = +m[1] * 60 + +m[2];
  return v <= 1440 ? v : null;
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("es-ES", { ...o, timeZone: "UTC" });
  return (day: string) => f.format(noon(day));
};
export const longDay = fmt({ weekday: "long", day: "numeric", month: "long" });
export const shortWeekday = fmt({ weekday: "short" });
export const shortMonth = fmt({ month: "short" });
export const dayNumber = (day: string) => String(+day.slice(8));

export const euros = (cents: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency", currency: "EUR",
    minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2,
  }).format(cents / 100);

/** Convierte hora del club a UTC (para el archivo de calendario). */
export function toUTC(day: string, min: number): Date {
  const guess = new Date(`${day}T00:00:00Z`).getTime() + min * 6e4;
  const l = nowLocal(new Date(guess));
  const offset = daysBetween(day, l.day) * 1440 + l.min - min;
  return new Date(guess - offset * 6e4);
}
