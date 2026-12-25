"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { schoolApi, resultApi, authApi, bursarApi, sessionApi, attendanceApi, teacherPortalApi, idCardApi } from "@/lib/api";
import { useUnreadMessages } from "./useUnreadMessages";
import { useSchoolBrand, useFestive } from "./useSchoolBrand";
import { loginPathAfterLogout } from "@/lib/auth-redirect";
import { useLanguage } from "@/components/LanguageProvider";
import { LeonEdLogoText } from "@/components/ui/LeonEdText";
import { Holly } from "@/components/festive/Festive";
import { 
  LayoutDashboard, 
  GraduationCap, 
  Users, 
  BookOpen, 
  Banknote, 
  Settings, 
  HelpCircle,
  LogOut,
  UserPlus,
  X,
  CalendarClock,
  School,
  ShieldCheck,
  CreditCard,
  ClipboardList,
  FileCheck,
  FileText,
  DollarSign,
  FolderKanban,
  CheckSquare,
  Calendar,
  Megaphone,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  ChevronsLeft,
  ChevronsRight,
  ChartColumn
} from "lucide-react";

const schoolNavigation = [
  { name: "Overview", key: "layout.nav.overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Student Registry", key: "layout.nav.student_registry", href: "/dashboard/students", icon: GraduationCap },
  { name: "Academic Flow", key: "layout.nav.academic_flow", href: "/dashboard/classes", icon: BookOpen },
  { name: "Financials", key: "layout.nav.financials", href: "/dashboard/finance", icon: Banknote },
  { name: "Staff Directory", key: "layout.nav.staff_directory", href: "/dashboard/faculty", icon: Users },
  { name: "Session Rollover", key: "layout.nav.session_rollover", href: "/dashboard/rollover", icon: CalendarClock },
  { name: "Reports Hub", key: "layout.nav.reports_hub", href: "/dashboard/reports", icon: FileText },
];

const adminNavigation = [
  { name: "Academic overview", key: "layout.nav.academic_overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Students", key: "layout.nav.students", href: "/dashboard/students", icon: GraduationCap },
  { name: "Classes", key: "layout.nav.classes", href: "/dashboard/classes", icon: BookOpen },
  { name: "Teachers", key: "layout.nav.teachers", href: "/dashboard/faculty", icon: Users },
  { name: "Support Staff", key: "layout.nav.support_staff", href: "/dashboard/staff", icon: UserPlus },
  { name: "Fee clearance", key: "layout.nav.fee_clearance", href: "/dashboard/finance", icon: DollarSign },
  { name: "Admin approval", key: "layout.nav.admin_approval", href: "/dashboard/approvals", icon: FileCheck },
  { name: "Reports Hub", key: "layout.nav.reports_hub", href: "/dashboard/reports", icon: FileText },
  { name: "Broadcast hub", key: "layout.nav.broadcast_hub", href: "/dashboard/communications", icon: Megaphone },
  { name: "Messages", key: "layout.nav.messages", href: "/dashboard/messages", icon: MessageSquare },
  { name: "ID Cards", key: "layout.nav.id_cards", href: "/dashboard/id-cards", icon: CreditCard },
];

