"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  flexRender,
} from "@tanstack/react-table";
import { format, parse } from "date-fns";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getStatusBadge } from "@/lib/utils";
import { PenBox } from "lucide-react";

/* ===================== Types ===================== */

type Booking = {
  _id: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  bookingStatus: string;
  customer: {
    customerName: string;
    customerMobile: string;
  };
  payment?: {
    amount: number;
    paymentStatus: string;
  };
};

/* ===================== Page ===================== */

export default function AppointmentsPage() {
  const router = useRouter();
  const [globalFilter, setGlobalFilter] = useState("");

  const { data = [], isLoading } = useQuery<Booking[]>({
    queryKey: ["all-bookings"],
    queryFn: async () => {
      const res = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/bookings/getallbookings`,
      );
      return res.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });

  /* ---------- Stats ---------- */

  const total = data.length;
  const confirmed = data.filter((b) => b.bookingStatus === "confirmed").length;
  const cancelled = data.filter((b) => b.bookingStatus === "cancelled").length;
  const revenue = data.reduce((sum, b) => sum + (b.payment?.amount ?? 0), 0);

  /* ---------- Table ---------- */

  const columns = useMemo<ColumnDef<Booking>[]>(
    () => [
      {
        header: "Sr No",
        cell: ({ row, table }) => {
          const pageIndex = table.getState().pagination.pageIndex;
          const pageSize = table.getState().pagination.pageSize;
          return pageIndex * pageSize + row.index + 1;
        },
      },
      { header: "Customer", accessorFn: (row) => row.customer.customerName },
      { header: "Mobile", accessorFn: (row) => row.customer.customerMobile },
      {
        header: "Date",
        accessorFn: (row) => format(new Date(row.bookingDate), "do MMM yyyy"),
      },
      {
        header: "Time",
        accessorFn: (row) =>
          `${format(
            parse(row.startTime, "HH:mm", new Date()),
            "hh:mm a",
          )} - ${format(parse(row.endTime, "HH:mm", new Date()), "hh:mm a")}`,
      },
      {
        header: "Status",
        accessorKey: "bookingStatus",
        cell: ({ row }) => (
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 p-1 text-sm font-medium ${getStatusBadge(
              row.original.bookingStatus,
            )}`}
          >
            {row.original.bookingStatus.toUpperCase()}
          </div>
        ),
      },
      {
        header: "Payment",
        accessorFn: (row) => row.payment?.paymentStatus ?? "—",
      },
      { header: "Amount", accessorFn: (row) => `₹${row.payment?.amount ?? 0}` },
      {
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => router.push(`/appointments/${row.original._id}`)}
              variant={"nail"}
            >
              <PenBox size={15} />
              Edit
            </Button>
            {/* <Button size="sm" variant="destructive">
              Delete
            </Button> */}
          </div>
        ),
      },
    ],
    [router],
  );

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  /* ===================== UI ===================== */

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Appoinments</h1>
      {/* ---------- Stats Cards ---------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Appointments" value={total} />
        <StatCard title="Confirmed" value={confirmed} />
        <StatCard title="Cancelled" value={cancelled} />
        <StatCard title="Total Revenue" value={`₹${revenue}`} />
      </div>

      <Card className="p-5">
        {/* ---------- Search ---------- */}
        <Input
          placeholder="Search customer..."
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          className="max-w-sm"
        />

        {/* ---------- Table ---------- */}
        <div className="border rounded-xl overflow-x-auto">
          <table className="min-w-225 w-full text-sm">
            <thead className="bg-muted">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th
                      key={h.id}
                      onClick={h.column.getToggleSortingHandler()}
                      className="p-3 text-left cursor-pointer"
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center">
                    Loading...
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((r) => (
                  <tr key={r.id} className="border-t hover:bg-muted/40">
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className="p-3 whitespace-nowrap">
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ---------- Pagination ---------- */}
        <div className="flex justify-between items-center">
          <span>
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {table.getPageCount()}
          </span>
          <div className="flex gap-2">
            <Button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Prev
            </Button>
            <Button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ===================== Components ===================== */

function StatCard({ title, value }: { title: string; value: React.ReactNode }) {
  return (
    <Card className="p-0">
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="text-2xl font-semibold mt-2">{value}</p>
      </CardContent>
    </Card>
  );
}
