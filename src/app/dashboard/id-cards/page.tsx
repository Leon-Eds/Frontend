"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { AlertCircle, Briefcase, CheckCircle2, CreditCard, GraduationCap, Loader2, Printer, ShieldCheck, Smartphone } from "lucide-react";
import { idCardApi, formatDate, IdCardHolderType, IdCardOrder, IdCardOrderType, IdCardQuote } from "@/lib/api";
import { useLanguage } from "@/components/LanguageProvider";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

type Verified = { state: "checking" } | { state: "done"; order: IdCardOrder } | { state: "error"; message: string };

/** Shown after Paystack sends the admin back with ?reference=… */
function PaymentResult({ result, onRetry }: { result: Verified; onRetry: () => void }) {
  const { t } = useLanguage();
  if (result.state === "checking") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-5 text-sm font-semibold text-gray-700 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin text-[#053d26]" /> {t("idp.checking")}
      </div>
    );
  }
  if (result.state === "done" && result.order.status === "Paid") {
    const cards = result.order.adminCount + result.order.staffCount + result.order.studentCount;
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-800">
        <CheckCircle2 className="h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">{t("idp.paid_title", { n: cards.toLocaleString() })}</p>
          <p className="mt-1">{result.order.type === "Physical" ? t("idp.paid_physical") : t("idp.paid_virtual")}</p>
        </div>
      </div>
    );
  }
  const failed = result.state === "done" && result.order.status === "Failed";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <AlertCircle className="h-5 w-5 shrink-0" />
        {result.state === "error" ? result.message : failed ? t("idp.failed") : t("idp.pending")}
      </p>
      {!failed && (
        <button onClick={onRetry} className="shrink-0 rounded-xl border border-amber-300 bg-white px-4 py-2 font-bold text-amber-800 hover:bg-amber-100">
          {t("idp.check_again")}
        </button>
      )}
    </div>
  );
}

