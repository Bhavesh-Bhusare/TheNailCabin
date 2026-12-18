"use client";

import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { format, parse } from "date-fns";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";

type Booking = {
  _id: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  customer: {
    customerName: string;
    customerMobile: string;
  };
};

type BookingResponse = {
  data: Booking[];
};

export function UpcomingAppointments() {
  const { data, isLoading, isError } = useQuery<BookingResponse>({
    queryKey: ["today-bookings"],
    queryFn: async () => {
      const res = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/bookings/get-today-booking`,
      );
      return res.data;
    },

    staleTime: 1000 * 60 * 3,
    gcTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Appointments</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-destructive">
            Failed to load today’s appointments.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upcoming Appointments</CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex justify-between items-center">
              <div className="space-y-1">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          ))
        ) : data?.data.length ? (
          data.data.map((booking) => (
            <Link
              href={`/booking/${booking._id}`}
              key={booking._id}
              className="flex justify-between items-center border p-2 rounded-md shadow"
            >
              <div>
                <p className="font-medium">{booking.customer.customerName}</p>
                <p className="text-sm text-muted-foreground">
                  {format(new Date(booking.bookingDate), "do MMM yyyy")}
                </p>
              </div>
              <span className="text-sm">
                {format(
                  parse(booking.startTime, "HH:mm", new Date()),
                  "hh:mm a",
                )}{" "}
                –{" "}
                {format(parse(booking.endTime, "HH:mm", new Date()), "hh:mm a")}
              </span>
            </Link>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            No upcoming appointments today.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
