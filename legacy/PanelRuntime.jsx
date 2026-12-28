"use client";

import { useEffect, useState } from "react";

const modules = ["data", "questions", "live", "tracking", "profile", "calendar", "app"];

async function initialize() {
  // Los scripts clásicos comparten variables globales y deben arrancar en orden.
  for (const name of modules) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/" + name + ".js";
      script.onload = resolve;
      script.onerror = reject;
      document.body.appendChild(script);
    });
  }
}

export function PanelRuntime() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    window.pulsoReady ??= initialize();
    window.pulsoReady.catch(() => setFailed(true));
  }, []);

  return failed && <p role="alert">No se pudo iniciar Pulso. <a href="/">Reintentar</a></p>;
}