const facultyNavigation = [
  { name: "Overview", key: "layout.nav.overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "My Classes", key: "layout.nav.my_classes", href: "/dashboard/faculty/classes", icon: FolderKanban },
  { name: "Revisions", key: "layout.nav.revisions", href: "/dashboard/faculty/revisions", icon: AlertCircle },
  { name: "Scheme of Work", key: "layout.nav.scheme_of_work", href: "/dashboard/faculty/scheme-of-work", icon: FileText },
  { name: "Messages", key: "layout.nav.messages", href: "/dashboard/messages", icon: MessageSquare },
];

const studentNavigation = [
  { name: "Dashboard", key: "layout.nav.dashboard", href: "/dashboard/student-portal", icon: LayoutDashboard },
  { name: "My Results", key: "layout.nav.my_results", href: "/dashboard/student-portal", icon: GraduationCap },
  { name: "Fee Clearance", key: "layout.nav.fee_clearance", href: "/dashboard/student-portal", icon: Banknote },
  { name: "Attendance", key: "layout.nav.attendance", href: "/dashboard/student-portal", icon: UserCheck },
  { name: "Messages", key: "layout.nav.messages", href: "/dashboard/messages", icon: MessageSquare },
];

const attendanceOfficerNavigation = [
  { name: "Scan Attendance", key: "layout.nav.scan_attendance", href: "/dashboard/scanner", icon: UserCheck },
  { name: "Messages", key: "layout.nav.messages", href: "/dashboard/messages", icon: MessageSquare },
];

const bursarNavigation = [
  { name: "Fee Approvals", key: "layout.nav.fee_approvals", href: "/dashboard/bursar", icon: DollarSign },
  { name: "Fee Structures", key: "layout.nav.fee_structures", href: "/dashboard/finance/setup", icon: Settings },
  { name: "Messages", key: "layout.nav.messages", href: "/dashboard/messages", icon: MessageSquare },
];

const superAdminNavigation = [
  { name: "Platform Overview", key: "layout.nav.platform_overview", href: "/super-admin", icon: ShieldCheck },
  { name: "Manage Schools", key: "layout.nav.manage_schools", href: "/super-admin/schools", icon: School },
  { name: "Global Users", key: "layout.nav.global_users", href: "/super-admin/users", icon: Users },
  { name: "ID Cards", key: "layout.nav.id_cards", href: "/super-admin/id-cards", icon: CreditCard },
  { name: "Payment Logs", key: "layout.nav.payment_logs", href: "/super-admin/payments", icon: Banknote },
  { name: "Website Visitors", key: "layout.nav.visitors", href: "/super-admin/visitors", icon: ChartColumn },
];

interface SidebarProps {
  onClose?: () => void;
  /** Desktop: show only icons, expanding over the page on hover */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export default function Sidebar({ onClose, collapsed = false, onToggleCollapsed }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLanguage();
  const [role, setRole] = useState<string | null>(null);
  const [demoRole, setDemoRole] = useState<string>("Admin");
  const [schoolName, setSchoolName] = useState<string>("LeonEd");
  const [logoUrl, setLogoUrl] = useState<string>("/logo.png");
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [pendingFeesCount, setPendingFeesCount] = useState<number>(0);
  const [pendingRevisionsCount, setPendingRevisionsCount] = useState<number>(0);
  const [unseenCardPaymentsCount, setUnseenCardPaymentsCount] = useState<number>(0);
  const unreadMessagesCount = useUnreadMessages();
  const brand = useSchoolBrand();
  const festive = useFestive();
  const schoolLine = brand?.motto || brand?.place || "";

  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    const fetchPendingCount = async () => {
      try {
        const stored = localStorage.getItem("leoned_user");
        if (!stored) return;
        const user = JSON.parse(stored);
        if (user.role?.toLowerCase() === "admin") {
          const res = await resultApi.getPendingApprovalsCount();
          const pCount = (res as any)?.count ?? (res as any)?.data?.count;
          if (typeof pCount === "number") {
            setPendingApprovalsCount(pCount);
          }
          
          const feesRes = await bursarApi.getPendingCount().catch(() => null);
          const fCount = (feesRes as any)?.count ?? (feesRes as any)?.data?.count;
          if (typeof fCount === "number") {
            setPendingFeesCount(fCount);
          }
        }

        // Super admin: ID card payments not looked at yet
        if (user.role?.toLowerCase() === "superadmin") {
          const orders = await idCardApi.getPaidOrders().catch(() => null);
          if (orders) setUnseenCardPaymentsCount(orders.unseen);
        }

        // Teachers: check for revision-requested classes
        const normalizedRole = user.role?.toLowerCase();
        if (normalizedRole === "teacher" || normalizedRole === "faculty") {
          try {
            const userId = user.id || user._id || user.teacher?.id || user.teacher?._id;
            let myFormClasses: any[] = [];
            try {
              const fcRes = await attendanceApi.getMyFormClasses();
              const unwrapped = Array.isArray(fcRes) ? fcRes : ((fcRes as any).data || (fcRes as any).items || (fcRes as any).classes || (fcRes as any).formClasses || []);
              myFormClasses = Array.isArray(unwrapped) ? unwrapped : [];
            } catch { }
            if (myFormClasses.length === 0) {
              try {
                const cRes = await teacherPortalApi.getClasses();
                const all = Array.isArray(cRes) ? cRes : ((cRes as any)?.data || (cRes as any)?.items || []);
                myFormClasses = all.filter((c: any) => c.formTeacherId === userId || c.formTeacher?.id === userId);
              } catch { }
            }
            if (myFormClasses.length === 0 && user?.teacher?.formClass) {
              const fcs = Array.isArray(user.teacher.formClass) ? user.teacher.formClass : [user.teacher.formClass];
              myFormClasses = fcs;
            }
            if (myFormClasses.length > 0) {
              const sessions = await sessionApi.getAll().catch(() => []);
              const activeSession = (Array.isArray(sessions) ? sessions : []).find((s: any) => s.isCurrent);
              const activeTerm = activeSession?.terms?.find((t: any) => t.isCurrent);
              if (activeTerm) {
                let revCount = 0;
                await Promise.all(myFormClasses.map(async (fc: any) => {
                  const cId = typeof fc === 'string' ? fc : (fc.id || fc.classId || fc._id);
                  try {
                    const cr = await resultApi.getClassResults(cId, activeTerm.id);
                    const rd = (cr as any)?.data || cr;
                    const st = String((cr as any)?.status || rd?.status || rd?.approvalStatus || "").trim().toLowerCase();
                    if (st === "revision requested" || st === "revision_requested") revCount++;
                  } catch { }
                }));
                setPendingRevisionsCount(revCount);
              }
            }
          } catch { }
        }
      } catch (err) {
        // Silently fail if endpoint fails or returns error
      }
    };

    fetchPendingCount();
    interval = setInterval(fetchPendingCount, 15000); // Poll every 15s
    
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    const clear = () => setUnseenCardPaymentsCount(0);
    window.addEventListener("leoned_card_payments_seen", clear);
    return () => window.removeEventListener("leoned_card_payments_seen", clear);
  }, []);

  useEffect(() => {
    const handleLogoUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.logoUrl) {
        setLogoUrl(customEvent.detail.logoUrl);
      }
    };
    window.addEventListener('leoned_logo_updated', handleLogoUpdate);
    return () => window.removeEventListener('leoned_logo_updated', handleLogoUpdate);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const userStr = localStorage.getItem("leoned_user");
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          const normalizedRole = user.role?.toLowerCase() || "";
          setRole(normalizedRole);
          if (normalizedRole !== "superadmin" && user.schoolName) {
            setSchoolName(user.schoolName);
          } else if (normalizedRole === "superadmin") {
            setSchoolName("Platform Admin");
          }
          
          const sId = user.schoolId || user.school?.id || user.school?._id;
          let bestLogo = user.logoUrl;
          if (sId) {
            const cachedSchoolLogo = localStorage.getItem(`leoned_logo_${sId}`);
            if (cachedSchoolLogo) bestLogo = cachedSchoolLogo;
          }
          if (bestLogo) {
            setLogoUrl(bestLogo);
          }
          
          if (sId && normalizedRole !== "superadmin") {
            schoolApi.getById(sId).then((school: any) => {
              let updated = false;
              if (school && school.logoUrl) {
                setLogoUrl(school.logoUrl);
                user.logoUrl = school.logoUrl;
                updated = true;
              }
              if (updated) {
                localStorage.setItem("leoned_user", JSON.stringify(user));
                localStorage.setItem(`leoned_logo_${sId}`, school.logoUrl);
              }
            }).catch(e => console.warn("Failed to fetch school details:", e));
          }
        } catch (e) {
          console.error("Failed to parse user from localStorage", e);
        }
      }
      
      // Auto resolve demo role from actual role to avoid demo artifacts
      const storedUser = localStorage.getItem("leoned_user");
      if (storedUser) {
        try {
          const user = JSON.parse(storedUser);
          const normalizedRole = user.role?.toLowerCase();
          if (normalizedRole === "teacher" || normalizedRole === "faculty") {
            setDemoRole("Faculty");
          } else if (normalizedRole === "student" || normalizedRole === "parent" || normalizedRole === "guardian") {
            setDemoRole("Student");
          } else if (normalizedRole === "bursar") {
            setDemoRole("Bursar");
          } else if (normalizedRole === "attendanceofficer") {
            setDemoRole("AttendanceOfficer");
          } else {
            setDemoRole(localStorage.getItem("leoned_demo_role") || "Admin");
          }
        } catch {}
      } else {
        setDemoRole(localStorage.getItem("leoned_demo_role") || "Admin");
      }
    }
  }, []);

  let navigation = schoolNavigation;
  if (role === "superadmin") {
    navigation = superAdminNavigation;
  } else {
    if (demoRole === "Admin" || demoRole === "School Admin") navigation = adminNavigation;
    else if (demoRole === "Faculty" || demoRole === "Teacher") navigation = facultyNavigation;
    else if (demoRole === "Student") navigation = studentNavigation;
    else if (demoRole === "Bursar") navigation = bursarNavigation;
    else if (demoRole === "AttendanceOfficer") navigation = attendanceOfficerNavigation;
  }

  const handleLogout = async () => {
    try { await authApi.logout(); } catch (err) {}
    localStorage.removeItem("leoned_token");
    localStorage.removeItem("leoned_refresh_token");
    localStorage.removeItem("leoned_user");
    
    // Clear theme from DOM so login page defaults to platform colors
    try {
      document.documentElement.classList.remove('theme-forest', 'theme-ocean', 'theme-sunset', 'theme-royal', 'font-sans', 'font-serif', 'font-mono');
      document.documentElement.style.removeProperty('--theme-primary');
      document.documentElement.style.removeProperty('--theme-secondary');
      document.documentElement.style.removeProperty('--theme-accent');
    } catch(e) {}
    
    router.push(loginPathAfterLogout());
  };

  // Collapsed (desktop only): an icon rail that expands over the page while hovered or focused
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setPeekSoon = (value: boolean, delay: number) => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(value), delay);
  };
  useEffect(() => () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
  }, []);
  const narrow = collapsed && !peek;
  // Classes that only apply on desktop while the rail is narrow
  const whenNarrow = (cls: string) => (narrow ? cls : "");

  const handleNavClick = () => {
    setPeekSoon(false, 0);
    onClose?.();
  };

  const badgeFor = (href: string): { count: number; tone: string } | null => {
    const red = "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]";
    if (href === "/dashboard/approvals" && pendingApprovalsCount > 0) return { count: pendingApprovalsCount, tone: `${red} animate-pulse` };
    if (href === "/dashboard/finance" && pendingFeesCount > 0) return { count: pendingFeesCount, tone: `${red} animate-pulse` };
    if (href === "/super-admin/id-cards" && unseenCardPaymentsCount > 0) return { count: unseenCardPaymentsCount, tone: `${red} animate-pulse` };
    if (href === "/dashboard/faculty/revisions" && pendingRevisionsCount > 0)
      return { count: pendingRevisionsCount, tone: "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.6)] animate-pulse" };
    if (href === "/dashboard/messages" && unreadMessagesCount > 0) return { count: unreadMessagesCount, tone: "bg-red-500" };
    return null;
  };

  const bottomLink = "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-white/80 hover:bg-white/5 hover:text-white transition-colors";

  return (
    // 100dvh is the visible screen height on phones; 100vh hides the bottom (Logout) behind the browser bar
    <div
      onMouseEnter={() => collapsed && setPeekSoon(true, 150)}
      onMouseLeave={() => collapsed && setPeekSoon(false, 250)}
      onFocus={() => collapsed && setPeekSoon(true, 0)}
      onBlur={(e) => collapsed && !e.currentTarget.contains(e.relatedTarget as Node | null) && setPeekSoon(false, 0)}
      className={`flex h-screen supports-[height:100dvh]:h-[100dvh] w-64 flex-col overflow-x-hidden bg-[#053d26] text-white shrink-0 transition-[width,box-shadow] duration-200 ease-out ${
        collapsed ? `lg:absolute lg:inset-y-0 lg:left-0 lg:z-50 ${narrow ? "lg:w-[72px]" : "lg:w-64 lg:shadow-2xl lg:shadow-black/30"}` : ""
      }`}
    >
      {/* Logo Area */}
      <div className={`flex h-20 items-center justify-between px-6 border-b border-white/10 ${whenNarrow("lg:px-0 lg:justify-center")}`}>
        <Link href={role === "superadmin" ? "/super-admin" : demoRole === "AttendanceOfficer" ? "/dashboard/scanner" : "/dashboard"} className="flex items-center gap-3" onClick={handleNavClick}>
          <div className="relative shrink-0">
            <div
              className={`relative bg-white overflow-hidden shrink-0 flex items-center justify-center border-2 border-white/10 shadow-sm ${
                schoolName === "LeonEd" ? `w-32 h-10 rounded-lg ${whenNarrow("lg:w-10 lg:rounded-full")}` : "w-10 h-10 rounded-full"
              }`}
            >
              <Image
                src={logoUrl || "/logo.png"}
                alt={t("layout.school_logo")}
                fill
                sizes="150px"
                className="object-contain p-1"
              />
            </div>
            {festive && <Holly className="absolute -top-3.5 -right-3.5 h-8 w-8 drop-shadow-sm" />}
          </div>
          <div className={`min-w-0 ${whenNarrow("lg:hidden")}`}>
            {schoolName !== "LeonEd" && (
              <h1 className="text-sm font-bold leading-tight tracking-tight max-w-[150px] line-clamp-2" title={schoolName}>
                {role === "superadmin" ? t("layout.platform_admin") : schoolName}
              </h1>
            )}
            {role !== "superadmin" && schoolName !== "LeonEd" && schoolLine && (
              <p className={`text-[11px] leading-tight text-white/70 mt-0.5 max-w-[150px] truncate ${brand?.motto ? "italic" : ""}`} title={schoolLine}>
                {schoolLine}
              </p>
            )}
            {role === "superadmin" ? (
              <p className="text-[10px] uppercase tracking-wider text-white/70 mt-0.5">
                {t("layout.super_admin")}
              </p>
            ) : null}
          </div>
        </Link>
        {/* Close button visible only on mobile */}
        <button
          onClick={onClose}
          className="lg:hidden text-white/70 hover:text-white transition-colors p-1"
          aria-label={t("layout.close_sidebar")}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav className={`flex-1 min-h-0 space-y-1 pl-4 pr-2 py-6 overflow-y-auto overflow-x-hidden [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/30 ${whenNarrow("lg:px-3")}`}>
        {navigation.map((item) => {
          const isActive = 
            pathname === item.href || 
            (item.href !== "/dashboard" && 
             item.href !== "/super-admin" && 
             pathname.startsWith(item.href + "/") && 
             !navigation.some(other => other.href.length > item.href.length && pathname.startsWith(other.href)));
          const badge = badgeFor(item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={handleNavClick}
              aria-label={narrow ? t(item.key) : undefined}
              title={narrow ? t(item.key) : undefined}
              className={`relative flex items-center gap-3 rounded-xl px-3 py-3 text-sm whitespace-nowrap transition-colors ${whenNarrow("lg:justify-center")} ${
                isActive 
                  ? "bg-white/15 text-white font-bold" 
                  : "text-white/80 font-medium hover:bg-white/5 hover:text-white"
              }`}
            >
              <item.icon className={`h-5 w-5 shrink-0 ${isActive ? "text-white" : "text-white/60"}`} />
              <span className={`flex-1 text-left ${whenNarrow("lg:hidden")}`}>
                {t(item.key)}
              </span>
              {badge && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${isActive && !narrow ? "bg-white text-[#053d26] shadow-none" : `${badge.tone} text-white`} ${whenNarrow(
                    "lg:absolute lg:top-1 lg:right-0.5 lg:px-1.5 lg:min-w-[18px] lg:text-center lg:leading-[14px] lg:animate-none"
                  )}`}
                >
                  {badge.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>


      {/* Super Admin CTA - Quick Invite */}
      {role === "superadmin" && (
        <div className={`px-4 pb-4 ${whenNarrow("lg:px-3")}`}>
          <Link
            href="/super-admin/schools"
            onClick={handleNavClick}
            aria-label={narrow ? t("layout.register_new_school") : undefined}
            title={narrow ? t("layout.register_new_school") : undefined}
            className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-[#b05e1c] text-white font-bold text-sm whitespace-nowrap hover:bg-[#965017] transition-colors shadow-sm"
          >
            <School className="h-5 w-5 shrink-0" />
            <span className={whenNarrow("lg:hidden")}>{t("layout.register_new_school")}</span>
          </Link>
        </div>
      )}

      {/* Bottom Navigation */}
      <div className={`border-t border-white/10 p-4 space-y-1 shrink-0 ${whenNarrow("lg:px-3")}`}>
        {role !== "student" && role !== "parent" && role !== "guardian" && demoRole !== "Student" && (
          <Link
            href={role === "superadmin" ? "/super-admin/settings" : "/dashboard/settings"}
            onClick={handleNavClick}
            aria-label={narrow ? t("layout.settings") : undefined}
            title={narrow ? t("layout.settings") : undefined}
            className={`${bottomLink} whitespace-nowrap ${whenNarrow("lg:justify-center")}`}
          >
            <Settings className="h-5 w-5 shrink-0 text-white/60" />
            <span className={whenNarrow("lg:hidden")}>{t("layout.settings")}</span>
          </Link>
        )}
        <Link
          href="/support"
          onClick={handleNavClick}
          aria-label={narrow ? t("layout.help_center") : undefined}
          title={narrow ? t("layout.help_center") : undefined}
          className={`${bottomLink} whitespace-nowrap ${whenNarrow("lg:justify-center")}`}
        >
          <HelpCircle className="h-5 w-5 shrink-0 text-white/60" />
          <span className={whenNarrow("lg:hidden")}>{t("layout.help_center")}</span>
        </Link>
        <button
          onClick={handleLogout}
          aria-label={narrow ? t("layout.logout") : undefined}
          title={narrow ? t("layout.logout") : undefined}
          className={`${bottomLink} w-full text-left whitespace-nowrap ${whenNarrow("lg:justify-center")}`}
        >
          <LogOut className="h-5 w-5 shrink-0 text-white/60" />
          <span className={whenNarrow("lg:hidden")}>{t("layout.logout")}</span>
        </button>
        {/* Desktop only: collapse to icons, or keep the sidebar open */}
        <button
          onClick={() => {
            setPeekSoon(false, 0);
            onToggleCollapsed?.();
          }}
          aria-label={collapsed ? t("layout.sidebar_expand") : t("layout.sidebar_collapse")}
          title={narrow ? t("layout.sidebar_expand") : undefined}
          className={`${bottomLink} hidden lg:flex w-full text-left whitespace-nowrap ${whenNarrow("lg:justify-center")}`}
        >
          {collapsed ? <ChevronsRight className="h-5 w-5 shrink-0 text-white/60" /> : <ChevronsLeft className="h-5 w-5 shrink-0 text-white/60" />}
          <span className={whenNarrow("lg:hidden")}>{collapsed ? t("layout.sidebar_expand") : t("layout.sidebar_collapse")}</span>
        </button>
        {/* The school's name leads; LeonEd steps back to a credit */}
        {role !== "superadmin" && schoolName !== "LeonEd" && (
          <p className={`px-3 pt-3 text-[11px] font-medium text-white/60 whitespace-nowrap ${whenNarrow("lg:hidden")}`}>
            {t("layout.powered_by")} <LeonEdLogoText onDark />
          </p>
        )}
      </div>
    </div>
  );
}
