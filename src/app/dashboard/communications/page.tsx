"use client";

import React, { useState, useEffect } from "react";
import toast from 'react-hot-toast';
import { useRouter } from "next/navigation";
import { 
  Megaphone, 
  Mail, 
  Bell, 
  Send, 
  Clock, 
  Users, 
  CheckCircle2, 
  Trash2, 
  FileText, 
  DollarSign, 
  Sparkles,
  Info,
  Layers,
  ChevronRight,
  Eye,
  AlertCircle,
  Loader2
} from "lucide-react";
import { announcementApi, studentApi, teacherApi, classApi } from "@/lib/api";
import { useAnnouncementsRefresh } from "@/hooks/useAnnouncementsRefresh";
import { useLanguage, localeFor, interpolate } from "@/components/LanguageProvider";
import PageHeader from "@/components/layout/PageHeader";

interface Announcement {
  id: string;
  title: string;
  content: string;
  category: string;
  date: string;
  author: string;
  channels: string[];
  views: number;
  audience: string;
  targetUserId?: string;
}

interface DispatchLog {
  id: string;
  subject: string;
  date: string;
  recipientsCount: number;
  channels: string[];
  deliveryRate: string;
  cost: string;
}

export default function BroadcastHub() {
  const { t, tv, language } = useLanguage();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"terminal" | "bulletin" | "logs">("terminal");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dispatchLogs, setDispatchLogs] = useState<DispatchLog[]>([]);

  // Role guard redirect
  useEffect(() => {
    try {
      const stored = localStorage.getItem("leoned_user");
      if (stored) {
        const user = JSON.parse(stored);
        const userRole = user.role?.toLowerCase();
        if (userRole === "teacher" || userRole === "faculty") {
          router.push("/dashboard/faculty");
        } else if (userRole === "student" || userRole === "parent" || userRole === "guardian") {
          router.push("/dashboard/student-portal");
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [router]);
  
  // Form State
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("General");
  const [targetGroup, setTargetGroup] = useState("All");
  const [targetClassId, setTargetClassId] = useState("");

  // Dynamic Data States
  const [staffCount, setStaffCount] = useState(0);
  const [studentCount, setStudentCount] = useState(0);
  const [classesList, setClassesList] = useState<any[]>([]);
  
  // UI states
  const [isSending, setIsSending] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptDetails, setReceiptDetails] = useState<any>(null);
  const [formError, setFormError] = useState("");

  // Fetch announcements from backend
  const fetchAnnouncements = async () => {
    try {
      const data = await announcementApi.getAll();
      const mapped = data.map((ann: any) => ({
        id: ann.id,
        title: ann.title,
        content: ann.content,
        category: ann.audience === "All" ? "General" : ann.audience === "Teachers" ? "Academic" : "General",
        date: ann.createdAt || new Date().toISOString(),
        author: "",
        channels: ["megaphone"],
        views: 0,
        audience: ann.audience || "All",
        targetUserId: ann.targetUserId
      }));
      setAnnouncements(mapped);
    } catch (err) {
      console.error("Failed to load announcements", err);
    }
  };

  // Listen to websocket events
  useAnnouncementsRefresh(fetchAnnouncements);

  // Load existing data from localStorage (no mock seeding)
  useEffect(() => {
    if (typeof window === "undefined") return;

    fetchAnnouncements();

    // From the festive season card on the dashboard: start from the ready-made holiday message
    if (new URLSearchParams(window.location.search).get("template") === "season") {
      let school = "";
      try {
        const u = JSON.parse(localStorage.getItem("leoned_user") || "{}");
        const sId = u.schoolId || u.SchoolId || "";
        school = JSON.parse(localStorage.getItem(`leoned_brand_${sId}`) || "{}").name || u.schoolName || "";
      } catch {}
      setTitle(t("fes.msg_title", { school }).trim());
      setContent(t("fes.msg_body", { school }).trim());
    }

    const storedLogs = localStorage.getItem("leoned_dispatch_logs");
    setDispatchLogs(storedLogs ? JSON.parse(storedLogs) : []);

    // Fetch dynamic counts and classes
    const fetchDynamicData = async () => {
      try {
        const [teachers, students, classes] = await Promise.all([
          teacherApi.getAll().catch(() => []),
          studentApi.count().catch(() => 0),
          classApi.getAll().catch(() => [])
        ]);
        setStaffCount(Array.isArray(teachers) ? teachers.length : 0);
        setStudentCount(typeof students === 'number' ? students : 0);
        setClassesList(Array.isArray(classes) ? classes : []);
      } catch (err) {
        console.error("Failed to fetch dynamic data for broadcast hub", err);
      }
    };
    fetchDynamicData();
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!title.trim() || !content.trim()) {
      setFormError(t("com.required"));
      return;
    }

    setIsSending(true);
    try {
      const audience = targetGroup === "All" ? "All" 
        : targetGroup === "Students" ? "Students" 
        : targetGroup === "Class" ? "Class"
        : "Teachers";
      
      if (targetGroup === "Class" && !targetClassId) {
        setFormError(t("com.class_req"));
        setIsSending(false);
        return;
      }

      // 1. Save announcement to backend API
      await announcementApi.create({
        title,
        content,
        audience,
        ...(targetGroup === "Class" ? { targetClassId } : {})
      });

      // 2. Save log local UI telemetry
      const newDate = new Date().toISOString();
      let targetCount = 0;
      if (targetGroup === "All") targetCount = staffCount + studentCount;
      else if (targetGroup === "Students") targetCount = studentCount;
      else if (targetGroup === "Teachers") targetCount = staffCount;
      else if (targetGroup === "Class") targetCount = 30; // Approx class size

      const newLog: DispatchLog = {
        id: `log-${Date.now()}`,
        subject: title,
        date: newDate,
        recipientsCount: targetCount,
        channels: ["megaphone"],
        deliveryRate: "100%",
        cost: "₦0.00"
      };
      const updatedLogs = [newLog, ...dispatchLogs];
      localStorage.setItem("leoned_dispatch_logs", JSON.stringify(updatedLogs));
      setDispatchLogs(updatedLogs);

      // Create Receipt
      setReceiptDetails({
        id: `broadcast-${Date.now()}`,
        title,
        date: newDate,
        targetGroup,
        recipientsCount: targetCount,
        channels: ["megaphone"],
        cost: "₦0.00",
        gatewayStatus: "Online",
        transmissions: [{
          channel: "megaphone",
          successRate: "100%",
          cost: "₦0.00"
        }]
      });

      setShowReceipt(true);

      // Reset Form & reload announcements
      setTitle("");
      setContent("");
      setCategory("General");
      setTargetClassId("");
      fetchAnnouncements();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t("com.failed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm(t("msg.delete_confirm"))) return;
    try {
      await announcementApi.delete(id);
      setAnnouncements(prev => prev.filter(a => a.id !== id));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("msg.delete_failed"));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 text-gray-900 pb-12">
      {/* Title Header */}
      <PageHeader
        icon={Megaphone}
        eyebrow={t("com.badge")}
        title={t("layout.nav.broadcast_hub")}
        subtitle={interpolate(t("com.subtitle"), { zero: <span className="text-white font-bold">{t("com.zero")}</span> })}
      />

      {/* Tabs Switcher */}
      <div className="flex gap-2 p-1.5 bg-gray-100/60 rounded-2xl w-fit shrink-0 border border-gray-200/50">
        <button
          onClick={() => setActiveTab("terminal")}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
            activeTab === "terminal"
              ? "bg-[#053d26] text-white shadow-sm"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          {t("com.tab_terminal")}
        </button>
        <button
          onClick={() => setActiveTab("bulletin")}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
            activeTab === "bulletin"
              ? "bg-[#053d26] text-white shadow-sm"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          {t("com.tab_board", { n: announcements.length })}
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
            activeTab === "logs"
              ? "bg-[#053d26] text-white shadow-sm"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          {t("com.tab_logs")}
        </button>
      </div>

      {/* Main Containers */}
      {activeTab === "terminal" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form Side - 7 Cols */}
          <div className="lg:col-span-7 bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-[0_8px_30px_rgba(0,0,0,0.015)] border border-gray-100 space-y-8 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#053d26]" />
            
            <div>
              <h2 className="text-xl font-bold tracking-tight text-gray-900">{t("com.compose")}</h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-0.5">{t("com.compose_d")}</p>
            </div>

            {formError && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-100 text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {formError}
              </div>
            )}

            <form onSubmit={handleBroadcast} className="space-y-6">
              {/* Target & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-extrabold text-gray-400 uppercase tracking-wider mb-2">{t("com.audience")}</label>
                  <select 
                    value={targetGroup}
                    onChange={(e) => setTargetGroup(e.target.value)}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-xs font-bold text-gray-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26] transition-colors"
                  >
                    <option value="All">{t("com.everyone", { n: staffCount + studentCount })}</option>
                    <option value="Teachers">{t("com.staff_all", { n: staffCount })}</option>
                    <option value="Students">{t("com.students_all", { n: studentCount })}</option>
                    <option value="Class">{t("com.specific_class")}</option>
                  </select>
                </div>
                
                {targetGroup === "Class" && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-extrabold text-gray-400 uppercase tracking-wider mb-2">{t("com.select_class_label")}</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                        <Users className="h-4 w-4 text-gray-400" />
                      </div>
                      <select 
                        value={targetClassId}
                        onChange={(e) => setTargetClassId(e.target.value)}
                        className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm font-bold text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#053d26] transition-colors appearance-none"
                      >
                        <option value="" disabled>{t("com.select_class_ph")}</option>
                        {classesList.map(c => (
                          <option key={c.id || c._id} value={c.id || c._id}>
                            {c.name || c.className} {c.section ? `(${c.section})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-extrabold text-gray-400 uppercase tracking-wider mb-2">{t("com.category")}</label>
                  <select 
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-xs font-bold text-gray-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26] transition-colors"
                  >
                    {["General", "Academic", "Finance", "Health", "Reminder", "Summons", "Emergency"].map(c => (
                      <option key={c} value={c}>{tv("bc", c)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Title Input */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-400 uppercase tracking-wider">{t("com.title_label")}</label>
                <input 
                  type="text" 
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("com.title_ph")}
                  className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26] transition-colors"
                />
              </div>

              {/* Content Textarea */}
              <div className="space-y-2">
                <div className="flex justify-between items-baseline">
                  <label className="block text-xs font-extrabold text-gray-400 uppercase tracking-wider">{t("com.body")}</label>
                  <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">{content.length} characters</span>
                </div>
                <textarea 
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={t("com.body_ph")}
                  rows={6}
                  className="block w-full rounded-2xl border border-gray-200 bg-gray-50 py-3.5 px-4 text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26] transition-colors"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isSending}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-[#053d26] to-[#095738] text-white font-extrabold text-xs uppercase tracking-widest hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("com.publishing")}
                  </>
                ) : (
                  <>
                    <Megaphone className="h-4 w-4" />
                    {t("com.publish")}
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Live Preview Side - 5 Cols */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#f8f9fa] rounded-[2.5rem] p-8 border border-gray-200/60 shadow-inner space-y-6 relative overflow-hidden">
              <div className="flex items-center gap-2 pb-4 border-b border-gray-200">
                <Eye className="h-4.5 w-4.5 text-gray-400" />
                <h3 className="text-xs font-extrabold text-gray-400 uppercase tracking-widest">{t("com.preview")}</h3>
              </div>

              {/* Bulletin Mock-Card */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 space-y-4">
                <div className="flex justify-between items-start">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                    category === "Academic" ? "bg-emerald-50 text-emerald-700 border border-emerald-100" :
                    category === "Finance" ? "bg-amber-50 text-amber-700 border border-amber-100" :
                    category === "Emergency" ? "bg-rose-50 text-rose-700 border border-rose-100" :
                      category === "Health" ? "bg-red-50 text-red-700 border border-red-100" :
                      category === "Summons" ? "bg-purple-50 text-purple-700 border border-purple-100" :
                      category === "Reminder" ? "bg-blue-50 text-blue-700 border border-blue-100" :
                      "bg-gray-100 text-gray-500"
                    }`}>
                      {t("com.cat_ann", { cat: tv("bc", category) })}
                    </span>
                    <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">{t("layout.notif.just_now")}</span>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="font-extrabold text-gray-900 text-sm leading-snug">{title || t("com.untitled")}</h4>
                    <p className="text-[11px] text-gray-500 font-medium leading-relaxed whitespace-pre-wrap">
                      {content || t("com.preview_body")}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-gray-50 flex justify-between items-center text-[9px] text-gray-400 font-bold uppercase tracking-wider">
                    <span>{t("com.by", { name: t("com.admin") })}</span>
                    <span className="text-emerald-600">{t("com.live")}</span>
                  </div>
                </div>
            </div>

          </div>
        </div>
      )}

      {/* Tab 2: Active Bulletin Board */}
      {activeTab === "bulletin" && (
        <div className="bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-[0_8px_30px_rgba(0,0,0,0.015)] border border-gray-100 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#053d26]" />
          
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-gray-900">{t("com.board")}</h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-0.5">{t("com.board_d")}</p>
            </div>
            <div className="text-xs font-bold text-gray-500">{announcements.length} notices active</div>
          </div>

          <div className="space-y-4">
            {announcements.length > 0 ? (
              announcements.map((ann) => (
                <div 
                  key={ann.id} 
                  className="p-6 rounded-3xl bg-gray-50/30 hover:bg-gray-50/70 border border-gray-100 hover:border-gray-200 transition-all duration-300 flex flex-col sm:flex-row justify-between items-start gap-4"
                >
                  <div className="space-y-3 max-w-4xl">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                        ann.category === "Academic" ? "bg-emerald-50 text-emerald-700 border border-emerald-100" :
                        ann.category === "Finance" ? "bg-amber-50 text-amber-700 border border-amber-100" :
                        ann.category === "Emergency" ? "bg-rose-50 text-rose-700 border border-rose-100" :
                        "bg-gray-100 text-gray-500"
                      }`}>
                        {tv("bc", ann.category)}
                      </span>
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">
                        {new Date(ann.date).toLocaleDateString(localeFor(language), { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-extrabold text-gray-900 text-base">{ann.title}</h4>
                      <p className="text-xs text-gray-500 font-medium leading-relaxed">{ann.content}</p>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-1 text-[9px] text-gray-400 font-bold uppercase tracking-wider">
                      <span>{t("com.by", { name: ann.author || t("com.admin") })}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5 text-gray-400" /> {t("com.views", { n: ann.views })}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        {t("com.channels", { list: ann.channels.map(c => c === "megaphone" ? t("com.ch_bulletin") : c === "email" ? t("com.ch_email") : t("com.ch_push")).join(", ") })}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-[#053d26]">
                        {t("com.target", { v: ann.audience === "SpecificUser" ? t("com.specific_user", { id: ann.targetUserId || "" }) : tv("aud", ann.audience) })}
                      </span>
                    </div>
                  </div>

                  <button 
                    onClick={() => handleDeleteAnnouncement(ann.id)}
                    className="p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100 hover:border-rose-200 transition-colors shrink-0"
                    title={t("com.remove_title")}
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>
              ))
            ) : (
              <div className="py-20 text-center">
                <div className="flex flex-col items-center gap-4 opacity-30">
                  <Megaphone className="h-12 w-12 text-gray-400" />
                  <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t("com.no_active")}</p>
                    <p className="text-[10px] text-gray-400 mt-1">{t("com.no_active_d")}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Dispatch Logs */}
      {activeTab === "logs" && (
        <div className="bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-[0_8px_30px_rgba(0,0,0,0.015)] border border-gray-100 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#053d26]" />
          
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-gray-900">{t("com.logs")}</h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-0.5">{t("com.logs_d")}</p>
            </div>
          </div>

          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="w-full text-left border-separate border-spacing-y-3 min-w-[700px]">
              <thead>
                <tr className="text-gray-400">
                  <th className="pb-3 pl-4 font-bold text-[9px] uppercase tracking-[0.25em]">{t("dash.act.time")}</th>
                  <th className="pb-3 font-bold text-[9px] uppercase tracking-[0.25em] px-4">{t("com.th_subject")}</th>
                  <th className="pb-3 font-bold text-[9px] uppercase tracking-[0.25em] px-4">{t("com.th_recipients")}</th>
                  <th className="pb-3 font-bold text-[9px] uppercase tracking-[0.25em] px-4">{t("com.th_channels")}</th>
                  <th className="pb-3 font-bold text-[9px] uppercase tracking-[0.25em] px-4">{t("com.th_rate")}</th>
                  <th className="pb-3 font-bold text-[9px] uppercase tracking-[0.25em] pr-4 text-right">{t("com.th_fees")}</th>
                </tr>
              </thead>
              <tbody>
                {dispatchLogs.map((log) => (
                  <tr key={log.id} className="group bg-gray-50/20 hover:bg-gray-50/65 border border-gray-100/50 rounded-2xl transition-all duration-300 shadow-[0_2px_8px_rgba(0,0,0,0.005)]">
                    {/* Timestamp */}
                    <td className="py-4 pl-4 rounded-l-2xl border-y border-l border-gray-100/40 text-xs font-bold text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-gray-400" />
                        {new Date(log.date).toLocaleDateString(localeFor(language), { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                    </td>

                    {/* Subject */}
                    <td className="py-4 px-4 border-y border-gray-100/40 text-xs font-extrabold text-gray-900">
                      {log.subject}
                    </td>

                    {/* Recipients */}
                    <td className="py-4 px-4 border-y border-gray-100/40 text-xs font-bold text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-gray-400" />
                        {t("com.teachers_n", { n: log.recipientsCount })}
                      </div>
                    </td>

                    {/* Channels */}
                    <td className="py-4 px-4 border-y border-gray-100/40">
                      <div className="flex gap-1.5">
                        {log.channels.map(ch => (
                          <span key={ch} className="px-2 py-0.5 rounded text-[8px] font-black uppercase bg-gray-100 text-gray-500 border border-gray-200">
                            {ch === "megaphone" ? "📢 Bulletin" : ch === "email" ? "📧 Email" : "📱 Push"}
                          </span>
                        ))}
                      </div>
                    </td>

                    {/* Delivery Rate */}
                    <td className="py-4 px-4 border-y border-gray-100/40">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-100">
                        <span className="h-1 w-1 rounded-full bg-emerald-500"></span>
                        {log.deliveryRate}
                      </span>
                    </td>

                    {/* Fees */}
                    <td className="py-4 pr-4 rounded-r-2xl border-y border-r border-gray-100/40 text-right font-black text-emerald-700 text-xs">
                      {log.cost}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transmission Success Receipt Modal */}
      {showReceipt && receiptDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[2.5rem] w-full max-w-xl p-8 sm:p-10 shadow-2xl relative border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header elements */}
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-emerald-500 to-[#053d26]" />
            
            <div className="flex flex-col items-center text-center mt-4">
              <div className="h-16 w-16 bg-emerald-50 rounded-full border border-emerald-100 flex items-center justify-center text-emerald-600 mb-4 animate-bounce">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h3 className="text-2xl font-black tracking-tight text-gray-900">{t("com.success")}</h3>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">{t("com.receipt")}</p>
            </div>

            {/* Receipt Parameters Grid */}
            <div className="mt-8 bg-gray-50 rounded-3xl p-6 border border-gray-100 space-y-4">
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-gray-400 font-bold uppercase tracking-wider text-[9px]">{t("com.subject")}</span>
                <span className="font-extrabold text-gray-900 text-right max-w-xs truncate">{receiptDetails.title}</span>
              </div>
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-gray-400 font-bold uppercase tracking-wider text-[9px]">{t("com.target_label")}</span>
                <span className="font-extrabold text-gray-900">
                  {receiptDetails.targetGroup === "All" ? t("com.all_teachers") : receiptDetails.targetGroup === "Math" ? t("com.maths") : t("com.sciences")}
                </span>
              </div>
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-gray-400 font-bold uppercase tracking-wider text-[9px]">{t("com.nodes")}</span>
                <span className="font-extrabold text-gray-900">{receiptDetails.recipientsCount} educators</span>
              </div>
              <div className="flex justify-between items-baseline text-xs border-t border-gray-200/60 pt-4">
                <span className="text-gray-400 font-bold uppercase tracking-wider text-[9px]">{t("com.fee")}</span>
                <span className="font-black text-emerald-700 text-sm">{t("com.free")}</span>
              </div>
            </div>

            {/* Transmissions Details */}
            <div className="mt-6 space-y-3">
              <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t("com.dispatches")}</h4>
              <div className="grid grid-cols-1 gap-2.5">
                {receiptDetails.transmissions.map((tx: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center p-3 bg-gray-50/50 rounded-xl border border-gray-100/60 text-xs">
                    <span className="font-bold text-gray-700 capitalize flex items-center gap-1.5">
                      {tx.channel === "megaphone" ? <Megaphone className="h-3.5 w-3.5 text-gray-400" /> : tx.channel === "email" ? <Mail className="h-3.5 w-3.5 text-gray-400" /> : <Bell className="h-3.5 w-3.5 text-gray-400" />}
                      {tx.channel === "megaphone" ? t("com.megaphone") : tx.channel === "email" ? t("com.email_blast") : t("com.push")}
                    </span>
                    <div className="flex gap-4 items-center">
                      <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">{t("com.delivered", { v: tx.successRate })}</span>
                      <span className="font-black text-gray-900">{tx.cost}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dismiss Button */}
            <button
              onClick={() => setShowReceipt(false)}
              className="mt-8 w-full py-4 rounded-xl bg-gradient-to-r from-[#053d26] to-[#0a5737] text-white font-extrabold text-xs uppercase tracking-widest hover:shadow-lg transition-all duration-300"
            >
              {t("com.ack")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
