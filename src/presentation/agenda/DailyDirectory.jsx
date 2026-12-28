"use client";

import { useState } from "react";
import { matchesPatient } from "../../domain/patient.mjs";
import { PatientCard } from "../patients/PatientCard";
import styles from "./DailyDirectory.module.css";

export function DailyDirectory({ appointments, date }) {
  const [query, setQuery] = useState("");
  const visible = appointments.filter(({ patient }) =>
    matchesPatient(patient, query),
  );
  const day = new Intl.DateTimeFormat("es-UY", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(date));
  return (
    <main className={styles.directory}>
      <time dateTime={date}>{day}</time>
      <h1>Agenda del consultorio</h1>
      <div className={styles.tools}>
        <span role="status">
          {visible.length} de {appointments.length} consultas
        </span>
        <input
          type="search"
          aria-label="Buscar paciente por nombre o código"
          placeholder="Buscar por nombre o código"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <ul>
        {visible.map(({ patient, time }) => (
          <PatientCard key={patient.id + time} patient={patient} time={time} />
        ))}
      </ul>
      {!visible.length &&
        (query ? (
          <p>
            Sin coincidencias.{" "}
            <button onClick={() => setQuery("")}>Limpiar búsqueda</button>
          </p>
        ) : (
          <p>No hay consultas para esta fecha.</p>
        ))}
    </main>
  );
}
