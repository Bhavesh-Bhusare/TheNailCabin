"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

import { Line, LineChart, XAxis, YAxis, CartesianGrid } from "recharts";

type EarningsItem = {
  date: string;
  earnings: number;
};

type EarningsResponse = {
  success: boolean;
  data: EarningsItem[];
};

const chartConfig = {
  earnings: {
    label: "Earnings",
    color: "var(--color-primary)",
  },
};

const ranges = [
  { label: "7 Days", value: "7d" },
  { label: "15 Days", value: "15d" },
  { label: "30 Days", value: "30d" },
];

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function EarningsChart() {
  const currentDate = new Date();

  const [range, setRange] = useState("15d");
  const [year, setYear] = useState(currentDate.getFullYear());
  const [month, setMonth] = useState(currentDate.getMonth() + 1);

  const { data, isLoading, isError } = useQuery<EarningsResponse>({
    queryKey: ["earnings", range, year, month],

    queryFn: async () => {
      let url = `${process.env.NEXT_PUBLIC_API_URL}/api/v1/admin/stats/earnings`;

      if (range === "month") {
        url += `?range=month&year=${year}&month=${month}`;
      } else {
        url += `?range=${range}`;
      }

      const res = await axios.get(url);
      return res.data;
    },

    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return (
    <Card>
      <CardHeader className="flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
        <CardTitle>Earnings Overview</CardTitle>

        <div className="flex flex-wrap gap-2 items-center">
          {ranges.map((r) => (
            <Button
              key={r.value}
              size="sm"
              variant={range === r.value ? "default" : "outline"}
              onClick={() => setRange(r.value)}
            >
              {r.label}
            </Button>
          ))}

          <Button
            size="sm"
            variant={range === "month" ? "default" : "outline"}
            onClick={() => setRange("month")}
          >
            Monthly
          </Button>

          {range === "month" && (
            <>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="border rounded-md px-2 py-1 text-sm bg-background"
              >
                {months.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="border rounded-md px-2 py-1 text-sm bg-background"
              >
                {Array.from({ length: 5 }).map((_, i) => {
                  const y = currentDate.getFullYear() - i;
                  return (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  );
                })}
              </select>
            </>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {isError && (
          <p className="text-sm text-destructive">
            Failed to load earnings data.
          </p>
        )}

        {isLoading ? (
          <div className="h-80 flex items-center justify-center text-muted-foreground">
            Loading chart...
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="h-80 w-full">
            <LineChart data={data?.data || []}>
              <CartesianGrid vertical={false} />

              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => format(new Date(v), "do MMM")}
                label={{
                  value: "Date",
                  position: "insideBottom",
                  offset: -5,
                }}
              />

              <YAxis
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `₹${v}`}
                label={{
                  value: "Earnings (₹)",
                  angle: -90,
                  position: "insideLeft",
                }}
              />

              <ChartTooltip
                content={(props) => {
                  if (!props.active || !props.payload?.length) return null;

                  return (
                    <ChartTooltipContent
                      {...(props as React.ComponentProps<
                        typeof ChartTooltipContent
                      >)}
                      label={format(
                        new Date(props.label as string),
                        "do MMMM yyyy",
                      )}
                      formatter={(value) => `₹${value}`}
                    />
                  );
                }}
              />

              <Line
                dataKey="earnings"
                type="monotone"
                strokeWidth={3}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
