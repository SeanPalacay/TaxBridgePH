import type { Metadata } from "next";
import "./globals.css";
import { QueryProvider } from "../src/providers/query-provider";

export const metadata: Metadata = {
  title: "TaxBridge PH",
  description: "B2B SaaS for BIR EIS Compliance",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}

