"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Stat = {
  label: string;
  value: string;
};

type StatsResponse = {
  success: boolean;
  data: Stat[];
};

export function DashboardStats() {
  const { data, isLoading, isError } = useQuery<StatsResponse>({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const res = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/admin/stats/dashboard`,
      );
      return res.data;
    },

    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load dashboard statistics.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      {isLoading
        ? Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-0">
              <CardContent className="p-6 space-y-3">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-8 w-3/4" />
              </CardContent>
            </Card>
          ))
        : data?.data.map((item) => (
            <Card key={item.label} className="p-0">
              <CardContent className="p-6">
                <p className="text-sm text-muted-foreground">{item.label}</p>
                <p className="text-2xl font-semibold mt-2">{item.value}</p>
              </CardContent>
            </Card>
          ))}
    </div>
  );
}
