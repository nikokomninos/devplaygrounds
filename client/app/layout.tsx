import type { Metadata } from "next";
import "./globals.css";
import { GeistSans } from "geist/font/sans";

import { ThemeProvider } from "next-themes";
import { ClerkProvider } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "devplaygrounds",
  description: "The community for all types of code playgrounds",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      suppressHydrationWarning
      lang="en"
      className={`${GeistSans.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col tracking-tight">
        <ClerkProvider
          appearance={{
            variables: {
              colorBackground: "var(--popover)",
              colorForeground: "var(--popover-foreground)",
              colorPrimary: "var(--primary)",
              colorPrimaryForeground: "var(--primary-foreground)",
              colorNeutral: "var(--foreground)",
              colorMuted: "var(--muted)",
              colorMutedForeground: "var(--muted-foreground)",
              colorInput: "var(--background)",
              colorInputForeground: "var(--foreground)",
              colorBorder: "var(--border)",
              colorRing: "var(--ring)",
              colorDanger: "var(--destructive)",
              colorSuccess: "var(--constructive)",
              fontFamily: "var(--font-sans)",
              borderRadius: "0.375rem",
            },
          }}
        >
          <ThemeProvider attribute="data-theme" defaultTheme="dark">
            {children}
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