function PayForIdCards() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const [quote, setQuote] = useState<IdCardQuote | null>(null);
  const [error, setError] = useState("");
  const [type, setType] = useState<IdCardOrderType>("Virtual");
  const [paying, setPaying] = useState(false);
  // Groups to pay for; null until the admin changes it, meaning every group with unpaid cards
  const [chosen, setChosen] = useState<Set<IdCardHolderType> | null>(null);
  const [verified, setVerified] = useState<Verified | null>(null);
  const reference = useRef(searchParams.get("reference") || searchParams.get("trxref") || "");
  const latestLoad = useRef(0);

  // Only the newest request wins, so a slow first load can't overwrite the figures after a payment
  const load = useCallback(() => {
    const id = ++latestLoad.current;
    idCardApi
      .getQuote()
      .then((q) => id === latestLoad.current && setQuote(q))
      .catch((err) => id === latestLoad.current && setError(err instanceof Error ? err.message : t("idp.load_failed")));
  }, [t]);

  const verify = useCallback(() => {
    if (!reference.current) return;
    setVerified({ state: "checking" });
    idCardApi
      .verifyOrder(reference.current)
      .then((order) => {
        setVerified({ state: "done", order });
        if (order.status === "Paid") load();
      })
      .catch((err) => setVerified({ state: "error", message: err instanceof Error ? err.message : String(err) }));
  }, [load]);

  useEffect(() => {
    load();
    if (reference.current) {
      verify();
      // Keep the reference out of the address bar so a refresh doesn't look like a new payment
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [load, verify]);

  const pay = async () => {
    setPaying(true);
    try {
      const { authorizationUrl } = await idCardApi.createOrder(type, [...selected]);
      window.location.assign(authorizationUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setPaying(false);
    }
  };

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle className="h-5 w-5" /> {error}
      </div>
    );
  }

  const price = quote ? (type === "Physical" ? quote.prices.physical : quote.prices.virtual) : 0;
  const groups = quote?.counts
    ? [
        { key: "Admin" as const, label: t("idca.admins"), icon: ShieldCheck, ...quote.counts.admins },
        { key: "Staff" as const, label: t("idp.staff"), icon: Briefcase, ...quote.counts.staff },
        { key: "Student" as const, label: t("idca.students"), icon: GraduationCap, ...quote.counts.students },
      ]
    : [];
  const selected = chosen ?? new Set(groups.filter((g) => g.total > g.paid).map((g) => g.key));
  const toggle = (key: IdCardHolderType) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setChosen(next);
  };
  const toPay = groups.reduce((n, g) => n + (selected.has(g.key) ? g.total - g.paid : 0), 0);
  const types: { value: IdCardOrderType; label: string; hint: string; icon: typeof Smartphone; price: number }[] = quote
    ? [
        { value: "Virtual", label: t("idca.virtual"), hint: t("idp.virtual_d"), icon: Smartphone, price: quote.prices.virtual },
        { value: "Physical", label: t("idca.physical"), hint: t("idp.physical_d"), icon: Printer, price: quote.prices.physical },
      ]
    : [];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-bold text-[#053d26]">
          <CreditCard className="h-7 w-7" /> {t("idp.title")}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{t("idp.subtitle")}</p>
      </div>

      {verified && <PaymentResult result={verified} onRetry={verify} />}

      {!quote ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
        </div>
      ) : !quote.session ? (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="h-5 w-5 shrink-0" /> {t("idp.no_session")}
        </p>
      ) : (
        <>
          {quote.access === "on" && (
            <p className="flex items-start gap-2 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" /> {t("idp.access_on")}
            </p>
          )}
          {quote.access === "off" && (
            <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <AlertCircle className="h-5 w-5 shrink-0" /> {t("idp.access_off")}
            </p>
          )}

          <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">{t("idp.choose_type")}</h2>
            <p className="mb-5 text-sm text-gray-500">{t("idp.session", { name: quote.session.name })}</p>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("idp.choose_type")}>
              {types.map((o) => (
                <button
                  key={o.value}
                  role="radio"
                  aria-checked={type === o.value}
                  onClick={() => setType(o.value)}
                  className={`rounded-2xl border-2 p-5 text-left transition-colors ${
                    type === o.value ? "border-[#053d26] bg-green-50/60" : "border-gray-100 hover:border-gray-200"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-bold text-gray-900">
                      <o.icon className="h-5 w-5 text-[#053d26]" /> {o.label}
                    </span>
                    <span className="font-black text-[#053d26]">{t("idp.per_card", { price: naira(o.price) })}</span>
                  </span>
                  <span className="mt-2 block text-xs text-gray-500">{o.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">{t("idp.summary")}</h2>
            <p className="mb-4 text-sm text-gray-500">{t("idp.choose_groups")}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-gray-400">
                  <tr>
                    <th className="py-2 pr-4">{t("idp.th_group")}</th>
                    <th className="py-2 pr-4 text-right">{t("idp.th_people")}</th>
                    <th className="py-2 pr-4 text-right">{t("idp.th_paid")}</th>
                    <th className="py-2 pr-4 text-right">{t("idp.th_to_pay")}</th>
                    <th className="py-2 text-right">{t("idca.th_total")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {groups.map(({ key, label, icon: Icon, total, paid }) => {
                    const unpaid = total - paid;
                    const on = selected.has(key) && unpaid > 0;
                    return (
                      <tr key={key} className={on ? "" : "text-gray-400"}>
                        <td className="py-3 pr-4">
                          <label className={`flex items-center gap-3 font-bold ${unpaid > 0 ? "cursor-pointer" : ""} ${on ? "text-gray-900" : ""}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={unpaid === 0}
                              onChange={() => toggle(key)}
                              className="h-4 w-4 accent-[#053d26]"
                            />
                            <Icon className={`h-4 w-4 ${on ? "text-[#053d26]" : ""}`} /> {label}
                          </label>
                        </td>
                        <td className="py-3 pr-4 text-right">{total.toLocaleString()}</td>
                        <td className="py-3 pr-4 text-right">{paid.toLocaleString()}</td>
                        <td className="py-3 pr-4 text-right">
                          {on ? `${unpaid.toLocaleString()} × ${naira(price)}` : unpaid === 0 ? t("idp.group_paid") : t("idp.not_selected")}
                        </td>
                        <td className="py-3 text-right font-bold">{naira(on ? unpaid * price : 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200">
                    <td className="pt-4 pr-4 font-bold text-gray-900" colSpan={3}>
                      {t("idp.total")}
                    </td>
                    <td className="pt-4 pr-4 text-right font-bold">{toPay.toLocaleString()}</td>
                    <td className="pt-4 text-right text-xl font-black text-[#053d26]">{naira(toPay * price)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {quote.unpaidCount === 0 ? (
              <p className="mt-6 flex items-center gap-2 rounded-2xl bg-green-50 p-4 text-sm font-semibold text-green-800">
                <CheckCircle2 className="h-5 w-5" /> {t("idp.all_paid")}
              </p>
            ) : (
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-500 max-w-md">{t("idp.pay_note")}</p>
                <button
                  onClick={pay}
                  disabled={paying || price <= 0 || toPay === 0}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#053d26] px-6 py-3 text-sm font-bold text-white hover:bg-[#042c1b] disabled:opacity-60"
                >
                  {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                  {toPay === 0 ? t("idp.pick_group") : t("idp.pay", { amount: naira(toPay * price) })}
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {quote && quote.orders.length > 0 && (
        <section className="rounded-[2rem] border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-gray-900">{t("idp.history")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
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
                {quote.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4">{formatDate(o.paidAt || o.createdAt)}</td>
                    <td className="py-3 pr-4">{o.sessionName}</td>
                    <td className="py-3 pr-4">{o.type === "Physical" ? t("idca.physical") : t("idca.virtual")}</td>
                    <td className="py-3 pr-4">{(o.adminCount + o.staffCount + o.studentCount).toLocaleString()}</td>
                    <td className="py-3 pr-4 font-bold">{naira(o.totalAmount)}</td>
                    <td className="py-3">{t(`idca.status_${o.status === "Paid" && o.type === "Physical" ? o.printStatus : o.status}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PayForIdCardsPage() {
  return (
    <Suspense>
      <PayForIdCards />
    </Suspense>
  );
}
