"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    try {
      localStorage.setItem("ciphertrust-theme", theme);
    } catch {
      // The current page still works when browser storage is blocked.
    }
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle}>
      <span className="to-dark" title="Switch to dark mode">
        <Moon size={18} aria-hidden="true" />
        <span className="sr-only">Switch to dark mode</span>
      </span>
      <span className="to-light" title="Switch to light mode">
        <Sun size={18} aria-hidden="true" />
        <span className="sr-only">Switch to light mode</span>
      </span>
    </button>
  );
}
