"use client";

import { useState } from "react";
import { User, Mail, Hash, BookOpen, Calendar, Shield, ShieldCheck, CreditCard, Link as LinkIcon, Eye } from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import { idCardApi } from "@/lib/api";
import { IdCardPreviewModal } from "@/components/shared/IdCardPreview";
import { useLanguage, localeFor } from "@/components/LanguageProvider";

export default function StudentProfile({ studentInfo }: { studentInfo: any }) {
  const { t, tv, language } = useLanguage();
  const [showPreview, setShowPreview] = useState(false);

  if (!studentInfo) return null;

  const handlePreviewId = () => {
    setShowPreview(true);
  };

  const closePreview = () => {
    setShowPreview(false);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">
      {/* Background Decor */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-[#053d26]/5 rounded-full blur-[100px] pointer-events-none" />

      <div className="relative bg-white/80 backdrop-blur-xl rounded-[2rem] p-8 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 overflow-hidden">
        {/* Subtle inner top glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#053d26]/20 to-transparent" />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">{t("spr.title")}</h2>
            <p className="text-gray-500 text-sm mt-1 font-medium">{t("spr.subtitle")}</p>
          </div>
          <button 
            onClick={handlePreviewId}
            className="group flex items-center gap-2.5 px-6 py-3 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 rounded-xl font-bold text-sm shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-0.5"
          >
            <div className="w-6 h-6 rounded-md bg-[#053d26]/10 text-[#053d26] flex items-center justify-center group-hover:bg-[#053d26] group-hover:text-white transition-colors duration-300">
              <Eye className="w-3.5 h-3.5" />
            </div>
            {t("spr.preview_id")}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Profile Items */}
          {[
            { icon: User, label: t("stu.full_name"), value: studentInfo.fullName || studentInfo.name },
            { icon: Hash, label: t("stu.admission_number"), value: studentInfo.admissionNumber || studentInfo.studentId || "—" },
            { icon: BookOpen, label: t("spr.form_class"), value: studentInfo.className || studentInfo.formClass || "—" },
            ...(studentInfo.dateOfBirth ? [{ icon: Calendar, label: t("stu.dob"), value: new Date(studentInfo.dateOfBirth).toLocaleDateString(localeFor(language)) }] : []),
            ...(studentInfo.gender ? [{ icon: ShieldCheck, label: t("stu.gender"), value: tv("gender", studentInfo.gender), capitalize: true }] : [])
          ].map((item, idx) => (
            <div 
              key={idx} 
              className="group p-5 rounded-2xl bg-gradient-to-br from-gray-50 to-white border border-gray-100 hover:border-[#053d26]/20 hover:shadow-[0_8px_20px_rgba(5,61,38,0.04)] transition-all duration-300 hover:-translate-y-1 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#053d26]/5 to-transparent rounded-bl-full opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="flex items-center gap-4 mb-3 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-white border border-gray-100 shadow-sm flex items-center justify-center text-gray-500 group-hover:text-[#053d26] group-hover:border-[#053d26]/20 group-hover:bg-[#053d26]/5 transition-colors duration-300">
                  <item.icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-widest text-gray-400 group-hover:text-[#053d26]/70 transition-colors duration-300">{item.label}</span>
              </div>
              <p title={String(item.value)} className={`font-bold text-gray-900 text-lg relative z-10 truncate ${item.capitalize ? 'capitalize' : ''}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </div>
      
      {/* Parent Information if available */}
      {(studentInfo.parentEmail || studentInfo.parentPhone) && (
        <div className="relative bg-white/80 backdrop-blur-xl rounded-[2rem] p-8 sm:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#b05e1c]/20 to-transparent" />
          <h2 className="text-2xl font-bold text-gray-900 mb-6">{t("spr.guardian")}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-100/50">
              <div className="flex items-center gap-3 mb-2 text-amber-700">
                <Mail className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">{t("stu.guardian_email")}</span>
              </div>
              <p className="font-bold text-gray-900 text-lg">{studentInfo.parentEmail || "N/A"}</p>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-100/50">
              <div className="flex items-center gap-3 mb-2 text-amber-700">
                <Hash className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">{t("stu.guardian_phone")}</span>
              </div>
              <p className="font-bold text-gray-900 text-lg">{studentInfo.parentPhone || "N/A"}</p>
            </div>
          </div>
        </div>
      )}

      {/* ID Card Preview Modal */}
      {showPreview && (
        <IdCardPreviewModal title={t("idc.my_card")} load={idCardApi.myPreview} onClose={closePreview} />
      )}
    </div>
  );
}
