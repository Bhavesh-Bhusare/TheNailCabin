"use client";

import * as React from "react";
import axios from "axios";
import { format } from "date-fns";
import { CalendarIcon, CheckCircle2, Clock } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useGoogleReCaptcha } from "react-google-recaptcha-v3";
import ClipLoader from "react-spinners/ClipLoader";
import {
  CUSTOMER_NAME,
  DEFAULT_SCHEDULE,
  INDIAN_MOBILE_REGEX,
  MESSAGES,
  addDays,
  formatTime12h,
  getErrorCode,
  getErrorMessage,
  todayIST,
  type ApiSuccess,
  type Availability,
  type AvailabilitySlot,
  type CreateBookingResult,
} from "@nail-cabin/shared";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/* ---------------------------------- Types ---------------------------------- */

type BookingFormValues = {
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  date: Date;
  timeSlot: string;
};

/* -------------------------------- Utilities -------------------------------- */

/** "yyyy-MM-dd" for a calendar day as the visitor picked it. */
const toDateKey = (d: Date) => format(d, "yyyy-MM-dd");
/** Midnight (local) of a "yyyy-MM-dd" key, for the calendar. */
const fromDateKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const SLOT_LABEL: Record<AvailabilitySlot["status"], string | null> = {
  available: null,
  booked: "Booked",
  blocked: "Unavailable",
  past: "Unavailable",
};

/* -------------------------------- Component -------------------------------- */

export default function BookingForm() {
  // The studio works in IST, whatever the visitor's own time zone.
  const firstDay = React.useMemo(() => fromDateKey(todayIST()), []);
  const lastDay = React.useMemo(
    () => fromDateKey(addDays(todayIST(), DEFAULT_SCHEDULE.horizonDays)),
    [],
  );

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState<CreateBookingResult | null>(
    null,
  );
  const queryClient = useQueryClient();

  const form = useForm<BookingFormValues>({
    defaultValues: {
      customerName: "",
      customerMobile: "",
      customerEmail: "",
      date: firstDay,
      timeSlot: "",
    },
  });

  const selectedDate = useWatch({ control: form.control, name: "date" });
  const dateKey = selectedDate ? toDateKey(selectedDate) : "";
  const { executeRecaptcha } = useGoogleReCaptcha();

  // Reading slots needs no captcha: it is read-only and rate limited.
  const {
    data: day,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["availability", dateKey],
    queryFn: async () => {
      const res = await axios.get<ApiSuccess<Availability>>(
        "/api/v1/availability",
        { params: { date: dateKey } },
      );
      return res.data.data;
    },
    enabled: !!dateKey,
    staleTime: 1000 * 30,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  React.useEffect(() => {
    form.setValue("timeSlot", "");
  }, [dateKey, form]);

  const onSubmit = async (values: BookingFormValues) => {
    try {
      if (!executeRecaptcha) {
        toast.error("Security check is still loading. Please try again.");
        return;
      }

      setIsSubmitting(true);
      const captchaToken = await executeRecaptcha("create_booking");
      if (!captchaToken) {
        toast.error("Security check failed. Try again.");
        return;
      }

      const res = await axios.post<ApiSuccess<CreateBookingResult>>(
        "/api/v1/bookings",
        {
          name: values.customerName,
          mobile: values.customerMobile,
          email: values.customerEmail || undefined,
          date: toDateKey(values.date),
          startTime: values.timeSlot,
          captchaToken,
        },
      );

      const booking = res.data.data;
      setConfirmed(booking);
      toast.success(
        `Booking confirmed! Your reference is ${booking.reference}`,
      );
      form.reset({
        customerName: "",
        customerMobile: "",
        customerEmail: "",
        date: firstDay,
        timeSlot: "",
      });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
    } catch (err) {
      // The API's messages are written for customers; show them as they are.
      const body = axios.isAxiosError(err) ? err.response?.data : undefined;
      toast.error(getErrorMessage(body, "Failed to create booking"));
      const code = getErrorCode(body);
      if (code === "SLOT_TAKEN" || code === "SLOT_UNAVAILABLE") {
        form.setValue("timeSlot", "");
        refetch();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmed) {
    return (
      <Card className="w-full max-w-2xl mx-auto shadow-lg">
        <CardContent className="py-10 text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 mx-auto text-green-600" />
          <h3 className="text-2xl font-semibold">You&apos;re booked!</h3>
          <p className="text-muted-foreground">
            {format(fromDateKey(confirmed.date), "EEEE, d MMMM yyyy")} at{" "}
            {formatTime12h(confirmed.startTime)}
          </p>
          <p>
            Your booking reference is{" "}
            <span className="font-mono font-semibold text-lg">
              {confirmed.reference}
            </span>
            . Please keep it for your visit.
          </p>
          <Button variant="outline" onClick={() => setConfirmed(null)}>
            Book another appointment
          </Button>
        </CardContent>
      </Card>
    );
  }

  const slots = day?.slots ?? [];
  const noSlotsMessage = day?.closed
    ? day.reason
      ? `Closed on this day: ${day.reason}`
      : "The studio is closed on this day."
    : "No times left on this day. Please pick another date.";

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl text-center">
          Book Your Nail Session
        </CardTitle>
      </CardHeader>

      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="customerName"
              rules={{
                required: "Name is required",
                minLength: {
                  value: CUSTOMER_NAME.min,
                  message: MESSAGES.nameLength,
                },
                maxLength: {
                  value: CUSTOMER_NAME.max,
                  message: MESSAGES.nameLength,
                },
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Enter your name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customerMobile"
              rules={{
                required: "Phone number is required",
                pattern: {
                  value: INDIAN_MOBILE_REGEX,
                  message: MESSAGES.mobileInvalid,
                },
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Enter your mobile number" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customerEmail"
              rules={{
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: "Please enter a valid email address",
                },
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email (optional)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="email"
                      placeholder="For your booking confirmation"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full justify-start"
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {format(field.value, "PPP")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent>
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(d) => d < firstDay || d > lastDay}
                      />
                    </PopoverContent>
                  </Popover>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="timeSlot"
              rules={{ required: "Please select a time slot" }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Time Slot</FormLabel>
                  {isLoading ? (
                    <p className="text-sm text-muted-foreground">
                      Loading times...
                    </p>
                  ) : isError ? (
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-destructive">
                        {getErrorMessage(
                          axios.isAxiosError(error)
                            ? error.response?.data
                            : undefined,
                          "Could not load times.",
                        )}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  ) : slots.some((s) => s.status === "available") ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {slots.map((slot) => {
                        const label = SLOT_LABEL[slot.status];
                        return (
                          <Button
                            key={slot.startTime}
                            type="button"
                            disabled={slot.status !== "available"}
                            title={label ?? undefined}
                            variant={
                              field.value === slot.startTime
                                ? "default"
                                : "outline"
                            }
                            onClick={() => field.onChange(slot.startTime)}
                            className="flex-col h-auto py-2"
                          >
                            <span className="flex items-center">
                              <Clock className="h-3 w-3 mr-1" />
                              {formatTime12h(slot.startTime)} -{" "}
                              {formatTime12h(slot.endTime)}
                            </span>
                            {label && (
                              <span className="text-xs opacity-70">
                                {label}
                              </span>
                            )}
                          </Button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {noSlotsMessage}
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-6 text-lg flex items-center justify-center gap-3"
            >
              {isSubmitting && <ClipLoader size={22} />}
              {isSubmitting ? "Booking..." : "Confirm Booking"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
