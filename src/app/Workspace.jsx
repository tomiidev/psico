"use client";
import { useMemo } from "react";
import "../presentation/panel/panel.css";
import { request } from "../infrastructure/http/client.mjs";
import { consultation } from "../application/consultation.mjs";
import { Panel } from "../presentation/panel/Panel";

export default function Workspace({ sample, cloud = false, professionalId }) {
  const api = useMemo(
    () =>
      consultation(
        (path, data) => request(path, data, professionalId),
        sample?.cases ?? [],
        sample?.directory ?? {},
        !!sample,
        cloud,
      ),
    [sample, cloud, professionalId],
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
