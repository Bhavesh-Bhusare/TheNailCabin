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
import { format } from "date-fns";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye } from "lucide-react";

/* ===================== Types ===================== */

type Customer = {
  _id: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string | null;
  createdTimestamp: number;
  totalBookings: number;
  totalRevenue: number;
};

type ApiResponse = {
  data: Customer[];
};

/* ===================== Page ===================== */

export default function CustomersPage() {
  const router = useRouter();
  const [globalFilter, setGlobalFilter] = useState<string>("");

  const { data, isLoading } = useQuery<ApiResponse>({
    queryKey: ["customers"],
    queryFn: async (): Promise<ApiResponse> => {
      const res = await axios.get<ApiResponse>(
        `${process.env.NEXT_PUBLIC_API_URL}/api/v1/admin/customers/get-all-customers`,
      );
      return res.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });

  const customers = data?.data ?? [];

  /* ---------- Stats ---------- */

  const total = customers.length;
  const totalRevenue = customers.reduce<number>(
    (sum, c) => sum + c.totalRevenue,
    0,
  );
  const highValueCustomers = customers.filter(
    (c) => c.totalRevenue >= 1000,
  ).length;
  const frequentCustomers = customers.filter(
    (c) => c.totalBookings >= 3,
  ).length;

  /* ---------- Table ---------- */

  const columns = useMemo<ColumnDef<Customer>[]>(
    () => [
      {
        header: "Sr No",
        cell: ({ row, table }) => {
          const pageIndex = table.getState().pagination.pageIndex;
          const pageSize = table.getState().pagination.pageSize;
          return pageIndex * pageSize + row.index + 1;
        },
      },
      { header: "Customer", accessorKey: "customerName" },
      { header: "Mobile", accessorKey: "customerMobile" },
      { header: "Email", accessorKey: "customerEmail" },
      { header: "Bookings", accessorKey: "totalBookings" },
      {
        header: "Revenue",
        cell: ({ row }) => `₹${row.original.totalRevenue}`,
      },
      {
        header: "Joined",
        cell: ({ row }) =>
          format(new Date(row.original.createdTimestamp), "do MMM yyyy"),
      },
      {
        header: "Actions",
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="nail"
            onClick={() => router.push(`/customers/${row.original._id}`)}
          >
            <Eye size={15} />
            View
          </Button>
        ),
      },
    ],
    [router],
  );

  const table = useReactTable<Customer>({
    data: customers,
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
      <h1 className="text-3xl font-bold">Customers</h1>

      {/* ---------- Stats Cards ---------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Customers" value={total} />
        <StatCard title="Total Revenue" value={`₹${totalRevenue}`} />
        <StatCard title="High Value Customers" value={highValueCustomers} />
        <StatCard title="Frequent Customers" value={frequentCustomers} />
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
        <div className="border rounded-xl overflow-x-auto mt-4">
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
                  <td colSpan={7} className="p-6 text-center">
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
        <div className="flex justify-between items-center mt-4">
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

function StatCard({ title, value }: { title: string; value: number | string }) {
  return (
    <Card className="p-0">
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="text-2xl font-semibold mt-2">{value}</p>
      </CardContent>
    </Card>
  );
}
