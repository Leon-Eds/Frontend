"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { AlertCircle, Briefcase, CreditCard, Download, GraduationCap, Loader2, Search, ShieldCheck } from "lucide-react";
import { idCardApi, schoolApi, formatDate, IdCardOrder, IdCardPrices, IdCardSchoolSummary } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

// Cards rendered per request (the API allows up to 8) and requests in flight at once
const BATCH_SIZE = 4;
const PARALLEL_BATCHES = 2;

type Access = IdCardSchoolSummary["access"];
const ACCESS_VALUE: Record<Access, boolean | null> = { payments: null, on: true, off: false };

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

// Tells the sidebar to clear its unseen-payments badge
const CARD_PAYMENTS_SEEN_EVENT = "leoned_card_payments_seen";

/** Paid orders get a print status once they're physical; otherwise their payment status. */
function OrderStatus({ order, onChange }: { order: IdCardOrder; onChange: (o: IdCardOrder) => void }) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  if (order.status !== "Paid" || order.type !== "Physical") return <>{t(`idca.status_${order.status}`)}</>;

  const set = async (printStatus: "ToPrint" | "Delivered") => {
    setSaving(true);
    try {
      await idCardApi.setPrintStatus(order.id, printStatus);
      onChange({ ...order, printStatus });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <select
      value={order.printStatus}
      disabled={saving}
      onChange={(e) => set(e.target.value as "ToPrint" | "Delivered")}
      aria-label={t("idca.print_status")}
      className={`rounded-lg border px-2 py-1 text-xs font-bold outline-none disabled:opacity-60 ${
        order.printStatus === "Delivered" ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-800"
      }`}
    >
      <option value="ToPrint">{t("idca.status_ToPrint")}</option>
      <option value="Delivered">{t("idca.status_Delivered")}</option>
    </select>
  );
}

