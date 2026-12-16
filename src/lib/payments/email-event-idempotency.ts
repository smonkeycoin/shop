export function nextEmailAttemptCount(current: unknown) {
  const value = typeof current === "number" ? current : Number(current ?? 0);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) + 1 : 1;
}
