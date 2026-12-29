import "../presentation/typography.css";

export const metadata = { title: "Pulso · Seguimiento clínico" };

export default function RootLayout({ children }) {
  return (
    <html lang="es-UY">
      <body>{children}</body>
    </html>
  );
}
