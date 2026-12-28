import { createRoot } from "react-dom/client";
import { request } from "../infrastructure/http/client.mjs";
import { Questionnaire } from "../presentation/mobile/Patient";
window.addEventListener("hashchange", () => location.reload());
createRoot(document.getElementById("patient")).render(
  <Questionnaire request={request} token={location.hash.slice(1)} />,
);
