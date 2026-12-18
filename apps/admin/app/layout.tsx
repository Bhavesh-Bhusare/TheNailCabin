import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
import QueryProvider from "./queryProvider";
import AuthProvider from "./authProvider";

export const metadata = {
  title: "The Nail Cabin | Luxury Nail Art Studio",
  description: "Premium nail art studio in Malad, Mumbai",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <QueryProvider>
            <Toaster position="top-right" />
            {children}
          </QueryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
