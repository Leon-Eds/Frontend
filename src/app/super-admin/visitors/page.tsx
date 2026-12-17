"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChartColumn, Loader2, AlertCircle, RefreshCw, ShieldCheck, Users, Eye, Layers, Radio } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import { analyticsApi, VisitorRange, VisitorRow, VisitorStats } from "@/lib/api";

const RANGES: VisitorRange[] = ["today", "7d", "30d", "90d"];
const REFRESH_MS = 60_000;

/** Chart and list-bar colours, stepped separately for dark mode. */
const VIZ_STYLE = `
.vz { --vz-bar: #0f6e45; --vz-bar-hover: #0a5134; --vz-soft: rgba(15,110,69,.10); --vz-grid: #eef0ee; --vz-up: #047857; --vz-down: #b42318; }
html.dark .vz { --vz-bar: #3fb37f; --vz-bar-hover: #6dd3a3; --vz-soft: rgba(63,179,127,.16); --vz-grid: #2a2a2a; --vz-up: #4ade80; --vz-down: #f87171; }
`;

function flag(code: string) {
  return code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

export default function VisitorsPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const locale = localeFor(language);
  const [range, setRange] = useState<VisitorRange>("7d");
  const [stats, setStats] = useState<VisitorStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const nf = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const countryNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      return null;
    }
  }, [locale]);

  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("leoned_user") || "{}");
      if (!localStorage.getItem("leoned_token") || user.role !== "SuperAdmin") {
        router.push("/super-admin/login");
        return;
      }
    } catch {
      router.push("/super-admin/login");
      return;
    }
    let alive = true;
    // Callers set `loading` before changing range or retrying; a quiet refresh keeps the page as it is if it fails
    const fetchStats = (quiet: boolean) =>
      analyticsApi
        .getVisitorStats(range)
        .then(
          (data) => {
            if (!alive) return;
            setStats(data);
            setError(false);
          },
          () => {
            if (alive && !quiet) setError(true);
          }
        )
        .finally(() => {
          if (alive && !quiet) setLoading(false);
        });
    fetchStats(false);
    const timer = setInterval(() => fetchStats(true), REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [range, attempt, router]);

  const label = {
    pages: (k: string | null) => (k === "/" ? t("vis.home") : k || t("vis.unknown")),
    sources: (k: string | null) => k || t("vis.direct"),
    countries: (k: string | null) => (k ? `${flag(k)}  ${countryNames?.of(k) || k}` : t("vis.unknown")),
    devices: (k: string | null) => (k ? t(`vis.device.${k}`) : t("vis.unknown")),
    plain: (k: string | null) => k || t("vis.unknown"),
  };

  const totals = stats?.totals;
  const perVisitor = totals && totals.visitors ? totals.views / totals.visitors : 0;
  const isEmpty = stats && stats.totals.views === 0 && stats.previous.views === 0;

  return (
    <div className="vz max-w-7xl mx-auto space-y-6 pb-10 px-4 sm:px-6 lg:px-8 pt-4">
      <style>{VIZ_STYLE}</style>
      <PageHeader
        icon={ChartColumn}
        title={t("layout.nav.visitors")}
        subtitle={t("vis.subtitle")}
        actions={
          <div role="group" className="grid w-full grid-cols-4 gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-white/15 sm:flex sm:w-auto">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  if (r === range) return;
                  setLoading(true);
                  setRange(r);
                }}
                aria-pressed={range === r}
                className={`whitespace-nowrap rounded-xl px-2 sm:px-3.5 py-2 text-sm font-bold transition-colors ${
                  range === r ? "bg-white text-[#053d26]" : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                {t(`vis.range.${r}`)}
              </button>
            ))}
          </div>
        }
      />

      {loading && !stats ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      ) : error && !stats ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <p className="mt-3 text-gray-700">{t("vis.error")}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setAttempt((n) => n + 1);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#053d26] px-5 py-2.5 text-sm font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" /> {t("vis.retry")}
          </button>
        </div>
      ) : stats ? (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Tile icon={Users} label={t("vis.visitors")} value={nf.format(stats.totals.visitors)}
              delta={change(stats.totals.visitors, stats.previous.visitors)} t={t} nf={nf} />
            <Tile icon={Eye} label={t("vis.views")} value={nf.format(stats.totals.views)}
              delta={change(stats.totals.views, stats.previous.views)} t={t} nf={nf} />
            <Tile icon={Layers} label={t("vis.per_visitor")}
              value={new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(perVisitor)} t={t} nf={nf} />
            <Tile icon={Radio} label={t("vis.live_now")} value={nf.format(stats.liveVisitors)} note={t("vis.live_d")}
              live={stats.liveVisitors > 0} t={t} nf={nf} />
          </div>

          {isEmpty ? (
            <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
              <ChartColumn className="mx-auto h-9 w-9 text-gray-400" />
              <h2 className="mt-3 text-lg font-bold text-gray-900">{t("vis.empty")}</h2>
              <p className="mx-auto mt-1 max-w-md text-sm font-medium text-gray-500">{t("vis.empty_d")}</p>
            </div>
          ) : (
            <>
              <Chart stats={stats} locale={locale} nf={nf} t={t} />
              <div className="grid gap-6 lg:grid-cols-2">
                <Breakdown title={t("vis.pages")} rows={stats.pages} name={label.pages} mono t={t} nf={nf} />
                <Breakdown title={t("vis.sources")} rows={stats.sources} name={label.sources} t={t} nf={nf} />
                <Breakdown title={t("vis.countries")} rows={stats.countries} name={label.countries} t={t} nf={nf} />
                <Breakdown title={t("vis.devices")} rows={stats.devices} name={label.devices} t={t} nf={nf} />
                <Breakdown title={t("vis.browsers")} rows={stats.browsers} name={label.plain} t={t} nf={nf} />
                <Breakdown title={t("vis.os")} rows={stats.os} name={label.plain} t={t} nf={nf} />
              </div>
            </>
          )}

          <p className="flex items-start gap-2 text-xs font-medium text-gray-500">
            <ShieldCheck className="mt-px h-4 w-4 shrink-0" />
            {t("vis.privacy")}
          </p>
        </div>
      ) : null}
    </div>
  );
}

type T = (key: string, vars?: Record<string, string | number>) => string;

function change(now: number, before: number): number | null {
  if (!before) return null;
  return (now - before) / before;
}

function Tile({ icon: Icon, label, value, delta, note, live, t }: {
  icon: typeof Users; label: string; value: string; delta?: number | null; note?: string; live?: boolean; t: T; nf: Intl.NumberFormat;
}) {
  const pct = delta == null ? null : `${delta > 0 ? "+" : ""}${Math.round(delta * 100)}%`;
  return (
    <div className="bg-white rounded-3xl border border-gray-100 p-5 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
      <div className="flex items-center gap-2 text-sm font-bold text-gray-500">
        <Icon className="h-4 w-4" />
        {label}
        {live && <span className="ml-auto h-2.5 w-2.5 rounded-full animate-pulse" style={{ background: "var(--vz-up)" }} aria-hidden="true" />}
      </div>
      <div className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 tabular-nums">{value}</div>
      <div className="mt-1 min-h-5 text-xs font-semibold text-gray-500">
        {note ??
          (delta === undefined ? null : pct == null ? t("vis.no_prev") : (
            <span>
              <span style={{ color: delta! > 0 ? "var(--vz-up)" : delta! < 0 ? "var(--vz-down)" : undefined }}>
                {delta! > 0 ? "▲" : delta! < 0 ? "▼" : ""} {t("vis.vs_prev", { pct: pct })}
              </span>
            </span>
          ))}
      </div>
    </div>
  );
}

/** One bar per day (or hour, for today) of unique visitors, with a hover tooltip and a hidden table for screen readers. */
function Chart({ stats, locale, nf, t }: { stats: VisitorStats; locale: string; nf: Intl.NumberFormat; t: T }) {
  const [hover, setHover] = useState<number | null>(null);
  const series = stats.series;
  const max = Math.max(1, ...series.map((s) => s.visitors));
  const top = niceCeil(max);
  const hourly = stats.unit === "hour";

  const fmt = (bucket: string, long = false) => {
    // Buckets are already Nigerian local time; format them as UTC so the browser's zone doesn't shift them
    const d = new Date(`${bucket}:00:00Z`);
    return hourly
      ? new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" }).format(d)
      : new Intl.DateTimeFormat(locale, long ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  };
  const every = Math.ceil(series.length / 7);
  const active = hover == null ? null : series[hover];

  return (
    <section className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-bold text-gray-900">{t(hourly ? "vis.chart_hour" : "vis.chart_day")}</h2>
        <p className="text-xs font-semibold text-gray-500 tabular-nums min-h-4" aria-live="polite">
          {active ? `${fmt(active.bucket, true)} · ${t("vis.tip", { visitors: nf.format(active.visitors), views: nf.format(active.views) })}` : ""}
        </p>
      </div>

      <div className="mt-5 flex gap-3" aria-hidden="true">
        <div className="flex h-52 flex-col justify-between text-right text-[11px] font-semibold text-gray-400 tabular-nums">
          <span>{nf.format(top)}</span>
          <span>{nf.format(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative flex-1 min-w-0">
          <div className="absolute inset-x-0 top-[6px] border-t" style={{ borderColor: "var(--vz-grid)" }} />
          <div className="absolute inset-x-0 top-1/2 border-t" style={{ borderColor: "var(--vz-grid)" }} />
          <div className="relative flex h-52 items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {series.map((s, i) => (
              <div
                key={s.bucket}
                className="relative flex h-full flex-1 items-end"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              >
                <div
                  className="w-full rounded-t-[4px] transition-colors"
                  style={{
                    height: s.visitors ? `${Math.max(2, (s.visitors / top) * 100)}%` : 0,
                    background: hover === i ? "var(--vz-bar-hover)" : "var(--vz-bar)",
                    maxWidth: 48,
                    margin: "0 auto",
                  }}
                />
                {hover === i && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
                    style={{ bottom: `calc(${(s.visitors / top) * 100}% + 6px)` }}>
                    {fmt(s.bucket, true)}: {nf.format(s.visitors)}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 border-t border-gray-200" />
          <div className="mt-1.5 flex gap-[2px] text-[11px] font-semibold text-gray-400">
            {series.map((s, i) => (
              <span key={s.bucket} className="flex-1 overflow-visible whitespace-nowrap text-center">
                {i % every === 0 ? fmt(s.bucket) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>{t(hourly ? "vis.chart_hour" : "vis.chart_day")}</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">{t("vis.visitors")}</th><th scope="col">{t("vis.views")}</th></tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.bucket}><th scope="row">{fmt(s.bucket, true)}</th><td>{s.visitors}</td><td>{s.views}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function niceCeil(n: number) {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * pow >= n)!;
  return step * pow;
}

function Breakdown({ title, rows, name, mono, t, nf }: {
  title: string; rows: VisitorRow[]; name: (k: string | null) => string; mono?: boolean; t: T; nf: Intl.NumberFormat;
}) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <section className="bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        <span className="text-xs font-bold text-gray-400">{t("vis.visitors")}</span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-6 text-sm font-medium text-gray-500">{t("vis.none")}</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {rows.map((r) => (
            <li key={r.key ?? "_none"} className="relative flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm">
              <span className="absolute inset-y-0 left-0 rounded-lg" style={{ width: `${(r.visitors / max) * 100}%`, background: "var(--vz-soft)" }} aria-hidden="true" />
              <span className={`relative truncate text-gray-800 ${mono && r.key && r.key !== "/" ? "font-mono text-[13px]" : "font-semibold"}`} title={name(r.key)}>
                {name(r.key)}
              </span>
              <span className="relative shrink-0 font-bold text-gray-900 tabular-nums">{nf.format(r.visitors)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
