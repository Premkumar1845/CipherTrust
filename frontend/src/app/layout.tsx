import type { Metadata } from "next";
import "../styles/globals.css";
import { ToastProvider } from "@/components/ui/Toast";

import "../styles/studio.css";

export const metadata: Metadata = {
  title: "CipherTrust",
  description:
    "Manage consent records and explore compliance workflows on Algorand TestNet.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="studio">
      <body className="min-h-screen antialiased font-sans">
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
