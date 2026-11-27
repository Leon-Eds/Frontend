"use client";

import FeeClearanceDashboard from "@/components/finance/FeeClearanceDashboard";
import MyAttendanceCard from "@/components/staff-attendance/MyAttendanceCard";

export default function BursarDashboard() {
  return (
    <div className="space-y-8">
      <div className="max-w-7xl mx-auto">
        <MyAttendanceCard />
      </div>
      <FeeClearanceDashboard />
    </div>
  );
}
