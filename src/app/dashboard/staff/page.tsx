"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, X, Loader2, Users, MoreVertical, Sparkles, AlertCircle, Download } from 'lucide-react';
import { staffApi, Staff, CreateStaffRequest, UpdateStaffRequest, bursarApi, attendanceOfficerApi, staffAttendanceApi } from '@/lib/api';
import { saveBlob } from '@/components/staff-attendance/status';

import toast from 'react-hot-toast';
import { useLanguage } from "@/components/LanguageProvider";

export default function StaffDirectory() {
  const { t, tv } = useLanguage();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  
  const [formData, setFormData] = useState<CreateStaffRequest>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'Bursar',
  });
  const [confirmPassword, setConfirmPassword] = useState("");

  const [editModal, setEditModal] = useState<{isOpen: boolean, staff: Staff | null}>({isOpen: false, staff: null});
  const [editFormData, setEditFormData] = useState<UpdateStaffRequest>({
    fullName: '',
    phone: '',
    role: '',
  });

  const [deleteModal, setDeleteModal] = useState<{isOpen: boolean, staffId: string | null}>({isOpen: false, staffId: null});

  const [activeStaff, setActiveStaff] = useState<Staff | null>(null);
  const [downloadingCardId, setDownloadingCardId] = useState<string | null>(null);

  const downloadIdCard = async (member: Staff) => {
    setDownloadingCardId(member.id);
    try {
      saveBlob(await staffAttendanceApi.downloadIdCardPdf(member.id), `staff_id_card_${member.staffNumber || member.id}.pdf`);
    } catch {
      toast.error(t("satt.card_failed"));
    } finally {
      setDownloadingCardId(null);
    }
  };

  const fetchStaffs = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data: any = await staffApi.getAll();
      let validItems: any[] = [];
      
      if (Array.isArray(data)) {
        validItems = data;
      } else if (data && typeof data === 'object') {
        // Find the first value that is an array (e.g. data.bursars, data.content, etc.)
        const arrayValues = Object.values(data).filter(v => Array.isArray(v));
        if (arrayValues.length > 0) {
          validItems = arrayValues[0] as any[];
        }
      }
      
      // Attendance officers are listed alongside bursars
      const officers = await attendanceOfficerApi.getAll().catch(() => []);
      setStaff([...validItems, ...officers]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "stf.load_failed";
      if (message.includes("404")) {
        setStaff([]);
      } else {
        setError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStaffs();
  }, [fetchStaffs]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!formData.fullName.trim() || !formData.email.trim() || !formData.password?.trim()) {
      setFormError(t("fac.required"));
      return;
    }

    if (formData.password && formData.password.length < 6) {
      setFormError(t("fac.pw_len"));
      return;
    }

    if (formData.password !== confirmPassword) {
      setFormError(t("fac.pw_match"));
      return;
    }

    setIsSubmitting(true);
    try {
      if (formData.role === 'AttendanceOfficer') {
        const { role, ...officerPayload } = formData;
        await attendanceOfficerApi.create({ ...officerPayload, password: officerPayload.password || '' });
      } else if (formData.role === 'Bursar' || formData.role === 'Bursar / Finance Officer') {
        const { role, ...bursarPayload } = formData;
        await bursarApi.create(bursarPayload);
      } else {
        await staffApi.create(formData);
      }
      toast.success(t("stf.created"));
      setShowModal(false);
      setFormData({ fullName: '', email: '', phone: '', password: '', role: 'Bursar' });
      setConfirmPassword('');
      await fetchStaffs();
    } catch (err: unknown) {
      console.error('[Staff Page] Creation failed. Full error:', err);
      const message = err instanceof Error ? err.message : t("stf.create_failed");
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal.staff) return;
    setFormError("");

    if (!editFormData.fullName?.trim()) {
      setFormError(t("fac.name_required"));
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await staffApi.update(editModal.staff.id, editFormData);
      toast.success(t("stf.updated"));
      setEditModal({isOpen: false, staff: null});
      if (activeStaff && activeStaff.id === editModal.staff.id) {
         setActiveStaff({ ...activeStaff, ...updated });
      }
      await fetchStaffs();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t("stf.update_failed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteStaff = (id: string) => {
    setDeleteModal({ isOpen: true, staffId: id });
  };

  const confirmDeleteStaff = async () => {
    if (!deleteModal.staffId) return;
    
    setIsSubmitting(true);
    try {
      const targetStaff = staff.find(s => s.id === deleteModal.staffId);
      const isBursar = targetStaff?.role === 'Bursar' || targetStaff?.role === 'Bursar / Finance Officer';
      
      if (targetStaff?.role === 'AttendanceOfficer') {
        await attendanceOfficerApi.delete(deleteModal.staffId);
      } else if (isBursar) {
        await bursarApi.delete(deleteModal.staffId);
      } else {
        await staffApi.delete(deleteModal.staffId);
      }
      
      toast.success(t("stf.deleted"));
      if (activeStaff?.id === deleteModal.staffId) setActiveStaff(null);
      await fetchStaffs();
      setDeleteModal({ isOpen: false, staffId: null });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("stf.delete_failed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-[#053d26]" />
          <p className="text-sm font-medium text-gray-500 uppercase tracking-widest">{t("stf.loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 lg:space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      {/* Header Section */}
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between bg-gradient-to-br from-white to-gray-50 p-6 lg:p-8 rounded-[2rem] border border-gray-100 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-[#053d26]/5 to-[#20c997]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3" />
        
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/60 border border-gray-200/60 backdrop-blur-sm mb-2 shadow-sm">
            <span className="text-xs font-bold uppercase tracking-widest text-gray-600">{t("stf.badge")}</span>
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-gray-900">
            {t("layout.nav.support_staff")}
          </h1>
          <p className="text-sm lg:text-base text-gray-500 max-w-xl leading-relaxed">
            {t("stf.subtitle")}
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-4">
          <button
            onClick={() => setShowModal(true)}
            className="group relative inline-flex items-center gap-2 rounded-2xl bg-[#053d26] px-6 py-3.5 text-sm font-semibold text-white transition-all hover:bg-[#064e31] hover:shadow-lg hover:shadow-[#053d26]/20 overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <UserPlus className="h-4 w-4 relative z-10" />
            <span className="relative z-10">{t("stf.add")}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="bg-white rounded-[2rem] p-8 border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center h-[400px]">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">{t("stf.load_failed")}</h3>
          <p className="text-sm text-gray-500 mb-6 max-w-md">{t(error)}</p>
          <button 
            onClick={fetchStaffs}
            className="px-6 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 transition-colors"
          >
            {t("stf.try_again")}
          </button>
        </div>
      ) : staff.length === 0 ? (
        <div className="bg-white rounded-[2rem] p-8 border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center h-[400px]">
          <div className="w-16 h-16 bg-[#053d26]/5 text-[#053d26] rounded-full flex items-center justify-center mb-4 ring-8 ring-[#053d26]/[0.02]">
            <Users className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">{t("stf.empty")}</h3>
          <p className="text-sm text-gray-500 mb-6 max-w-md">{t("stf.empty_d")}</p>
          <button
            onClick={() => setShowModal(true)}
            className="px-6 py-2.5 rounded-xl bg-[#053d26] text-white text-sm font-semibold hover:bg-[#064e31] transition-colors inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            {t("stf.add")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {staff.map((s) => (
            <div key={s.id} className="bg-white rounded-[2rem] p-6 border border-gray-100 shadow-sm hover:border-[#20c997]/30 hover:shadow-md transition-all group">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#053d26] to-[#0a5c3a] text-white flex items-center justify-center text-lg font-bold shadow-sm">
                    {s.fullName.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 line-clamp-1">{s.fullName}</h3>
                    <p className="text-xs text-gray-500">{s.email}</p>
                  </div>
                </div>
                <div className="relative">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#053d26]/10 text-[#053d26]">
                    {tv("role", s.role || "Staff")}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-100">
                <div className="text-xs text-gray-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {s.staffNumber || t("stf.id", { id: s.id.substring(0, 8) })}
                </div>
                <div className="flex items-center gap-2">
                <button
                  onClick={() => downloadIdCard(s)}
                  disabled={downloadingCardId === s.id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#053d26] bg-[#053d26]/5 hover:bg-[#053d26]/10 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-60"
                >
                  {downloadingCardId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {t("satt.id_card")}
                </button>
                <button
                  onClick={() => handleDeleteStaff(s.id)}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors"
                >
                  {t("common.remove")}
                </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !isSubmitting && setShowModal(false)} />
          <div className="relative w-full max-w-md bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <h3 className="text-lg font-bold text-gray-900">{t("stf.add_title")}</h3>
              <button 
                onClick={() => setShowModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-white rounded-full transition-all"
                disabled={isSubmitting}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreateStaff} className="p-6">
              {formError && (
                <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-100 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700 font-medium">{formError}</p>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t("stu.full_name")} <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-gray-900 focus:border-[#053d26] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26]"
                    disabled={isSubmitting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t("fac.email")} <span className="text-red-500">*</span></label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-gray-900 focus:border-[#053d26] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26]"
                    disabled={isSubmitting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t("stf.role")}</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-gray-900 focus:border-[#053d26] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26]"
                  >
                    <option value="Bursar">{t("stf.role_bursar")}</option>
                    <option value="AttendanceOfficer">{t("stf.role_ao")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t("enr.s4.password")} <span className="text-red-500">*</span></label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-gray-900 focus:border-[#053d26] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26]"
                    disabled={isSubmitting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t("fac.confirm_pw")} <span className="text-red-500">*</span></label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="block w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-gray-900 focus:border-[#053d26] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#053d26]"
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div className="mt-8 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-3 text-sm font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                  disabled={isSubmitting}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-3 text-sm font-semibold text-white bg-[#053d26] hover:bg-[#064e31] rounded-xl transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t("stf.create")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-[2rem] w-full max-w-md p-8 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-6">
                <AlertCircle className="h-8 w-8 text-red-500" />
              </div>
              <h3 className="text-xl font-black text-gray-900 mb-2">{t("stf.delete_title")}</h3>
              <p className="text-sm text-gray-500 font-medium px-4 mb-8">
                {t("stf.delete_d")}
              </p>
              <div className="flex gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setDeleteModal({ isOpen: false, staffId: null })}
                  className="flex-1 px-4 py-3 text-sm font-semibold text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                  disabled={isSubmitting}
                >
                  {t("common.cancel")}
                </button>
                <button
                  onClick={confirmDeleteStaff}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-3 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t("stf.yes_delete")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
