// app/(main)/layout.tsx
"use client";

import { useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/custom/AppSidebar";
import { AppHeader } from "@/components/custom/AppHeader";
import { AppFooter } from "@/components/custom/AppFooter";
import { MobileSidebar } from "@/components/custom/MobileSidebar";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <div className="hidden md:block">
          <AppSidebar />
        </div>

        <MobileSidebar open={mobileOpen} setOpen={setMobileOpen} />

        <div className="flex flex-col flex-1 w-full">
          <AppHeader onMobileMenu={() => setMobileOpen(true)} />

          <main className="flex-1 p-6 bg-gray-50 transition-all duration-300 w-full">
            {children}
          </main>

          <AppFooter />
        </div>
      </div>
    </SidebarProvider>
  );
}
