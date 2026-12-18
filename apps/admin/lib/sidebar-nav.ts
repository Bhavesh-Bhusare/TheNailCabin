import {
  LayoutDashboard,
  User,
  Settings,
  CalendarClock,
  Users,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: React.ElementType;
};

export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Appointments", href: "/appointments", icon: CalendarClock },
  { title: "Customers", href: "/customers", icon: Users },
  { title: "Profile", href: "/profile", icon: User },
  { title: "Settings", href: "/settings", icon: Settings },
];
