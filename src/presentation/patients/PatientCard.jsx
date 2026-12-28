import styles from "./PatientCard.module.css";

export function PatientCard({ patient, time }) {
  const initials = patient.name
    .split(" ")
    .map((word) => word[0])
    .join("");
  return (
    <li className={styles.card}>
      <time dateTime={time}>{time}</time>
      <span aria-hidden="true">{initials}</span>
      <div>
        <h2>{patient.name}</h2>
        <small>{patient.id}</small>
      </div>
    </li>
  );
}
