import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth/auth-provider";
import Alerts from "./listings/alerts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ricozz | Commercial Real Estate",
  description: "Commercial real estate tenant representation workspace"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}<Alerts/></AuthProvider>
      </body>
    </html>
  );
}