/** Paid orders from every school; opening the page marks them as seen. */
function RecentPayments({ onOpenSchool }: { onOpenSchool: (id: string) => void }) {
  const { t } = useLanguage();
  const [orders, setOrders] = useState<IdCardOrder[] | null>(null);

  useEffect(() => {
    idCardApi
      .getPaidOrders()
      .then(({ orders, unseen }) => {
        setOrders(orders);
        if (unseen > 0) {
          idCardApi
            .markOrdersSeen()
            .then(() => window.dispatchEvent(new Event(CARD_PAYMENTS_SEEN_EVENT)))
            .catch(() => {});
        }
      })
      .catch(() => setOrders([]));
  }, []);

  const update = (o: IdCardOrder) => setOrders((list) => list && list.map((x) => (x.id === o.id ? o : x)));

  return (
    <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
      <h2 className="text-lg font-bold text-gray-900">{t("idca.recent")}</h2>
      <p className="mb-4 text-sm text-gray-500">{t("idca.recent_d")}</p>
      {!orders ? (
        <Loader2 className="h-5 w-5 animate-spin text-[#053d26]" />
      ) : orders.length === 0 ? (
        <p className="text-sm text-gray-500">{t("idca.no_orders")}</p>
      ) : (
        <div className="max-h-96 overflow-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase tracking-wider text-gray-400">
              <tr>
                <th className="py-2 pr-4">{t("idca.th_date")}</th>
                <th className="py-2 pr-4">{t("idca.school")}</th>
                <th className="py-2 pr-4">{t("idca.th_type")}</th>
                <th className="py-2 pr-4">{t("idca.th_cards")}</th>
                <th className="py-2 pr-4">{t("idca.th_total")}</th>
                <th className="py-2">{t("idca.th_status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    {formatDate(o.paidAt || o.createdAt)}
                    {!o.seenAt && <span className="ml-2 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">{t("idca.new")}</span>}
                  </td>
                  <td className="py-3 pr-4">
                    <button onClick={() => o.schoolId && onOpenSchool(o.schoolId)} className="font-semibold text-[#053d26] hover:underline text-left">
                      {o.schoolName}
                    </button>
                    <span className="block text-xs text-gray-400">{o.sessionName}</span>
                  </td>
                  <td className="py-3 pr-4">{o.type === "Physical" ? t("idca.physical") : t("idca.virtual")}</td>
                  <td className="py-3 pr-4">{(o.adminCount + o.staffCount + o.studentCount).toLocaleString()}</td>
                  <td className="py-3 pr-4 font-bold">{naira(o.totalAmount)}</td>
                  <td className="py-3">
                    <OrderStatus order={o} onChange={update} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PricesCard() {
  const { t } = useLanguage();
  const [prices, setPrices] = useState<IdCardPrices | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    idCardApi.getPrices().then(setPrices).catch(() => {});
  }, []);

  const save = async () => {
    if (!prices) return;
    setSaving(true);
    try {
      setPrices(await idCardApi.updatePrices(prices));
      toast.success(t("idca.prices_saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof IdCardPrices, label: string, hint: string) => (
    <label className="block">
      <span className="text-sm font-bold text-gray-900">{label}</span>
      <span className="block text-xs text-gray-500 mb-2">{hint}</span>
      <div className="flex items-center rounded-xl border border-gray-200 bg-gray-50 focus-within:ring-2 focus-within:ring-[#053d26]">
        <span className="pl-4 text-gray-500 font-bold">₦</span>
        <input
          type="number"
          min={0}
          step={50}
          value={prices?.[key] ?? ""}
          onChange={(e) => prices && setPrices({ ...prices, [key]: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
          disabled={!prices}
          className="w-full bg-transparent px-2 py-3 font-bold text-gray-900 outline-none"
        />
      </div>
    </label>
  );

  return (
    <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
      <h2 className="text-lg font-bold text-gray-900">{t("idca.prices")}</h2>
      <p className="text-sm text-gray-500 mb-6">{t("idca.prices_d")}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("virtualCardPrice", t("idca.virtual"), t("idca.virtual_d"))}
        {field("physicalCardPrice", t("idca.physical"), t("idca.physical_d"))}
      </div>
      <div className="mt-6 flex justify-end">
        <button
          onClick={save}
          disabled={!prices || saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#042c1b] disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("idca.save_prices")}
        </button>
      </div>
    </section>
  );
}

function SchoolCards({ schoolId }: { schoolId: string }) {
  const { t } = useLanguage();
  const [summary, setSummary] = useState<IdCardSchoolSummary | null>(null);
  const [error, setError] = useState("");
  const [savingAccess, setSavingAccess] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; zipping?: boolean } | null>(null);
  const [paidOnly, setPaidOnly] = useState(true);
  const cancelled = useRef(false);

  useEffect(() => {
    let stale = false;
    idCardApi
      .getSchool(schoolId)
      .then((s) => !stale && setSummary(s))
      .catch((err) => !stale && setError(err instanceof Error ? err.message : t("idca.load_failed")));
    return () => {
      stale = true;
    };
  }, [schoolId, t]);

  const setAccess = async (access: Access) => {
    if (!summary) return;
    setSavingAccess(true);
    try {
      await idCardApi.setAccess(schoolId, ACCESS_VALUE[access]);
      setSummary({ ...summary, access });
      toast.success(t("idca.access_saved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingAccess(false);
    }
  };

  const downloadAll = async () => {
    cancelled.current = false;
    try {
      const { school, holders: everyone } = await idCardApi.getHolders(schoolId);
      const holders = paidOnly ? everyone.filter((h) => h.paid) : everyone;
      if (holders.length === 0) {
        toast(t(paidOnly && everyone.length ? "idca.no_paid_holders" : "idca.no_holders"));
        return;
      }
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const folderOf = new Map(holders.map((h) => [`${h.type}:${h.id}`, h.folder]));
      const used = new Set<string>();
      let done = 0;
      let missing = 0;
      setProgress({ done, total: holders.length });

      const batches: (typeof holders)[] = [];
      for (let i = 0; i < holders.length; i += BATCH_SIZE) batches.push(holders.slice(i, i + BATCH_SIZE));

      // A few batches at a time: each request renders several PDFs on the server
      let next = 0;
      const worker = async () => {
        while (next < batches.length && !cancelled.current) {
          const batch = batches[next++];
          const result = await idCardApi.renderBatch(schoolId, batch.map((h) => ({ type: h.type, id: h.id })));
          for (const card of result.cards) {
            const folder = folderOf.get(`${card.type}:${card.id}`) || "Other";
            let path = `${folder}/${card.fileName}`;
            for (let n = 2; used.has(path); n++) path = `${folder}/${card.fileName.replace(/\.pdf$/, "")}_${n}.pdf`;
            used.add(path);
            zip.file(path, card.pdf, { base64: true });
          }
          missing += result.missing.length;
          done += batch.length;
          setProgress({ done, total: holders.length });
        }
      };
      await Promise.all(Array.from({ length: PARALLEL_BATCHES }, worker));

      if (cancelled.current) {
        toast(t("idca.cancelled"));
        return;
      }
      setProgress({ done, total: holders.length, zipping: true });
      // PDFs are already compressed, so store them as they are
      const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${school.name.replace(/[^A-Za-z0-9 _-]+/g, "").trim() || "school"} ID cards.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(t("idca.zip_done", { n: holders.length - missing }));
      if (missing) toast.error(t("idca.zip_missing", { n: missing }));
    } catch (err) {
      toast.error(t("idca.zip_failed", { error: err instanceof Error ? err.message : String(err) }));
    } finally {
      setProgress(null);
    }
  };

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle className="h-5 w-5" /> {error}
      </div>
    );
  }
  if (!summary) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
      </div>
    );
  }

  const groups = [
    { label: t("idca.admins"), icon: ShieldCheck, count: summary.counts.admins, paid: summary.paid.admins },
    { label: t("idca.staff"), icon: Briefcase, count: summary.counts.staff, paid: summary.paid.staff },
    { label: t("idca.students"), icon: GraduationCap, count: summary.counts.students, paid: summary.paid.students },
  ];
  const accessOptions: { value: Access; label: string; hint: string }[] = [
    { value: "payments", label: t("idca.access_payments"), hint: t("idca.access_payments_d") },
    { value: "on", label: t("idca.access_on"), hint: t("idca.access_on_d") },
    { value: "off", label: t("idca.access_off"), hint: t("idca.access_off_d") },
  ];
  const total = summary.counts.admins + summary.counts.staff + summary.counts.students;

  return (
    <div className="space-y-6">
      {summary.session ? (
        <p className="text-sm font-semibold text-gray-600">{t("idca.session", { name: summary.session.name })}</p>
      ) : (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="h-5 w-5 shrink-0" /> {t("idca.no_session")}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {groups.map(({ label, icon: Icon, count, paid }) => (
          <div key={label} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-gray-500">
              <Icon className="h-4 w-4 text-[#053d26]" /> {label}
            </div>
            <p className="mt-2 text-3xl font-black text-gray-900">{count.toLocaleString()}</p>
            <p className="text-xs text-gray-500">{t("idca.paid_of", { paid: paid.toLocaleString() })}</p>
          </div>
        ))}
      </div>

      <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
        <h3 className="text-lg font-bold text-gray-900 mb-4">{t("idca.access")}</h3>
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t("idca.access")}>
          {accessOptions.map((o) => (
            <button
              key={o.value}
              role="radio"
              aria-checked={summary.access === o.value}
              disabled={savingAccess}
              onClick={() => summary.access !== o.value && setAccess(o.value)}
              className={`rounded-2xl border-2 p-4 text-left transition-colors disabled:opacity-60 ${
                summary.access === o.value ? "border-[#053d26] bg-green-50/60" : "border-gray-100 hover:border-gray-200"
              }`}
            >
              <span className="block font-bold text-gray-900">{o.label}</span>
              <span className="mt-1 block text-xs text-gray-500">{o.hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{t("idca.download_all")}</h3>
            <p className="text-sm text-gray-500 max-w-xl">{t("idca.download_all_d")}</p>
            <label className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={paidOnly}
                disabled={!!progress}
                onChange={(e) => setPaidOnly(e.target.checked)}
                className="h-4 w-4 accent-[#053d26]"
              />
              {t("idca.paid_only")}
            </label>
          </div>
          {progress ? (
            <button
              onClick={() => (cancelled.current = true)}
              disabled={progress.zipping}
              className="shrink-0 rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              {t("idca.cancel")}
            </button>
          ) : (
            <button
              onClick={downloadAll}
              disabled={total === 0}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#053d26] px-5 py-3 text-sm font-bold text-white hover:bg-[#042c1b] disabled:opacity-60"
            >
              <Download className="h-4 w-4" /> {t("idca.download_all")}
            </button>
          )}
        </div>
        {progress && (
          <div className="mt-5">
            <div className="h-2 overflow-hidden rounded-full bg-gray-100">
              <div className="h-full bg-[#053d26] transition-all" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs font-semibold text-gray-500">
              {progress.zipping ? t("idca.zipping") : t("idca.generating", { done: progress.done, total: progress.total })}
            </p>
          </div>
        )}
      </section>

      <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
        <h3 className="text-lg font-bold text-gray-900 mb-4">{t("idca.orders")}</h3>
        {summary.orders.length === 0 ? (
          <p className="text-sm text-gray-500">{t("idca.no_orders")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-gray-400">
                <tr>
                  <th className="py-2 pr-4">{t("idca.th_date")}</th>
                  <th className="py-2 pr-4">{t("idca.th_session")}</th>
                  <th className="py-2 pr-4">{t("idca.th_type")}</th>
                  <th className="py-2 pr-4">{t("idca.th_cards")}</th>
                  <th className="py-2 pr-4">{t("idca.th_total")}</th>
                  <th className="py-2">{t("idca.th_status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {summary.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4">{formatDate(o.paidAt || o.createdAt)}</td>
                    <td className="py-3 pr-4">{o.sessionName}</td>
                    <td className="py-3 pr-4">{o.type === "Physical" ? t("idca.physical") : t("idca.virtual")}</td>
                    <td className="py-3 pr-4">{(o.adminCount + o.staffCount + o.studentCount).toLocaleString()}</td>
                    <td className="py-3 pr-4 font-bold">{naira(o.totalAmount)}</td>
                    <td className="py-3">
                      <OrderStatus order={o} onChange={(u) => setSummary({ ...summary, orders: summary.orders.map((x) => (x.id === u.id ? u : x)) })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function IdCardsPage() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const [schools, setSchools] = useState<{ id: string; name: string }[]>([]);
  const [schoolId, setSchoolId] = useState(searchParams.get("school") || "");
  const [query, setQuery] = useState("");

  useEffect(() => {
    schoolApi
      .getAll()
      .then((list) =>
        setSchools(
          (list as { id: string; name: string }[])
            .map((s) => ({ id: s.id, name: s.name }))
            .sort((a, b) => a.name.localeCompare(b.name))
        )
      )
      .catch(() => {});
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? schools.filter((s) => s.name.toLowerCase().includes(q) || s.id === schoolId) : schools;
  }, [schools, query, schoolId]);

  const choose = useCallback((id: string) => {
    setSchoolId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("school", id);
    else url.searchParams.delete("school");
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-bold text-[#053d26]">
          <CreditCard className="h-7 w-7" /> {t("idca.title")}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{t("idca.subtitle")}</p>
      </div>

      <RecentPayments onOpenSchool={choose} />

      <PricesCard />

      <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-gray-900">{t("idca.school")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 focus-within:ring-2 focus-within:ring-[#053d26]">
            <Search className="h-4 w-4 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("idca.search_schools")}
              aria-label={t("idca.search_schools")}
              className="w-full bg-transparent py-3 text-sm outline-none"
            />
          </label>
          <select
            value={schoolId}
            onChange={(e) => choose(e.target.value)}
            aria-label={t("idca.school")}
            className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#053d26]"
          >
            <option value="">{t("idca.choose_school")}</option>
            {visible.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {schoolId && <SchoolCards key={schoolId} schoolId={schoolId} />}
    </div>
  );
}

export default function IdCardsPageWrapper() {
  return (
    <Suspense>
      <IdCardsPage />
    </Suspense>
  );
}
