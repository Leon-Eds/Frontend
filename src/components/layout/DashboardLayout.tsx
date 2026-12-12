"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LeonEdLogoText } from "@/components/ui/LeonEdText";
import { useSidebarCollapsed } from "./useSidebarCollapsed";
import Sidebar from "./Sidebar";
import Header from "./Header";
import SchoolTabBranding from "./SchoolTabBranding";
import WhatsNewMessaging from "./WhatsNewMessaging";
import { useLanguage } from "@/components/LanguageProvider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isStudent, setIsStudent] = useState(false);
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useSidebarCollapsed();
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== "undefined") {
      const userStr = localStorage.getItem("leoned_user");
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          const role = user.role?.toLowerCase() || "";
          // Attendance officers only have the scanner, their own attendance, messages and their own settings
          if (role === "attendanceofficer" && !["/dashboard/scanner", "/dashboard/my-attendance", "/dashboard/messages", "/dashboard/settings"].some((p) => pathname.startsWith(p))) {
            router.replace("/dashboard/scanner");
          }
          if (role === "student" || role === "parent" || role === "guardian") {
            setIsStudent(true);
          } else {
            const demoRole = localStorage.getItem("leoned_demo_role");
            if (demoRole === "Student") setIsStudent(true);
          }
        } catch {}
      } else {
        const demoRole = localStorage.getItem("leoned_demo_role");
        if (demoRole === "Student") setIsStudent(true);
      }
    }
  }, [pathname, router]);

  const isOverview = pathname === "/dashboard" || pathname === "/super-admin";

  return (
    <div className="flex flex-col h-screen supports-[height:100dvh]:h-[100dvh] w-full bg-[#f8f9fa] overflow-hidden print:h-auto! print:overflow-visible">
      <div className="flex flex-1 w-full overflow-hidden relative print:overflow-visible">
        {/* Mobile overlay */}
        {sidebarOpen && !isStudent && (
          <div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar — hidden on mobile by default, toggled via hamburger. Hidden for students. */}
        {!isStudent && (
          <div
            className={`fixed inset-y-0 left-0 z-40 transform transition-[transform,width] duration-300 ease-in-out lg:relative lg:translate-x-0 lg:shrink-0 ${
              sidebarOpen ? "translate-x-0" : "-translate-x-full"
            } ${sidebarCollapsed ? "lg:w-[72px]" : "lg:w-64"}`}
          >
            <Sidebar
              onClose={() => setSidebarOpen(false)}
              collapsed={sidebarCollapsed}
              onToggleCollapsed={() => setSidebarCollapsed(!sidebarCollapsed)}
            />
          </div>
        )}

        <div className="flex flex-col flex-1 overflow-hidden min-w-0 print:overflow-visible">
          <div className={isOverview || isStudent ? "print:hidden" : "md:hidden print:hidden"}>
            <Header onMenuToggle={() => setSidebarOpen(true)} isStudent={isStudent} />
          </div>
          <main className="flex-1 overflow-y-auto blueprint-bg flex flex-col print:overflow-visible">
            <div className="p-4 sm:p-6 lg:p-8 flex-1">
              {children}
            </div>
            {/* Footer */}
            <footer className="border-t border-gray-200 dark:border-white/10 bg-white/60 dark:bg-black/20 backdrop-blur-sm px-4 sm:px-8 py-6 mt-auto shrink-0 transition-colors print:hidden">
              <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
                <p className="text-xs text-black dark:text-white font-black uppercase tracking-wider">
                  © 2026 <LeonEdLogoText />. {t("layout.footer.tagline")}
                </p>
                <div className="flex gap-6 text-xs text-black dark:text-white font-black">
                  <Link href="/privacy" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors uppercase tracking-wider">{t("layout.footer.privacy")}</Link>
                  <Link href="/support" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors uppercase tracking-wider">{t("layout.footer.support")}</Link>
                </div>
              </div>
            </footer>
          </main>
        </div>
      </div>
      {/* The browser tab shows the school's crest and name */}
      <SchoolTabBranding />
      {/* "What's new" pop-up introducing Messages; waits for any other pop-up to close first */}
      <WhatsNewMessaging />
    </div>
  );
}

