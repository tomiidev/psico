"use client";
import { useState, useEffect } from "react";
import { Questionnaire } from "../../presentation/mobile/Patient";
import { request } from "../../infrastructure/http/client.mjs";
import "../../presentation/mobile/mobile.css";
export default function Encuesta() {
  const [key, setKey] = useState(null);
  useEffect(() => {
    const read = () => setKey(location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (key === null) return null;
  if (!key)
    return <main>Para responder, abrí el enlace personal que recibiste.</main>;
  return <Questionnaire key={key} token={key} request={request} />;
}
