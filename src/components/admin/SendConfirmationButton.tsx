"use client";

import { useFormStatus } from "react-dom";

export function SendConfirmationButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button className="admin-primary-button" disabled={disabled || pending} type="submit">
      {disabled ? "Enviada" : pending ? "Enviando..." : "Enviar confirmación"}
    </button>
  );
}
