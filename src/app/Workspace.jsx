"use client";
import { useMemo } from "react";
import "../presentation/panel/panel.css";
import { request } from "../infrastructure/http/client.mjs";
import { consultation } from "../application/consultation.mjs";
import { Panel } from "../presentation/panel/Panel";

export default function Workspace({ sample, cloud = false }) {
  const api = useMemo(
    () =>
      consultation(
        request,
        sample?.cases ?? [],
        sample?.directory ?? {},
        !!sample,
        cloud,
      ),
    [sample, cloud],
  );
  return (
    <Panel
      cloud={cloud}
      api={api}
      dates={sample?.dates ?? []}
      demo={!!sample}
    />
  );
}
