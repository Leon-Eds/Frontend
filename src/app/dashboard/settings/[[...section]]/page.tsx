"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Settings, Bell, Lock, Palette, Globe, Building2, Save, Loader2, AlertCircle, CheckCircle2, X, Key, Download, Activity, Sun, Moon, RefreshCw, Check, CreditCard, Camera, Banknote, UserCircle, PenTool, Award, ListOrdered } from "lucide-react";
import { authApi, studentApi, schoolApi, paymentApi, uploadToCloudinary, teacherPortalApi } from "@/lib/api";
import { useLanguage, Language, languages, localeFor } from "@/components/LanguageProvider";
import SignaturePad from "@/components/shared/SignaturePad";

type SettingsSection = 'school' | 'profile' | 'notifications' | 'security' | 'appearance' | 'localization' | 'advanced' | 'billing' | 'financeSetup' | 'grading' | 'assessment' | null;

const THEMES = [
  { id: 'forest', label: 'Forest', colors: ['#053d26', '#047857', '#34d399'] },
  { id: 'ocean', label: 'Ocean', colors: ['#1e3a8a', '#2563eb', '#60a5fa'] },
  { id: 'sunset', label: 'Sunset', colors: ['#9a3412', '#ea580c', '#fb923c'] },
  { id: 'royal', label: 'Royal', colors: ['#4c1d95', '#7c3aed', '#c084fc'] },
  { id: 'crimson', label: 'Crimson', colors: ['#991b1b', '#b91c1c', '#f87171'] },
  { id: 'slate', label: 'Slate', colors: ['#334155', '#475569', '#94a3b8'] },
  { id: 'teal', label: 'Teal', colors: ['#115e59', '#0d9488', '#2dd4bf'] },
  { id: 'maroon', label: 'Maroon', colors: ['#7f1d1d', '#991b1b', '#fca5a5'] },
];

const FONTS = [
  { id: 'sans', label: 'Modern (Sans)', class: 'font-sans', apiName: 'Inter' },
  { id: 'serif', label: 'Classic (Serif)', class: 'font-serif', apiName: 'Merriweather' },
  { id: 'mono', label: 'Technical (Mono)', class: 'font-mono', apiName: 'Roboto Mono' },
];

