"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setProductShippingModeAction } from "@/lib/admin/actions";

type ShippingMode = "standard" | "free";

export function InventoryShippingToggle({
  productId,
  shippingMode,
}: {
  productId: string;
  shippingMode: ShippingMode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<ShippingMode>(shippingMode);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(nextMode: ShippingMode) {
    setMessage("");
    startTransition(async () => {
      const previousMode = mode;
      setMode(nextMode);

      try {
        const formData = new FormData();
        formData.set("id", productId);
        formData.set("shipping_mode", nextMode);
        const result = await setProductShippingModeAction(formData);

        if (!result.ok) {
          setMode(previousMode);
          setMessage(result.message);
          return;
        }

        setMode(result.shippingMode);
        setMessage(result.message);
        router.refresh();
      } catch {
        setMode(previousMode);
        setMessage("No pudimos actualizar el envío.");
      }
    });
  }

  return (
    <div className="admin-inline-toggle" aria-live="polite">
      <label>
        <input
          type="checkbox"
          checked={mode === "free"}
          disabled={isPending}
          onChange={(event) => submit(event.target.checked ? "free" : "standard")}
        />
        <span>{mode === "free" ? "Gratis" : "Standard"}</span>
      </label>
      {message ? <small>{message}</small> : null}
    </div>
  );
}
