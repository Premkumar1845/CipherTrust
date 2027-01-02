import type { Metadata } from "next";
import "../styles/globals.css";
import { ToastProvider } from "@/components/ui/Toast";

import "../styles/studio.css";

export const metadata: Metadata = {
  title: "CipherTrust",
  description:
    "Manage consent records and explore compliance workflows on Algorand TestNet.",
  icons: {
    icon: { url: "/ciphertrust-stack.svg", type: "image/svg+xml", sizes: "any" },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="studio" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function () {
            var theme;
            try { theme = localStorage.getItem("ciphertrust-theme"); } catch {}
            if (theme !== "light" && theme !== "dark") {
              theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
            }
            document.documentElement.dataset.theme = theme;
          })();
        ` }} />
      </head>
      <body className="min-h-screen antialiased font-sans">
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
