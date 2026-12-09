"use client";

import FeeClearanceDashboard from "@/components/finance/FeeClearanceDashboard";
import MyAttendanceCard from "@/components/staff-attendance/MyAttendanceCard";

export default function BursarDashboard() {
  return <FeeClearanceDashboard belowHeader={<MyAttendanceCard />} />;
}
