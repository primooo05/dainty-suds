/** Formats integer centavos as Philippine peso string (display only; never authoritative pricing). */
export function formatPhp(centavos: number): string {
  const pesos = centavos / 100;
  return `₱${pesos.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Parses a decimal peso string (e.g. "70.50") to integer centavos, or `null` if invalid/negative. */
export function parsePhpToCentavos(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  const centavos =
    Number.parseInt(whole, 10) * 100 + Number.parseInt(frac.padEnd(2, "0"), 10);
  if (!Number.isSafeInteger(centavos) || centavos < 0) return null;
  return centavos;
}

/** Converts integer centavos to plain editable decimal string (e.g. 7050 -> "70.50"). */
export function centavosToInput(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** Formats an ISO-8601 UTC timestamp for compact local display. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Formats an ISO-8601 UTC timestamp including seconds (for log tables). */
export function formatDateTimeWithSeconds(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
