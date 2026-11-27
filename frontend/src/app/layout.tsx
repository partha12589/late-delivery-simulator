import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Late-Delivery Predictor & What-If Simulator | Dell ML Control Tower",
  description:
    "XGBoost late-delivery SLA risk prediction with live What-If cost vs delay trade-off simulation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
