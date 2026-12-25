"use client";

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useSchoolBrand, useFestive, schoolLogo, termWeek } from "./useSchoolBrand";
import { Garland } from "@/components/festive/Festive";

/**
 * The branded band at the top of a dashboard page: icon, small label, title, subtitle and the
 * page's main buttons, in the school's colour (dark green by default, like the sidebar), with the
 * school's crest faintly in the corner. Buttons inside should be light (e.g. bg-white
 * text-[#053d26]) to stand out.
 */
const BACK_CLASS =
  "mt-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20 transition-colors";

export default function PageHeader({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  actions,
  back,
  className = "",
  children,
  school = false,
}: {
  icon: ComponentType<{ className?: string }>;
  eyebrow?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A back button before the icon: a link, or a click handler (e.g. router.back) */
  back?: { label: string; href?: string; onClick?: () => void };
  /** Extra classes for the band, e.g. print:hidden */
  className?: string;
  /** Optional extra row under the title, e.g. quick stats */
  children?: ReactNode;
  /** Home pages: the school's name as the label (unless one is given) and its motto under the subtitle */
  school?: boolean;
}) {
  const brand = useSchoolBrand();
  const festive = useFestive();
  const crest = schoolLogo(brand);
  const label = eyebrow ?? (school && brand?.name ? brand.name : undefined);
  const motto = school ? brand?.motto : "";
  const { t } = useLanguage();
  const termKey: Record<string, string> = { First: "rc.term_first", "1": "rc.term_first", Second: "rc.term_second", "2": "rc.term_second", Third: "rc.term_third", "3": "rc.term_third" };
  const term = school && brand?.term ? (termKey[brand.term.number] ? t(termKey[brand.term.number]) : t("rc.term_n", { n: brand.term.number })) : "";
  const week = school ? termWeek(brand?.term ?? null) : null;
  const calendar = school && brand?.session ? [brand.session, term, week ? t("layout.week_n", { n: week }) : ""].filter(Boolean).join(" · ") : "";
  return (
    <div className={`page-band relative overflow-hidden rounded-[2rem] px-6 py-7 sm:px-10 sm:py-9 text-white shadow-lg shadow-green-950/15 ${className}`}>
      {/* Decoration */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-[#f0a35e]/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-emerald-300/10 blur-3xl" />
      {festive && (
        <>
          <div aria-hidden className="festive-snow pointer-events-none absolute inset-0 opacity-70" />
          <Garland hanging className="absolute top-0 right-0 hidden h-20 w-[min(26rem,60%)] sm:block" />
        </>
      )}
      {crest ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={crest}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -right-10 -bottom-16 h-64 w-64 object-contain opacity-[0.13] mix-blend-luminosity [mask-image:radial-gradient(closest-side,black_55%,transparent)]"
        />
      ) : (
        <Icon aria-hidden className="pointer-events-none absolute -right-6 -bottom-10 h-48 w-48 text-white/[0.06] rotate-[-12deg]" />
      )}

      <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
        <div className="flex flex-[1_1_26rem] items-start gap-4 sm:gap-5 min-w-0">
          {back &&
            (back.href ? (
              <Link href={back.href} aria-label={back.label} title={back.label} className={BACK_CLASS}>
                <ArrowLeft className="h-5 w-5" />
              </Link>
            ) : (
              <button type="button" onClick={back.onClick} aria-label={back.label} title={back.label} className={BACK_CLASS}>
                <ArrowLeft className="h-5 w-5" />
              </button>
            ))}
          <div className={`${back ? "hidden sm:flex" : "flex"} h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur-sm`}>
            <Icon className="h-7 w-7 text-[#f0a35e]" />
          </div>
          <div className="min-w-0">
            {(label || calendar) && (
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {label && (
                  <span className="inline-block rounded-full bg-white/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white/85">
                    {label}
                  </span>
                )}
                {/* The school's own calendar: current session, term and week */}
                {calendar && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/75">
                    <CalendarDays className="h-3.5 w-3.5 text-[#f0a35e]" />
                    {calendar}
                  </span>
                )}
              </div>
            )}
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white/80">{subtitle}</p>}
            {motto && <p className="mt-2 text-sm italic font-medium text-[#f6c899]">&ldquo;{motto}&rdquo;</p>}
          </div>
        </div>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-3 [&>div]:flex-wrap">{actions}</div>}
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </div>
  );
}
