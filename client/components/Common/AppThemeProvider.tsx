"use client";

/** Enables page color fades only after the initial theme has painted. */
import { useEffect, type ReactNode } from "react";
import { ThemeProvider } from "next-themes";

export default function AppThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  useEffect(() => {
    // Leave one painted frame before Firefox can animate page colors.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        document.documentElement.dataset.themeReady = "true";
      });
    });

    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <ThemeProvider attribute="data-theme" defaultTheme="dark">
      {children}
    </ThemeProvider>
  );
}
