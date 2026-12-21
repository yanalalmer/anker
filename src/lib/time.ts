export function nowIso(): string {
  return new Date().toISOString();
}

export function formatClockTime(
  iso: string,
  options?: { readonly timeZone?: string }
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: options?.timeZone,
  });
}
