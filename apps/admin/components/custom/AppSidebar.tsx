"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems } from "@/lib/sidebar-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon" className=" bg-white">
      <SidebarContent className="">
        {/* Logo */}
        <div className="px-5 h-14 flex items-center text-lg font-semibold text-sidebar-foreground">
          <span className="block transition-opacity duration-200 group-data-[collapsible=icon]:opacity-0">
            The Nail Cabin
          </span>
        </div>

        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="px-2 space-y-1">
              {navItems.map((item) => {
                const isActive = pathname.startsWith(item.href);

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      className={cn(
                        // Base
                        "h-11 rounded-xl flex items-center gap-4",
                        "px-4 group",
                        "text-sidebar-foreground",
                        "transition-colors duration-200 ease-out",

                        // Hover & Active — identical look
                        "hover:bg-(--sidebar-active-bg) hover:text-sidebar-primary",
                        isActive &&
                          "bg-(--sidebar-active-bg) text-sidebar-primary font-medium",
                      )}
                    >
                      <Link
                        href={item.href}
                        className="flex items-center gap-4 w-full"
                      >
                        {/* Icon container prevents shifting */}
                        <span className="w-6 flex justify-center items-center">
                          <item.icon className="h-5 w-5 shrink-0" />
                        </span>

                        {/* Label */}
                        <span className="whitespace-nowrap transition-opacity duration-200 group-data-[collapsible=icon]:opacity-0">
                          {item.title}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
