import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getStatusBadge(status: string) {
  switch (status) {
    case "confirmed":
      return "bg-blue-500/15 text-blue-600 border-blue-300";
    case "completed":
      return "bg-emerald-500/15 text-emerald-600 border-emerald-300";
    case "cancelled":
      return "bg-red-500/15 text-red-600 border-red-300";
    default:
      return "bg-gray-500/15 text-gray-600 border-gray-300";
  }
}
