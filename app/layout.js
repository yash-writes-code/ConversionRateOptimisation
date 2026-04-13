import "./globals.css";

export const metadata = {
  title: "Troopod",
  description: "AI-powered landing page personalisation with deterministic DOM execution."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