export default function SettingsPage() {
  // The open section lives in the URL (/dashboard/settings/<section>) so each one is linkable
  const routeParams = useParams<{ section?: string[] }>();
  const router = useRouter();
  const sectionSlug = routeParams.section?.[0] ?? null;
  const setActiveSection = (section: SettingsSection) => {
    router.push(section ? `/dashboard/settings/${section}` : "/dashboard/settings");
  };
  const [userRole, setUserRole] = useState<string>("Admin");

  // School profile state
  const [schoolName, setSchoolName] = useState("");
  const [schoolAddress, setSchoolAddress] = useState("");
  const [schoolPhone, setSchoolPhone] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [schoolLogo, setSchoolLogo] = useState("");
  const [schoolLogoFile, setSchoolLogoFile] = useState<File | null>(null);
  const [signatureUrl, setSignatureUrl] = useState("");
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [schoolStampUrl, setSchoolStampUrl] = useState("");
  const [schoolStampFile, setSchoolStampFile] = useState<File | null>(null);
  const [principalName, setPrincipalName] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  // Set once the school record has loaded, so saving never overwrites saved values with blanks
  const [schoolLoaded, setSchoolLoaded] = useState(false);
  const [staffNumber, setStaffNumber] = useState("");
  // Attendance settings saved on the school (admin only)
  const [attendanceEmails, setAttendanceEmails] = useState(true);
  const [attendanceNotifyOn, setAttendanceNotifyOn] = useState<string[]>(["Present", "Absent", "Late"]);
  const [checkOutEnabled, setCheckOutEnabled] = useState(false);
  // Staff attendance rules: late check-ins (off by default), working days and the school's time zone
  const [staffLateEnabled, setStaffLateEnabled] = useState(false);
  const [staffLateAfter, setStaffLateAfter] = useState("08:00");
  const [staffWorkDays, setStaffWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schoolTimeZone, setSchoolTimeZone] = useState("Africa/Lagos");
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);
  const [isDownloadingCard, setIsDownloadingCard] = useState(false);

  // Security / change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPw, setIsChangingPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  // Appearance state
  const [darkMode, setDarkMode] = useState(false);
  const [theme, setTheme] = useState('forest');
  const [font, setFont] = useState('sans');

  // Localization state
  const { language, setLanguage, t } = useLanguage();
  const [timezone, setTimezone] = useState('GMT+1');
  const [dateFormat, setDateFormat] = useState('dd/mm/yyyy');

  // Advanced / Developer state
  const [apiKey, setApiKey] = useState("le_client_live_5893a7cd2b");
  const [apiSecret, setApiSecret] = useState("••••••••••••••••••••••••••••••••");
  const [isRotatingKeys, setIsRotatingKeys] = useState(false);
  const [diagnosticStatus, setDiagnosticStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [diagnosticLogs, setDiagnosticLogs] = useState<string[]>([]);
  const [studentsCount, setStudentsCount] = useState(0);

  // Billing state
  const [paymentPlans, setPaymentPlans] = useState<any[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [activePlan, setActivePlan] = useState<string>("Free");
  const [billingCycle, setBillingCycle] = useState<string>("monthly");
  const [isSubscribing, setIsSubscribing] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  // Load settings from localStorage & handle deep linking
  useEffect(() => {
    try {
      const user = localStorage.getItem('leoned_user');
      let parsedUser: any = null;
        if (user) {
          parsedUser = JSON.parse(user);
          setSchoolName(parsedUser.schoolName || "");
          if (parsedUser.logoUrl) setSchoolLogo(parsedUser.logoUrl);
          
          let activeRole = parsedUser.role || "Admin";
          if (activeRole === "Teacher" || activeRole === "Faculty") {
            if (parsedUser.signatureUrl) setSignatureUrl(parsedUser.signatureUrl);
            // The cached login data has no signature after a fresh login, so load the saved one
            teacherPortalApi.getProfile().then((profile: any) => {
              if (profile?.staffNumber) setStaffNumber(profile.staffNumber);
              if (!profile?.signatureUrl) return;
              setSignatureUrl(profile.signatureUrl);
              const cached = JSON.parse(localStorage.getItem('leoned_user') || '{}');
              localStorage.setItem('leoned_user', JSON.stringify({ ...cached, signatureUrl: profile.signatureUrl }));
            }).catch(() => {});
          } else {
            if (parsedUser.principalSignatureUrl) setSignatureUrl(parsedUser.principalSignatureUrl);
            if (parsedUser.schoolStampUrl) setSchoolStampUrl(parsedUser.schoolStampUrl);
            setPrincipalName(parsedUser.principalName || "");
          }

          if (parsedUser.subscriptionPlan) setActivePlan(parsedUser.subscriptionPlan);
        if (parsedUser.address || parsedUser.schoolAddress) setSchoolAddress(parsedUser.address || parsedUser.schoolAddress);
        if (parsedUser.phone || parsedUser.adminPhone) setSchoolPhone(parsedUser.phone || parsedUser.adminPhone);
        
        
        if (activeRole === "Teacher" || activeRole === "Faculty") {
          setUserRole("Faculty");
        } else if (activeRole?.toLowerCase() === "bursar") {
          setUserRole("Bursar");
        } else if (activeRole?.toLowerCase() === "attendanceofficer") {
          setUserRole("AttendanceOfficer");
        } else if (activeRole === "Student" || activeRole === "student" || activeRole === "parent" || activeRole === "guardian") {
          setUserRole("Student");
          window.location.href = "/dashboard/student-portal";
          return;
        } else {
          setUserRole(localStorage.getItem('leoned_demo_role') || "Admin");
        }
      } else {
        setUserRole(localStorage.getItem('leoned_demo_role') || "Admin");
      }

      // Load appearance settings
      const isDark = localStorage.getItem('leoned_dark_mode') === 'true';
      setDarkMode(isDark);
      const sId = parsedUser?.schoolId || parsedUser?.SchoolId || '';
      const activeTheme = (sId ? localStorage.getItem(`leoned_theme_${sId}`) : null) || '#053d26';
      setTheme(activeTheme);
      const activeFont = (sId ? localStorage.getItem(`leoned_font_${sId}`) : null) || 'sans';
      setFont(activeFont);

      // Load localization settings
      const savedTimezone = localStorage.getItem('leoned_timezone') || 'GMT+1';
      setTimezone(savedTimezone);
      const savedFormat = localStorage.getItem('leoned_date_format') || 'dd/mm/yyyy';
      setDateFormat(savedFormat);

      // Load mock key rotation
      const savedKey = localStorage.getItem('leoned_api_key');
      if (savedKey) setApiKey(savedKey);

      // Fetch students count for export payload (Admin only)
      if (parsedUser?.role === 'SchoolAdmin' || !parsedUser?.role || parsedUser?.role === 'Admin') {
        studentApi.count().then(setStudentsCount).catch(() => {});
      }

      // Redirect legacy ?section= links to the section's own URL
      const params = new URLSearchParams(window.location.search);
      const section = params.get("section");
      if (section && ['school', 'profile', 'notifications', 'security', 'appearance', 'localization', 'advanced', 'billing'].includes(section)) {
        router.replace(`/dashboard/settings/${section}`);
      }

      // Fetch payment plans for billing section
      if (parsedUser?.role === 'SchoolAdmin' || !parsedUser?.role || parsedUser?.role === 'Admin') {
        schoolApi.getPlans().then(plansData => {
          setPaymentPlans((plansData as any)?.data || plansData || []);
        }).catch(() => {});

        // Fetch latest school profile to get address and phone
        const sId = parsedUser?.schoolId || parsedUser?.SchoolId || parsedUser?.id;
        if (sId) {
          schoolApi.getById(sId).then((school: any) => {
            if (school?.address) setSchoolAddress(school.address);
            if (school?.contactPhone || school?.phone) setSchoolPhone(school.contactPhone || school.phone);
            if (school?.name) setSchoolName(school.name);
            if (school?.bankAccountName) setBankAccountName(school.bankAccountName);
            if (school?.bankName) setBankName(school.bankName);
            if (school?.bankAccountNumber) setBankAccountNumber(school.bankAccountNumber);
            if (school?.schoolStampUrl) setSchoolStampUrl(school.schoolStampUrl);
            if (school?.logoUrl) setSchoolLogo(school.logoUrl);
            if (school?.principalName) setPrincipalName(school.principalName);
            if (school?.principalSignatureUrl) setSignatureUrl(school.principalSignatureUrl);
            const attendanceSettings = school?.notificationSettings?.attendance;
            if (attendanceSettings) {
              setAttendanceEmails(attendanceSettings.enabled ?? true);
              if (Array.isArray(attendanceSettings.notifyOn)) setAttendanceNotifyOn(attendanceSettings.notifyOn);
            }
            setCheckOutEnabled(Boolean(school?.attendanceCheckOutEnabled));
            setStaffLateEnabled(Boolean(school?.staffLateEnabled));
            if (school?.staffLateAfter) setStaffLateAfter(school.staffLateAfter);
            if (Array.isArray(school?.staffWorkDays)) setStaffWorkDays(school.staffWorkDays);
            if (school?.timeZone) setSchoolTimeZone(school.timeZone);
            setSchoolLoaded(true);
            
            // Attempt to load theme and font if they are coming from the backend directly
            if (school?.schoolTheme) {
              if (school.schoolTheme.font) {
                const matchedFont = FONTS.find(f => f.apiName === school.schoolTheme.font || f.class.includes(school.schoolTheme.font));
                if (matchedFont) setFont(matchedFont.id);
              }
              if (school.schoolTheme.primaryColor) {
                setTheme(school.schoolTheme.primaryColor);
                document.documentElement.style.setProperty('--theme-primary', school.schoolTheme.primaryColor);
                document.documentElement.style.setProperty('--theme-secondary', school.schoolTheme.primaryColor);
              }
            }
          }).catch(() => {});
        }
      }
    } catch { /* ignore */ }
  }, []);

  const handleChangePassword = async () => {
    setPwError("");
    setPwSuccess("");
    if (!currentPassword || !newPassword) {
      setPwError(t("set.pw_both"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t("set.pw_mismatch"));
      return;
    }
    if (newPassword.length < 6) {
      setPwError(t("set.pw_len"));
      return;
    }
    setIsChangingPw(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setPwSuccess(t("set.pw_changed"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast({ message: t("set.pw_updated"), type: "success" });
    } catch (err) {
      setPwError(err instanceof Error ? err.message : t("set.pw_failed"));
    } finally {
      setIsChangingPw(false);
    }
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setToast({ message: t("set.img_2mb"), type: "error" });
        return;
      }
      setSignatureFile(file);
      const url = URL.createObjectURL(file);
      setSignatureUrl(url);
    }
  };

  const handleSaveSignature = (dataUrl: string) => {
    const arr = dataUrl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) return;
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    const file = new File([u8arr], "signature.png", { type: mime });
    setSignatureFile(file);
    setSignatureUrl(dataUrl);
    setShowSignatureModal(false);
  };

  const handleSaveSchoolProfile = async () => {
    // The school phone is printed on student ID cards as the return contact
    if ((userRole === "Admin" || userRole === "SuperAdmin") && !schoolPhone.trim()) {
      setToast({ message: t("set.phone_req"), type: "error" });
      return;
    }
    if ((userRole === "Admin" || userRole === "SuperAdmin") && !schoolLoaded) {
      setToast({ message: t("set.not_loaded"), type: "error" });
      return;
    }
    setIsSavingProfile(true);
    try {
      let finalLogoUrl = schoolLogo;
      let finalSignatureUrl = signatureUrl;
      
      if (schoolLogoFile) {
        setToast({ message: t("set.up_logo"), type: "success" });
        finalLogoUrl = await uploadToCloudinary(schoolLogoFile);
        setSchoolLogo(finalLogoUrl);
        setSchoolLogoFile(null);
      }
      
      if (signatureFile) {
        setToast({ message: t("set.up_sig"), type: "success" });
        finalSignatureUrl = await uploadToCloudinary(signatureFile);
        setSignatureUrl(finalSignatureUrl);
        setSignatureFile(null);
      }

      let finalStampUrl = schoolStampUrl;
      if (schoolStampFile) {
        setToast({ message: t("set.up_stamp"), type: "success" });
        finalStampUrl = await uploadToCloudinary(schoolStampFile);
        setSchoolStampUrl(finalStampUrl);
        setSchoolStampFile(null);
      }

      const user = localStorage.getItem('leoned_user');
      if (user) {
        const parsed = JSON.parse(user);
        
        if (userRole === "Admin" || userRole === "SuperAdmin") {
          parsed.schoolName = schoolName;
          parsed.logoUrl = finalLogoUrl;
          parsed.principalName = principalName;
          parsed.principalSignatureUrl = finalSignatureUrl;
          parsed.schoolStampUrl = finalStampUrl;
          localStorage.setItem('leoned_user', JSON.stringify(parsed));
          
          if (parsed.schoolId || parsed.SchoolId) {
            const sId = parsed.schoolId || parsed.SchoolId;
            await schoolApi.update(sId, { 
              name: schoolName, address: schoolAddress, contactPhone: schoolPhone, logoUrl: finalLogoUrl, bankAccountName, bankName, bankAccountNumber,
              principalName, principalSignatureUrl: finalSignatureUrl, schoolStampUrl: finalStampUrl
            });
            localStorage.setItem(`leoned_logo_${sId}`, finalLogoUrl);
            window.dispatchEvent(new CustomEvent('leoned_logo_updated', { detail: { logoUrl: finalLogoUrl } }));
          }
        } else if (userRole === "Faculty" && finalSignatureUrl) {
          // Teacher saving profile; skipped when there is no signature so a saved one is never blanked
          parsed.signatureUrl = finalSignatureUrl;
          localStorage.setItem('leoned_user', JSON.stringify(parsed));
          await teacherPortalApi.updateSignature(finalSignatureUrl);
        }
      }
      setToast({ message: t("set.profile_ok"), type: "success" });
    } catch (err) {
      console.error(err);
      setToast({ message: t("set.profile_failed"), type: "error" });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setToast({ message: t("set.img_2mb"), type: "error" });
        return;
      }
      setSchoolLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSchoolLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStampUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setToast({ message: t("set.img_2mb"), type: "error" });
        return;
      }
      setSchoolStampFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSchoolStampUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleToggleDarkMode = (checked: boolean) => {
    setDarkMode(checked);
    try {
      localStorage.setItem('leoned_dark_mode', String(checked));
      if (checked) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (_) {}
    setToast({ message: t(checked ? "set.dark_on" : "set.dark_off"), type: 'success' });
  };

  const handleThemeChangeLocal = (newTheme: string) => {
    setTheme(newTheme);
    document.documentElement.style.setProperty('--theme-primary', newTheme);
    document.documentElement.style.setProperty('--theme-secondary', newTheme);
  };

  const handleThemeChange = async (newTheme: string) => {
    setTheme(newTheme);
    try {
      // Only store theme under school-specific key so it doesn't leak to other schools or public pages
      const userStr = localStorage.getItem('leoned_user');
      let sId = '';
      if (userStr) {
        const user = JSON.parse(userStr);
        sId = user.schoolId || user.SchoolId || '';
        if (sId) {
          localStorage.setItem(`leoned_theme_${sId}`, newTheme);
        }
      }

      document.documentElement.classList.remove('theme-forest', 'theme-ocean', 'theme-sunset', 'theme-royal');
      
      // Update custom theme variable globally
      document.documentElement.style.setProperty('--theme-primary', newTheme);
      document.documentElement.style.setProperty('--theme-secondary', newTheme);
      
      if (sId) {
        const selectedFontObj = FONTS.find(f => f.id === font) || FONTS[0];
        const payload = { 
          schoolTheme: {
            primaryColor: newTheme,
            secondaryColor: newTheme,
            accentColor: newTheme,
            font: selectedFontObj.apiName
          }
        };
        await schoolApi.update(sId, payload).catch((e) => {
          console.error("[DEBUG] Theme update failed:", e);
        });
      }
    } catch (_) {}
    setToast({ message: t("set.theme_ok", { name: newTheme.toUpperCase() }), type: 'success' });
  };

  const handleFontChange = async (newFont: string) => {
    setFont(newFont);
    try {
      const userStr = localStorage.getItem('leoned_user');
      let sId = '';
      if (userStr) {
        const user = JSON.parse(userStr);
        sId = user.schoolId || user.SchoolId || '';
        if (sId) {
          localStorage.setItem(`leoned_font_${sId}`, newFont);
        }
      }

      document.documentElement.classList.remove('font-sans', 'font-serif', 'font-mono');
      document.documentElement.classList.add(`font-${newFont}`);

      if (sId) {
        const selectedFontObj = FONTS.find(f => f.id === newFont) || FONTS[0];
        const payload = { 
          schoolTheme: {
            primaryColor: theme,
            secondaryColor: theme,
            accentColor: theme,
            font: selectedFontObj.apiName
          }
        };
        await schoolApi.update(sId, payload).catch((e) => {
          console.error("[DEBUG] Font update failed:", e);
        });
      }
    } catch (_) {}
    setToast({ message: t("set.font_ok", { name: newFont.toUpperCase() }), type: 'success' });
  };

  const handleSaveLocalization = () => {
    try {
      localStorage.setItem('leoned_timezone', timezone);
      localStorage.setItem('leoned_date_format', dateFormat);
    } catch (_) {}
    setToast({ message: t("set.loc_ok"), type: "success" });
  };

  const handleRotateApiKeys = async () => {
    setIsRotatingKeys(true);
    // Simulate API roundtrip
    await new Promise(resolve => setTimeout(resolve, 1500));
    const randomHex = Array.from({length: 10}, () => Math.floor(Math.random()*16).toString(16)).join('');
    const newKey = `le_client_live_${randomHex}`;
    setApiKey(newKey);
    try {
      localStorage.setItem('leoned_api_key', newKey);
    } catch (_) {}
    setIsRotatingKeys(false);
    setToast({ message: "API credentials successfully rotated", type: "success" });
  };

  const handleExportData = () => {
    try {
      const exportData = {
        schoolName: schoolName || "LeonEd School",
        exportedAt: new Date().toISOString(),
        version: "1.0.0",
        studentsCount: studentsCount,
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `leoned_export_${Date.now()}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setToast({ message: t("set.export_ok"), type: "success" });
    } catch (_) {
      setToast({ message: t("set.export_failed"), type: "error" });
    }
  };

  const handleRunDiagnostics = async () => {
    setDiagnosticStatus('running');
    setDiagnosticLogs([]);
    const logs = [
      t("set.diag1"),
      t("set.diag2"),
      t("set.diag3"),
      t("set.diag4"),
      t("set.diag5"),
      t("set.diag6")
    ];
    for (let i = 0; i < logs.length; i++) {
      await new Promise(resolve => setTimeout(resolve, 400));
      setDiagnosticLogs(prev => [...prev, logs[i]]);
    }
    setDiagnosticStatus('success');
  };

  const handleSubscribe = async () => {
    if (!selectedPlanId) {
      setToast({ message: t("set.plan_req"), type: "error" });
      return;
    }
    setIsSubscribing(true);
    try {
      const callbackUrl = `${window.location.origin}/payment/callback`;
      const res = await paymentApi.subscribe(selectedPlanId, callbackUrl);
      if ((res as any)?.authorizationUrl || (res as any)?.authorization_url) {
        window.location.href = (res as any).authorizationUrl || (res as any).authorization_url;
      } else {
        setToast({ message: t("set.sub_ok"), type: "success" });
      }
    } catch (err) {
      setToast({ message: t("set.sub_failed"), type: "error" });
    } finally {
      setIsSubscribing(false);
    }
  };

  const allSections = [
    { id: 'school' as const, icon: Building2, title: t('set.sec.school'), description: t('set.sec.school_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
    { id: 'profile' as const, icon: UserCircle, title: t('set.sec.profile'), description: t('set.sec.profile_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
    { id: 'billing' as const, icon: CreditCard, title: t('layout.nav.billing_plans'), description: t('set.sec.billing_d'), color: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-900/20' },
    { id: 'financeSetup' as const, href: '/dashboard/finance/setup', icon: Banknote, title: t('set.sec.finance'), description: t('set.sec.finance_d'), color: 'bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-teal-900/20' },
    { id: 'grading' as const, href: '/dashboard/grading', icon: Award, title: t('set.sec.grading'), description: t('set.sec.grading_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
    { id: 'assessment' as const, href: '/dashboard/assessment', icon: ListOrdered, title: t('set.sec.assessment'), description: t('set.sec.assessment_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
    { id: 'notifications' as const, icon: Bell, title: t('layout.notif.title'), description: t('set.sec.notifications_d'), color: 'bg-gradient-to-br from-amber-500 to-[#b05e1c] text-white shadow-lg shadow-orange-900/20' },
    { id: 'security' as const, icon: Lock, title: t('set.sec.security'), description: t('set.sec.security_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
    { id: 'appearance' as const, icon: Palette, title: t('set.sec.appearance'), description: t('set.sec.appearance_d'), color: 'bg-gradient-to-br from-amber-500 to-[#b05e1c] text-white shadow-lg shadow-orange-900/20' },
    { id: 'localization' as const, icon: Globe, title: t('set.sec.localization'), description: t('set.sec.localization_d'), color: 'bg-gradient-to-br from-[#0a6642] to-[#053d26] text-white shadow-lg shadow-green-900/20' },
  ];

  const sections = userRole === "Student"
    ? allSections.filter(s => ['profile', 'notifications'].includes(s.id))
    : (userRole === "Faculty" || userRole === "Bursar" || userRole === "AttendanceOfficer")
    ? allSections.filter(s => ['profile', 'security', 'notifications'].includes(s.id))
    : allSections.filter(s => s.id !== 'profile'); // Admin sees school instead of profile

  // Only open sections this role can see; unknown or disallowed slugs show the settings grid
  const isAdminView = userRole !== "Student" && userRole !== "Faculty" && userRole !== "Bursar" && userRole !== "AttendanceOfficer";
  const activeSection: SettingsSection =
    sectionSlug && (sections.some(s => s.id === sectionSlug && !(s as any).href) || (sectionSlug === 'advanced' && isAdminView))
      ? (sectionSlug as SettingsSection)
      : null;

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-10">
      {activeSection === null ? (
        <>
          {/* Header */}
          <div className="max-w-3xl mb-10">
            <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#053d26] to-[#b05e1c] dark:from-green-400 dark:to-orange-400 mb-4 tracking-tight">
              {t("set.title")}
            </h1>
            <p className="text-gray-500 dark:text-gray-400 text-base leading-relaxed max-w-2xl">
              {t("set.subtitle")}
            </p>
          </div>

          {/* Settings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {sections.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  onClick={() => {
                    if ((section as any).href) {
                      window.location.href = (section as any).href;
                    } else {
                      setActiveSection(section.id as SettingsSection);
                    }
                  }}
                  className="relative isolate overflow-hidden bg-white/80 dark:bg-white/5 backdrop-blur-md rounded-[2.5rem] p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-none border border-white dark:border-white/10 hover:border-[#053d26]/10 dark:hover:border-white/20 text-left transition-all duration-300 ease-out group hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] hover:-translate-y-1 cursor-pointer flex flex-col h-full"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-gray-50 to-white dark:from-white/10 dark:to-transparent rounded-bl-full pointer-events-none transition-transform duration-500 group-hover:scale-110" />
                  <div className="relative z-10 flex flex-col h-full pointer-events-none">
                    <div className={`h-14 w-14 rounded-2xl ${section.color} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 ease-out`}>
                      <Icon className="h-7 w-7" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-3 group-hover:text-[#053d26] dark:group-hover:text-green-400 transition-colors">{section.title}</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed flex-grow">{section.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="space-y-6">
          {/* Breadcrumbs / Back button */}
          <div>
            <button
              onClick={() => setActiveSection(null)}
              className="inline-flex items-center gap-2 text-sm font-bold text-[#053d26] hover:text-[#042c1b] transition-colors cursor-pointer"
            >
              &larr; {t("set.back")}
            </button>
          </div>

          {/* Active Section Panel */}
          {activeSection === 'school' && (
            <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
              <div className="flex justify-between items-center mb-8">
                <h2 className="text-2xl font-bold text-gray-900">{t("set.sec.school")}</h2>
                <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("layout.school_logo")}</label>
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden border border-gray-200">
                  {schoolLogo ? (
                    <img src={schoolLogo} alt={t("layout.school_logo")} className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-8 w-8 text-gray-400" />
                  )}
                </div>
                <div className="flex-1">
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-bold text-sm cursor-pointer transition-colors">
                    <Camera className="h-4 w-4" />
                    {t("set.upload_photo")}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleLogoUpload}
                    />
                  </label>
                  <p className="text-xs text-gray-500 mt-2">{t("set.logo_hint")}</p>
                </div>
              </div>
            </div>
            
            {(userRole === "Admin" || userRole === "SuperAdmin") && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.principal")}</label>
                <input
                  value={principalName}
                  onChange={e => setPrincipalName(e.target.value)}
                  placeholder={t("set.principal_ph")}
                  className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
                />
              </div>
            )}

            {(userRole === "Admin" || userRole === "SuperAdmin") && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                  {t("set.principal_sig")}
                </label>
                <div className="flex items-center gap-4">
                  <div className="h-16 w-32 bg-gray-50 flex items-center justify-center overflow-hidden border border-gray-200 rounded-lg">
                    {signatureUrl ? (
                      <img src={signatureUrl} alt={t("set.sig_alt")} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-xs text-gray-400">{t("set.no_sig")}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <button 
                      onClick={() => setShowSignatureModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-bold text-sm transition-colors"
                    >
                      <PenTool className="h-4 w-4" />
                      {t("set.draw_sig")}
                    </button>
                    <p className="text-xs text-gray-500 mt-2">{t("set.sig_hint")}</p>
                  </div>
                </div>
              </div>
            )}

            {(userRole === "Admin" || userRole === "SuperAdmin") && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("rc.stamp_alt")}</label>
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 rounded-full bg-gray-50 flex items-center justify-center overflow-hidden border border-gray-200">
                    {schoolStampUrl ? (
                      <img src={schoolStampUrl} alt={t("rc.stamp_alt")} className="h-full w-full object-cover mix-blend-multiply" />
                    ) : (
                      <span className="text-xs text-gray-400">{t("set.no_stamp")}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-bold text-sm cursor-pointer transition-colors">
                      <Camera className="h-4 w-4" />
                      {t("set.upload_stamp")}
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleStampUpload}
                      />
                    </label>
                    <p className="text-xs text-gray-500 mt-2">{t("set.stamp_hint")}</p>
                  </div>
                </div>
              </div>
            )}
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.school_name")}</label>
              <input
                value={schoolName}
                onChange={e => setSchoolName(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.address")}</label>
              <input
                value={schoolAddress}
                onChange={e => setSchoolAddress(e.target.value)}
                placeholder={t("set.address_ph")}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("fac.phone")} <span className="text-red-500">*</span></label>
              <input
                required
                value={schoolPhone}
                onChange={e => setSchoolPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.account_name")}</label>
              <input
                value={bankAccountName}
                onChange={e => setBankAccountName(e.target.value)}
                placeholder={t("set.account_name_ph")}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.bank")}</label>
              <input
                value={bankName}
                onChange={e => setBankName(e.target.value)}
                placeholder={t("set.bank_ph")}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.account_no")}</label>
              <input
                value={bankAccountNumber}
                onChange={e => setBankAccountNumber(e.target.value)}
                placeholder={t("set.account_no_ph")}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-8">
            <button onClick={() => setActiveSection(null)} className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 transition-colors">{t("common.cancel")}</button>
            <button onClick={handleSaveSchoolProfile} disabled={isSavingProfile} className="px-5 py-2.5 rounded-xl bg-[#053d26] hover:bg-[#042c1b] text-white font-bold flex items-center gap-2 transition-colors">
              {isSavingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {t("common.save_changes")}
            </button>
          </div>
        </div>
      )}

      {activeSection === 'profile' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.sec.profile")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"><X className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl">
            {userRole === "Faculty" && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                  {t("set.my_sig")}
                </label>
                <div className="flex items-center gap-4">
                  <div className="h-16 w-32 bg-gray-50 flex items-center justify-center overflow-hidden border border-gray-200 rounded-lg">
                    {signatureUrl ? (
                      <img src={signatureUrl} alt={t("set.sig_alt")} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-xs text-gray-400">{t("set.no_sig")}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <button 
                      onClick={() => setShowSignatureModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-bold text-sm transition-colors"
                    >
                      <PenTool className="h-4 w-4" />
                      {t("set.draw_sig")}
                    </button>
                    <p className="text-xs text-gray-500 mt-2">{t("set.sig_hint")}</p>
                  </div>
                </div>
              </div>
            )}
            
            {userRole === "Faculty" && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
                  {t("set.my_id")}
                </label>
                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="flex-1 min-w-[10rem]">
                    <p className="text-xs text-gray-500">{t("fac.staff_id")}</p>
                    <p className="font-bold text-gray-900">{staffNumber || t("set.staff_id_pending")}</p>
                  </div>
                  <button
                    onClick={async () => {
                      setIsDownloadingCard(true);
                      try {
                        const blob = await teacherPortalApi.downloadMyIdCardPdf();
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `Staff-ID-${staffNumber || 'card'}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        window.URL.revokeObjectURL(url);
                        if (!staffNumber) {
                          teacherPortalApi.getProfile().then((p: any) => p?.staffNumber && setStaffNumber(p.staffNumber)).catch(() => {});
                        }
                      } catch (err) {
                        setToast({ message: err instanceof Error ? err.message : t("fac.id_failed"), type: "error" });
                      } finally {
                        setIsDownloadingCard(false);
                      }
                    }}
                    disabled={isDownloadingCard}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#053d26] hover:bg-[#042c1b] text-white rounded-xl font-bold text-sm transition-colors disabled:opacity-60"
                  >
                    {isDownloadingCard ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                    {t("set.download_id")}
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 mt-8 md:col-span-2">
              <button onClick={() => setActiveSection(null)} className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 transition-colors">{t("common.cancel")}</button>
              <button onClick={handleSaveSchoolProfile} disabled={isSavingProfile} className="px-5 py-2.5 rounded-xl bg-[#053d26] hover:bg-[#042c1b] text-white font-bold flex items-center gap-2 transition-colors">
                {isSavingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {t("set.save_profile")}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'billing' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.billing_title")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"><X className="h-5 w-5" /></button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-gray-900">{t("set.select_plan")}</h3>
              <div className="space-y-4">
                {paymentPlans.length > 0 ? paymentPlans.map((plan) => (
                  <label key={plan.id} className={`flex items-start gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    selectedPlanId === plan.id ? 'border-[#053d26] bg-green-50/30' : 'border-gray-100 bg-white hover:border-gray-200'
                  }`}>
                    <input
                      type="radio"
                      name="plan"
                      value={plan.id}
                      checked={selectedPlanId === plan.id}
                      onChange={() => setSelectedPlanId(plan.id)}
                      className="mt-1 h-5 w-5 text-[#053d26] focus:ring-[#053d26] accent-[#053d26]"
                    />
                    <div className="flex-1">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-bold text-gray-900">{plan.name}</span>
                        <span className="font-bold text-[#053d26]">₦{(plan.amount ?? plan.price ?? 0).toString().replace('$', '').replace('₦', '')}/{plan.billingCycle === 'annual' ? t("set.per_yr") : t("set.per_mo")}</span>
                      </div>
                      <p className="text-xs text-gray-500 mb-2">{t("set.plan_limits", { s: plan.maxStudents || plan.studentLimit || t("set.unlimited"), t: plan.maxTeachers || plan.teacherLimit || t("set.unlimited") })}</p>
                      <div className="flex flex-wrap gap-2">
                        {(plan.features || []).slice(0, 3).map((f: string, i: number) => (
                          <span key={i} className="text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50 px-2 py-1 rounded-md">{f}</span>
                        ))}
                      </div>
                    </div>
                  </label>
                )) : (
                  <p className="text-sm text-gray-500 italic p-4 bg-gray-50 rounded-xl">{t("set.no_plans")}</p>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <h3 className="text-lg font-bold text-gray-900">{t("set.cycle")}</h3>
              <div className="space-y-4">
                <label className={`flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                  billingCycle === 'monthly' ? 'border-[#053d26] bg-green-50/30' : 'border-gray-100 bg-white hover:border-gray-200'
                }`}>
                  <input
                    type="radio"
                    name="billingCycle"
                    value="monthly"
                    checked={billingCycle === 'monthly'}
                    onChange={() => setBillingCycle('monthly')}
                    className="h-5 w-5 text-[#053d26] focus:ring-[#053d26] accent-[#053d26]"
                  />
                  <div>
                    <span className="font-bold text-gray-900 block">{t("set.monthly")}</span>
                    <span className="text-xs text-gray-500 block mt-0.5">{t("set.monthly_d")}</span>
                  </div>
                </label>
                <label className={`flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                  billingCycle === 'annual' ? 'border-[#053d26] bg-green-50/30' : 'border-gray-100 bg-white hover:border-gray-200'
                }`}>
                  <input
                    type="radio"
                    name="billingCycle"
                    value="annual"
                    checked={billingCycle === 'annual'}
                    onChange={() => setBillingCycle('annual')}
                    className="h-5 w-5 text-[#053d26] focus:ring-[#053d26] accent-[#053d26]"
                  />
                  <div className="flex-1 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-gray-900 block">{t("set.annual")}</span>
                      <span className="text-xs text-gray-500 block mt-0.5">{t("set.annual_d")}</span>
                    </div>
                    <span className="bg-green-100 text-[#053d26] text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md">{t("set.save20")}</span>
                  </div>
                </label>
              </div>

              <div className="pt-6 border-t border-gray-100">
                <button
                  onClick={handleSubscribe}
                  disabled={
                    !selectedPlanId || 
                    isSubscribing || 
                    paymentPlans.find(p => p.id === selectedPlanId)?.name?.toLowerCase() === 'free' ||
                    paymentPlans.find(p => p.id === selectedPlanId)?.name?.toLowerCase() === activePlan?.toLowerCase()
                  }
                  className="w-full flex justify-center items-center gap-2 px-6 py-4 rounded-xl bg-[#053d26] text-white font-bold hover:bg-[#042c1b] transition-colors disabled:opacity-50"
                >
                  {isSubscribing ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
                  {isSubscribing 
                    ? t("set.checkout") 
                    : paymentPlans.find(p => p.id === selectedPlanId)?.name?.toLowerCase() === 'free' 
                      ? t("set.free_default") 
                      : paymentPlans.find(p => p.id === selectedPlanId)?.name?.toLowerCase() === activePlan?.toLowerCase() 
                        ? t("set.current_plan") 
                        : t("set.proceed")
                  }
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'security' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.change_pw")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1"><X className="h-5 w-5" /></button>
          </div>

          {pwError && (
            <div className="bg-red-50 text-red-700 rounded-2xl p-4 mb-6 text-sm flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" /> {pwError}
            </div>
          )}
          {pwSuccess && (
            <div className="bg-green-50 text-[#053d26] rounded-2xl p-4 mb-6 text-sm flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" /> {pwSuccess}
            </div>
          )}

          <div className="space-y-5 max-w-md">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.current_pw")}</label>
              <input
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("stu.new_pw")}</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.confirm_new")}</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors"
              />
            </div>
          </div>
          <div className="flex justify-end mt-8">
            <button
              onClick={handleChangePassword}
              disabled={isChangingPw}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] transition-colors disabled:opacity-50"
            >
              {isChangingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              {isChangingPw ? t("common.updating") : t("set.update_pw")}
            </button>
          </div>
        </div>
      )}

      {activeSection === 'notifications' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("layout.notif.prefs")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1"><X className="h-5 w-5" /></button>
          </div>
          {isAdminView && (
            <div className="max-w-xl mb-8 rounded-2xl border border-gray-200 p-5 space-y-4">
              <div>
                <h3 className="font-bold text-gray-900">{t("layout.nav.attendance")}</h3>
                <p className="text-xs text-gray-500 mt-1">{t("set.att_d")}</p>
              </div>
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">{t("set.email_parents")}</h4>
                  <p className="text-xs text-gray-500 mt-1">{t("set.email_parents_d")}</p>
                </div>
                <input type="checkbox" checked={attendanceEmails} onChange={(e) => setAttendanceEmails(e.target.checked)} className="h-5 w-5 accent-[#053d26]" />
              </label>
              {attendanceEmails && (
                <div className="flex flex-wrap gap-2 pl-1">
                  {["Present", "Late", "Absent"].map(status => (
                    <label key={status} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 text-sm font-medium text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={attendanceNotifyOn.includes(status)}
                        onChange={(e) => setAttendanceNotifyOn(prev => e.target.checked ? [...prev, status] : prev.filter(s => s !== status))}
                        className="accent-[#053d26]"
                      />
                      {status}
                    </label>
                  ))}
                </div>
              )}
              <label className="flex items-center justify-between gap-4 cursor-pointer border-t border-gray-100 pt-4">
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">{t("set.checkinout")}</h4>
                  <p className="text-xs text-gray-500 mt-1">{t("set.checkinout_d")}</p>
                </div>
                <input type="checkbox" checked={checkOutEnabled} onChange={(e) => setCheckOutEnabled(e.target.checked)} className="h-5 w-5 accent-[#053d26]" />
              </label>
              <div className="border-t border-gray-100 pt-4 space-y-4">
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">{t("satt.nav")}</h4>
                  <p className="text-xs text-gray-500 mt-1">{t("satt.set_d")}</p>
                </div>
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <h4 className="font-bold text-gray-900 text-sm">{t("satt.set_late")}</h4>
                    <p className="text-xs text-gray-500 mt-1">{t("satt.set_late_d")}</p>
                  </div>
                  <input type="checkbox" checked={staffLateEnabled} onChange={(e) => setStaffLateEnabled(e.target.checked)} className="h-5 w-5 accent-[#053d26]" />
                </label>
                {staffLateEnabled && (
                  <label className="flex items-center justify-between gap-4 pl-1">
                    <span className="text-sm font-medium text-gray-700">{t("satt.set_late_after")}</span>
                    <input
                      type="time"
                      value={staffLateAfter}
                      onChange={(e) => e.target.value && setStaffLateAfter(e.target.value)}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
                    />
                  </label>
                )}
                <fieldset>
                  <legend className="font-bold text-gray-900 text-sm">{t("satt.set_work_days")}</legend>
                  <p className="text-xs text-gray-500 mt-1 mb-2">{t("satt.set_work_days_d")}</p>
                  <div className="flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5, 6, 0].map(day => (
                      <label key={day} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 text-sm font-medium text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={staffWorkDays.includes(day)}
                          onChange={(e) => setStaffWorkDays(prev => e.target.checked ? [...prev, day] : prev.filter(d => d !== day))}
                          className="accent-[#053d26]"
                        />
                        {/* 2023-01-01 was a Sunday, so day n of that week has weekday n */}
                        {new Date(2023, 0, 1 + day).toLocaleDateString(localeFor(language), { weekday: "short" })}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex items-center justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-gray-900 text-sm">{t("satt.set_tz")}</h4>
                    <p className="text-xs text-gray-500 mt-1">{t("satt.set_tz_d")}</p>
                  </div>
                  <select
                    value={schoolTimeZone}
                    onChange={(e) => setSchoolTimeZone(e.target.value)}
                    className="max-w-[12rem] rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
                  >
                    {Array.from(new Set([schoolTimeZone, ...(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [])])).map(zone => (
                      <option key={zone} value={zone}>{zone.replace(/_/g, " ")}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={async () => {
                    const sId = JSON.parse(localStorage.getItem('leoned_user') || '{}').schoolId;
                    if (!sId || !schoolLoaded) {
                      setToast({ message: t("set.not_loaded"), type: "error" });
                      return;
                    }
                    setIsSavingAttendance(true);
                    try {
                      await schoolApi.update(sId, {
                        notificationSettings: { attendance: { enabled: attendanceEmails, notifyOn: attendanceNotifyOn } },
                        attendanceCheckOutEnabled: checkOutEnabled,
                        staffLateEnabled,
                        staffLateAfter,
                        staffWorkDays,
                        timeZone: schoolTimeZone,
                      });
                      setToast({ message: t("set.att_saved"), type: "success" });
                    } catch (err) {
                      setToast({ message: err instanceof Error ? err.message : t("set.att_failed"), type: "error" });
                    } finally {
                      setIsSavingAttendance(false);
                    }
                  }}
                  disabled={isSavingAttendance}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] disabled:opacity-60"
                >
                  {isSavingAttendance ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {t("set.save_att")}
                </button>
              </div>
            </div>
          )}
          <div className="space-y-6 max-w-xl">
            {[
              { label: t("set.email_alerts"), desc: t("set.email_alerts_d"), default: true },
              { label: t("set.sms"), desc: t("set.sms_d"), default: false },
              { label: t("set.inapp"), desc: t("set.inapp_d"), default: true },
              { label: t("set.weekly"), desc: t("set.weekly_d"), default: true },
            ].map((item) => (
              <label key={item.label} className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">{item.label}</h4>
                  <p className="text-xs text-gray-500 mt-1">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  defaultChecked={item.default}
                  className="h-5 w-5 rounded text-[#053d26] focus:ring-[#053d26] accent-[#053d26]"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end mt-8">
            <button
              onClick={() => setToast({ message: t("set.prefs_saved"), type: "success" })}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] transition-colors"
            >
              <Save className="h-4 w-4" /> {t("set.save_prefs")}
            </button>
          </div>
        </div>
      )}

      {activeSection === 'appearance' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.appearance_title")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1"><X className="h-5 w-5" /></button>
          </div>
          
          <div className="space-y-8 max-w-2xl">
            {/* Dark Mode toggle */}
            <div>
              <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4">{t("set.dark")}</h3>
              <div className="flex items-center justify-between p-5 rounded-2xl bg-gray-50 border border-gray-100">
                <div className="flex items-center gap-3">
                  {darkMode ? <Moon className="h-6 w-6 text-[#053d26]" /> : <Sun className="h-6 w-6 text-amber-500" />}
                  <div>
                    <h4 className="font-bold text-sm text-gray-900">{t("set.enable_dark")}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{t("set.dark_d")}</p>
                  </div>
                </div>
                <button 
                  onClick={() => handleToggleDarkMode(!darkMode)}
                  className={`w-14 h-8 rounded-full transition-colors relative flex items-center px-1 ${
                    darkMode ? 'bg-[#053d26]' : 'bg-gray-300'
                  }`}
                >
                  <div className={`w-6 h-6 rounded-full bg-white transition-transform ${
                    darkMode ? 'translate-x-6' : 'translate-x-0'
                  }`} />
                </button>
              </div>
            </div>

            {/* Color Theme Selector */}
            <div>
              <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4">{t("set.color_theme")}</h3>
              <p className="text-xs text-gray-500 mb-4">{t("set.color_d")}</p>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="flex items-center gap-4">
                  <input
                    type="color"
                    value={theme}
                    onChange={(e) => handleThemeChangeLocal(e.target.value)}
                    className="w-16 h-16 rounded-xl cursor-pointer bg-white p-1 shadow-sm border border-gray-200"
                  />
                  <div>
                    <div className="text-sm font-bold text-gray-900">{t("set.custom_color")}</div>
                    <div className="text-xs text-gray-500 mt-1 uppercase font-mono">{theme}</div>
                  </div>
                </div>
                <button
                  onClick={() => handleThemeChange(theme)}
                  className="sm:ml-auto px-6 py-2.5 bg-[#053d26] text-white text-sm font-bold rounded-xl hover:bg-[#042c1b] transition-colors shadow-sm"
                >
                  {t("set.save_theme")}
                </button>
              </div>
            </div>

            {/* Font Selector */}
            <div className="mt-8">
              <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4">{t("set.typography")}</h3>
              <p className="text-xs text-gray-500 mb-4">{t("set.typography_d")}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {FONTS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => handleFontChange(f.id)}
                    className={`relative flex flex-col items-center gap-3 p-5 rounded-2xl border-2 transition-all ${
                      font === f.id
                        ? 'border-[#053d26] bg-green-50/50 shadow-md scale-[1.02]'
                        : 'border-gray-100 bg-gray-50 hover:border-gray-200 hover:shadow-sm'
                    }`}
                  >
                    {font === f.id && (
                      <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#053d26] flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </div>
                    )}
                    <span className={`text-2xl font-bold text-gray-900 ${f.class}`}>Aa</span>
                    <span className="text-xs font-bold text-gray-700">{t(`set.font.${f.id}`)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'localization' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.loc_title")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1"><X className="h-5 w-5" /></button>
          </div>

          <div className="space-y-6 max-w-xl">
            {/* Language Selection */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.pref_lang")}</label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value as Language)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors font-medium"
              >
                {languages.map(l => (
                  <option key={l.code} value={l.code}>{l.nativeName}{l.nativeName !== l.name ? ` (${l.name})` : ""}</option>
                ))}
              </select>
            </div>

            {/* Timezone */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.timezone")}</label>
              <select
                value={timezone}
                onChange={e => setTimezone(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors font-medium"
              >
                <option value="GMT">{t("set.tz_gmt")}</option>
                <option value="GMT+1">{t("set.tz_wat")}</option>
                <option value="GMT+2">{t("set.tz_cat")}</option>
                <option value="GMT+3">{t("set.tz_eat")}</option>
              </select>
            </div>

            {/* Date Format */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">{t("set.date_format")}</label>
              <select
                value={dateFormat}
                onChange={e => setDateFormat(e.target.value)}
                className="w-full rounded-2xl bg-gray-100 py-4 px-5 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors font-medium"
              >
                <option value="dd/mm/yyyy">{t("set.df_std")}</option>
                <option value="mm/dd/yyyy">{t("set.df_us")}</option>
                <option value="yyyy-mm-dd">{t("set.df_iso")}</option>
              </select>
            </div>

            <div className="flex justify-end pt-6">
              <button 
                onClick={handleSaveLocalization}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] transition-colors"
              >
                <Save className="h-4 w-4" /> {t("set.save_loc")}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'advanced' && (
        <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">{t("set.adv_title")}</h2>
            <button onClick={() => setActiveSection(null)} className="text-gray-400 hover:text-gray-600 p-1"><X className="h-5 w-5" /></button>
          </div>

          <div className="space-y-10 max-w-3xl">
            {/* API Credentials */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Key className="h-5 w-5 text-[#b05e1c]" />
                <h3 className="font-bold text-gray-900">{t("set.api")}</h3>
              </div>
              <p className="text-xs text-gray-500">{t("set.api_d")}</p>
              
              <div className="p-5 bg-gray-50 border border-gray-100 rounded-2xl space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase text-gray-500 tracking-wider mb-1">{t("set.client_id")}</label>
                  <code className="text-xs text-gray-900 font-mono bg-white p-2.5 rounded-xl border border-gray-150 block">{apiKey}</code>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-gray-500 tracking-wider mb-1">{t("set.client_secret")}</label>
                  <code className="text-xs text-gray-900 font-mono bg-white p-2.5 rounded-xl border border-gray-150 block">{apiSecret}</code>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleRotateApiKeys}
                    disabled={isRotatingKeys}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                  >
                    {isRotatingKeys ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t("set.rotate")}
                  </button>
                </div>
              </div>
            </div>

            {/* School Data Export */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-[#b05e1c]" />
                <h3 className="font-bold text-gray-900">{t("set.portability")}</h3>
              </div>
              <p className="text-xs text-gray-500 font-medium leading-relaxed">
                {t("set.portability_d")}
              </p>
              <button
                onClick={handleExportData}
                className="flex items-center gap-2 px-5 py-3 rounded-full bg-[#053d26] text-white font-bold hover:bg-[#042c1b] transition-colors text-xs"
              >
                <Download className="h-4 w-4" /> {t("set.export_json")}
              </button>
            </div>

            {/* System Diagnostics */}
            <div className="space-y-4 border-t border-gray-100 pt-8">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-gray-600" />
                <h3 className="font-bold text-gray-900">{t("set.diagnostics")}</h3>
              </div>
              <p className="text-xs text-gray-500">{t("set.diag_d")}</p>
              
              <div className="space-y-4">
                <button
                  onClick={handleRunDiagnostics}
                  disabled={diagnosticStatus === 'running'}
                  className="flex items-center gap-2 px-5 py-3 rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors font-bold text-xs"
                >
                  {diagnosticStatus === 'running' ? <Loader2 className="h-4 w-4 animate-spin text-[#053d26]" /> : <Activity className="h-4 w-4" />}
                  {t("set.run_diag")}
                </button>

                {diagnosticLogs.length > 0 && (
                  <div className="p-4 bg-gray-950 text-green-400 font-mono text-xs rounded-2xl space-y-1 shadow-inner max-h-48 overflow-y-auto">
                    {diagnosticLogs.map((log, index) => (
                      <div key={index} className="flex gap-2">
                        <span className="text-green-600/80">&gt;</span>
                        <span>{log}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      )}

      {/* Signature Modal */}
      {showSignatureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2rem] w-full max-w-lg p-6 sm:p-8 shadow-2xl relative">
            <button 
              onClick={() => setShowSignatureModal(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-2xl font-bold text-[#053d26] mb-2 flex items-center gap-2">
              <PenTool className="w-6 h-6" />
              {t("set.draw_sig")}
            </h2>
            <p className="text-sm text-gray-500 mb-6">{t("set.draw_sig_d")}</p>
            
            <SignaturePad 
              onSave={handleSaveSignature} 
              onCancel={() => setShowSignatureModal(false)} 
            />
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl text-white font-bold text-sm animate-in slide-in-from-bottom-4 ${
          toast.type === 'success' ? 'bg-[#053d26]' : 'bg-red-600'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
          {toast.message}
          <button onClick={() => setToast(null)} className="ml-2 text-white/70 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
