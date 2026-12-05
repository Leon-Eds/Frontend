"use client";

import { useState } from "react";
import { 
  School, 
  Mail, 
  Lock, 
  Phone, 
  MapPin, 
  
  ShieldCheck, 
  ArrowLeft,
  Loader2,
  CheckCircle2
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { LeonEdLogoText } from "@/components/ui/LeonEdText";
import toast from "react-hot-toast";
import { useLanguage, interpolate } from "@/components/LanguageProvider";

export default function RegisterNewSchool() {
  const { t } = useLanguage();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [formData, setFormData] = useState({
    schoolName: "",
    adminName: "",
    email: "",
    password: "",
    phone: "",
    address: "",
  });
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.password !== confirmPassword) {
      toast.error(t("fac.pw_match"));
      return;
    }
    setIsLoading(true);
    try {
      await authApi.register(formData);
      setIsSuccess(true);
      setTimeout(() => router.push("/super-admin/schools"), 2000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
        <div className="h-20 w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-10 w-10" />
        </div>
        <h2 className="text-3xl font-bold text-gray-900">{t("snw.registered")}</h2>
        <p className="text-gray-500 max-w-md mx-auto">{interpolate(t("snw.registered_d"), { brand: <LeonEdLogoText /> })}</p>
        <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <Link href="/super-admin/schools" className="flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-gray-900 transition-colors">
        <ArrowLeft className="h-4 w-4" />
        {t("snw.back")}
      </Link>

      <div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">{t("snw.title")}</h1>
        <p className="text-gray-600">{interpolate(t("snw.subtitle"), { brand: <LeonEdLogoText /> })}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Basic Info */}
        <div className="bg-white rounded-[2.5rem] p-8 shadow-sm border border-gray-100 space-y-6 text-gray-900">
          <div className="flex items-center gap-3 pb-4 border-b border-gray-50">
            <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center text-[#053d26]">
              <School className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-gray-900">{t("snw.profile")}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">{t("set.school_name")}</label>
              <input 
                type="text" 
                required
                placeholder={t("snw.school_ph")}
                className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 px-4 focus:ring-2 focus:ring-[#053d26] transition-all"
                value={formData.schoolName}
                onChange={(e) => setFormData({...formData, schoolName: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">{t("snw.admin_name")}</label>
              <input 
                type="text" 
                required
                placeholder={t("snw.admin_ph")}
                className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 px-4 focus:ring-2 focus:ring-[#053d26] transition-all"
                value={formData.adminName}
                onChange={(e) => setFormData({...formData, adminName: e.target.value})}
              />
            </div>
          </div>
        </div>

        {/* Credentials */}
        <div className="bg-white rounded-[2.5rem] p-8 shadow-sm border border-gray-100 space-y-6 text-gray-900">
          <div className="flex items-center gap-3 pb-4 border-b border-gray-50">
            <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-gray-900">{t("snw.access")}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">{t("snw.admin_email")}</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input 
                  type="email" 
                  required
                  placeholder="admin@school.com"
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-12 pr-4 focus:ring-2 focus:ring-[#053d26] transition-all"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">{t("snw.password")}</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input 
                  type="password" 
                  required
                  placeholder="••••••••••••"
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-12 pr-4 focus:ring-2 focus:ring-[#053d26] transition-all"
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">{t("fac.confirm_pw")}</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input 
                  type="password" 
                  required
                  placeholder="••••••••••••"
                  className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-12 pr-4 focus:ring-2 focus:ring-[#053d26] transition-all"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-4">
          <Link href="/super-admin/schools" className="px-8 py-4 rounded-2xl font-bold text-gray-500 hover:bg-gray-100 transition-all">
            {t("snw.discard")}
          </Link>
          <button 
            type="submit"
            disabled={isLoading}
            className="px-10 py-4 rounded-2xl bg-[#053d26] text-white font-bold text-lg shadow-xl hover:bg-[#042c1b] transition-all flex items-center gap-3 disabled:opacity-70"
          >
            {isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ShieldCheck className="h-6 w-6" />}
            {t("snw.register")}
          </button>
        </div>
      </form>
    </div>
  );
}
