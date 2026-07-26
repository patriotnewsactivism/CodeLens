import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Code Lens",
  description:
    "Drop in a codebase and analyze it with grok-4.5 — explain, fix bugs, generate tests, suggest improvements.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
