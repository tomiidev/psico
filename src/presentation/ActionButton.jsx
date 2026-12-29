import { useState } from "react";

export function ActionButton({ onClick, disabled, ...props }) {
  const [busy, setBusy] = useState(false);
  async function run(event) {
    setBusy(true);
    try {
      await onClick(event);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      {...props}
      disabled={busy || disabled}
      aria-busy={busy}
      onClick={run}
    />
  );
}
