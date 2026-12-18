"use client";

import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { format, parse } from "date-fns";
import { useState, useEffect } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { getStatusBadge } from "@/lib/utils";
import { toast } from "sonner";

/* ================= TYPES ================= */

type Booking = {
  _id: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  bookingStatus: string;
  customer: {
    customerName: string;
    customerMobile: string;
    customerEmail: string | null;
  };
  payment?: {
    amount: number;
    paymentMode: string;
    paymentStatus: string;
  };
};

type ApiResponse = {
  error: boolean;
  data: Booking;
};

/* ================= PAGE ================= */

export default function AppointmentDetailsPage() {
  const { id } = useParams();
  const bookingId = id as string;
  const router = useRouter();
  const queryClient = useQueryClient();

  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [status, setStatus] = useState("");

  const { data, isLoading } = useQuery<ApiResponse>({
    queryKey: ["booking", bookingId],
    enabled: !!bookingId,
    queryFn: async () => {
      const res = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/bookings/getbooking/${bookingId}`
      );
      return res.data;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const booking = data?.data;

  useEffect(() => {
    if (booking?.bookingStatus) setStatus(booking.bookingStatus);
  }, [booking]);

  const statusMutation = useMutation({
    mutationFn: async (newStatus: string) => {
      await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/bookings/update-status`,
        {
          bookingId,
          status: newStatus,
        }
      );
      return newStatus;
    },

    onSuccess: (newStatus) => {
      queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      queryClient.invalidateQueries({ queryKey: ["all-bookings"] });
      toast.success(`Booking ${newStatus} successfullly.`);
    },

    onError: () => {
      toast.error("Failed to update status");
    },
  });

  const paymentMutation = useMutation({
    mutationFn: async () =>
      axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/bookings/add-payment`,
        {
          bookingId,
          amount: Number(amount),
          paymentMode: mode,
        }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      queryClient.invalidateQueries({ queryKey: ["all-bookings"] });
      toast.success(`Payment added successfullly.`);
    },
    onError: () => {
      toast.error("Failed to update status");
    },
  });

  if (isLoading || !booking) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-8 w-1/3" />
        <Card>
          <CardContent className="p-6 grid sm:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-5" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }
  const isCancelled = booking.bookingStatus === "cancelled";
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Appointment Details</h1>
            <p className="text-muted-foreground text-sm">
              {format(new Date(booking.bookingDate), "do MMMM yyyy")} ·{" "}
              {format(parse(booking.startTime, "HH:mm", new Date()), "hh:mm a")}{" "}
              - {format(parse(booking.endTime, "HH:mm", new Date()), "hh:mm a")}
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium ${getStatusBadge(
              booking.bookingStatus
            )}`}
          >
            {booking.bookingStatus.toUpperCase()}
          </div>
        </div>

        <Button variant="outline" onClick={() => router.back()}>
          Back
        </Button>
      </div>

      {/* Main Info */}
      <Card>
        <CardHeader>
          <CardTitle>Booking & Customer Information</CardTitle>
        </CardHeader>

        <CardContent className="space-y-6 text-sm">
          <div className="grid sm:grid-cols-3 gap-6">
            <Info label="Customer" value={booking.customer.customerName} />
            <Info label="Mobile" value={booking.customer.customerMobile} />
            <Info label="Email" value={booking.customer.customerEmail ?? "—"} />

            <Info
              label="Booking Status"
              value={
                <div className="flex items-center gap-3">
                  <Select
                    value={status}
                    onValueChange={(value) => {
                      setStatus(value);
                      statusMutation.mutate(value);
                    }}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="confirmed">Confirmed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>

                  {statusMutation.isPending && (
                    <span className="text-xs text-muted-foreground">
                      Saving…
                    </span>
                  )}
                </div>
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Payment */}
      <Card>
        <CardHeader>
          <CardTitle>Payment</CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          {isCancelled ? (
            <p className="text-sm text-destructive">
              Payment is disabled for cancelled bookings.
            </p>
          ) : booking.payment ? (
            <div className="grid sm:grid-cols-3 gap-6 text-sm">
              <Info label="Amount" value={`₹${booking.payment.amount}`} />
              <Info label="Mode" value={booking.payment.paymentMode} />
              <Info label="Status" value={booking.payment.paymentStatus} />
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-4">
              <Input
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />

              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>

              <Button
                onClick={() => paymentMutation.mutate()}
                disabled={!amount || paymentMutation.isPending}
              >
                {paymentMutation.isPending ? "Saving..." : "Add Payment"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Info({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="font-medium">{value}</div>
    </div>
  );
}
