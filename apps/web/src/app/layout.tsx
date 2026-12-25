import Link from "next/link";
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
        <footer style={{textAlign:"center",padding:"22px 12px 48px",fontSize:14,background:"#faf8f1",color:"#25392f"}}>
          Ricozz · <Link href="/pilot">Pilot &amp; feedback</Link> · <Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of use</Link>
        </footer>
      </body>
    </html>
  );
}
