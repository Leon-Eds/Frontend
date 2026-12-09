import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * The branded band at the top of a dashboard page: icon, small label, title, subtitle and the
 * page's main buttons, on the same dark green as the sidebar. Buttons inside should be light
 * (e.g. bg-white text-[#053d26]) to stand out.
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
}) {
  return (
    <div className={`relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#053d26] via-[#064a2e] to-[#0a6642] px-6 py-7 sm:px-10 sm:py-9 text-white shadow-lg shadow-green-950/15 ${className}`}>
      {/* Decoration */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-[#f0a35e]/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-emerald-300/10 blur-3xl" />
      <Icon aria-hidden className="pointer-events-none absolute -right-6 -bottom-10 h-48 w-48 text-white/[0.06] rotate-[-12deg]" />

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
            {eyebrow && (
              <span className="mb-2 inline-block rounded-full bg-white/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-green-100">
                {eyebrow}
              </span>
            )}
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-green-100/90">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-3 [&>div]:flex-wrap">{actions}</div>}
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </div>
  );
}
