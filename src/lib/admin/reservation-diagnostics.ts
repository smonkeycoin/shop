export function isReservationDiagnosticSchemaError(error: { message: string; code?: string }) {
  const message = error.message.toLowerCase();
  return (
    error.code === "PGRST200" ||
    error.code === "PGRST204" ||
    message.includes("expires_at") ||
    message.includes("relationship") ||
    message.includes("schema cache")
  );
}
