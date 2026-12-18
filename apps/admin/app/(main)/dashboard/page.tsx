import { EarningsChart } from "@/components/custom/charts/Earnings.charts";

import { DashboardStats } from "./components/DashboardStats";
import { UpcomingAppointments } from "./components/UpcomingAppoinments";

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <DashboardStats />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <EarningsChart />
        </div>

        <UpcomingAppointments />
      </div>
    </div>
  );
}
