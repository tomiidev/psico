"use client";
import { useMemo } from "react";
import "../presentation/panel/panel.css";
import { request } from "../infrastructure/http/client.mjs";
import { consultation } from "../application/consultation.mjs";
import { Panel } from "../presentation/panel/Panel";

export default function Workspace({ sample }) {
  const api = useMemo(
    () =>
      consultation(
        request,
        sample?.cases ?? [],
        sample?.directory ?? {},
        !!sample,
      ),
    [sample],
  );
  return <Panel api={api} dates={sample?.dates ?? []} demo={!!sample} />;
}
