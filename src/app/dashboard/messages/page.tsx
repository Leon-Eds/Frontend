"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2, Lock, MessageSquare, MessagesSquare, PenSquare, Search, Send, ShieldCheck, X } from "lucide-react";
import {
  messagingApi,
  MESSAGES_READ_EVENT,
  type ChatMessage,
  type ConversationDetail,
  type ConversationSummary,
  type MessageContact,
  type MessagePerson,
  type RelationshipTag,
} from "@/lib/api";
import { useLanguage, localeFor } from "@/components/LanguageProvider";
import PageHeader from "@/components/layout/PageHeader";

const MAX_LENGTH = 2000;
const LIST_POLL_MS = 20000;
const THREAD_POLL_MS = 10000;

type T = (key: string, vars?: Record<string, string | number>) => string;

/** "English Teacher, Form Teacher", "School admin", "Student, JSS 2A", ... in the user's language. */
function formatTag(t: T, tag: RelationshipTag | null): string {
  if (!tag) return "";
  switch (tag.role) {
    case "SchoolAdmin":
      return t("msg.tag.admin");
    case "Bursar":
      return t("msg.tag.bursar");
    case "AttendanceOfficer":
      return t("msg.tag.officer");
    case "Teacher": {
      const parts = (tag.subjects || []).map((subject) => t("msg.tag.subject_teacher", { subject }));
      if (tag.formTeacher) parts.push(t("msg.tag.form_teacher"));
      for (const c of tag.formClasses || []) parts.push(t("msg.tag.form_teacher_of", { class: c }));
      return parts.length ? parts.join(", ") : t("msg.tag.teacher");
    }
    case "Student": {
      const base = tag.className ? t("msg.tag.student_in", { class: tag.className }) : t("msg.tag.student");
      return tag.yourFormClass ? `${base} · ${t("msg.tag.your_form_class")}` : base;
    }
    default:
      return "";
  }
}

function Avatar({ person, size = "h-10 w-10" }: { person: Pick<MessagePerson, "name" | "avatarUrl">; size?: string }) {
  const initials = person.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  if (person.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.avatarUrl} alt="" className={`${size} shrink-0 rounded-full object-cover bg-gray-100`} />;
  }
  return (
    <div className={`${size} shrink-0 rounded-full bg-[#053d26]/10 text-[#053d26] flex items-center justify-center text-sm font-bold`}>
      {initials || "?"}
    </div>
  );
}

function PersonLine({ person, t }: { person: MessagePerson; t: T }) {
  const tag = formatTag(t, person.tag);
  return (
    <div className="min-w-0">
      <p className="truncate font-bold text-gray-900">{person.name || t("msg.former")}</p>
      {tag && <p className="truncate text-xs font-semibold text-[#b05e1c]">{tag}</p>}
    </div>
  );
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function dayLabel(t: T, locale: string, d: Date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, today)) return t("msg.today");
  if (sameDay(d, yesterday)) return t("msg.yesterday");
  return d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function shortTime(locale: string, iso: string) {
  const d = new Date(iso);
  return sameDay(d, new Date())
    ? d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** Pick someone to message: only people the rules allow are listed. */
function NewMessageDialog({ onPick, onClose }: { onPick: (c: MessageContact) => void; onClose: () => void }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<MessageContact[] | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    const timer = setTimeout(() => {
      messagingApi
        .getContacts(query.trim())
        .then((c) => id === latest.current && (setContacts(c), setError("")))
        .catch((err) => id === latest.current && setError(err instanceof Error ? err.message : t("msg.load_failed")));
    }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [query, t]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("msg.who")}
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 p-5">
          <h2 className="text-lg font-bold text-gray-900">{t("msg.who")}</h2>
          <button onClick={onClose} aria-label={t("msg.close")} className="rounded-lg p-1 text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 border-b border-gray-100">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("msg.search_people")}
              className="w-full rounded-xl border border-gray-200 py-2.5 pl-9 pr-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {error ? (
            <p className="flex items-center gap-2 p-4 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" /> {error}
            </p>
          ) : contacts === null ? (
            <div className="flex justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
            </div>
          ) : contacts.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">{query ? t("msg.no_matches") : t("msg.no_contacts")}</p>
          ) : (
            contacts.map((c) => (
              <button
                key={c.id}
                onClick={() => onPick(c)}
                className="flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-gray-50"
              >
                <Avatar person={c} />
                <PersonLine person={c} t={t} />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/** The open conversation, or a draft to someone the user hasn't written to yet. */
function Thread({
  conversationId,
  draftTo,
  onBack,
  onStarted,
  onActivity,
}: {
  conversationId: string | null;
  draftTo: MessagePerson | null;
  onBack: () => void;
  onStarted: (id: string) => void;
  onActivity: () => void;
}) {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastSeenId = useRef<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    if (!conversationId) return;
    const id = ++latest.current;
    messagingApi
      .getConversation(conversationId)
      .then((d) => {
        if (id !== latest.current) return;
        setDetail(d);
        setError("");
        // Older pages already loaded stay; only the first load decides whether there are more
        setHasOlder((prev) => (lastSeenId.current === null ? d.hasMore : prev));
        const newest = d.messages[d.messages.length - 1];
        if (newest && newest.id !== lastSeenId.current) {
          lastSeenId.current = newest.id;
          if (newest.senderId === d.other.id) {
            messagingApi
              .markRead(conversationId)
              .then(() => window.dispatchEvent(new Event(MESSAGES_READ_EVENT)))
              .catch(() => {});
          }
          requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "end" }));
        }
      })
      .catch((err) => id === latest.current && setError(err instanceof Error ? err.message : t("msg.load_failed")));
  }, [conversationId, t]);

  // Each conversation gets its own Thread (keyed by ID), so this runs once per conversation
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!conversationId) return;
    const timer = setInterval(() => document.visibilityState === "visible" && load(), THREAD_POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [conversationId, load]);

  const loadOlder = async () => {
    const all = [...older, ...(detail?.messages || [])];
    if (!conversationId || all.length === 0) return;
    setLoadingOlder(true);
    try {
      const page = await messagingApi.getConversation(conversationId, all[0].createdAt);
      setOlder((prev) => [...page.messages, ...prev]);
      setHasOlder(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("msg.load_failed"));
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError("");
    try {
      if (conversationId) {
        await messagingApi.send(conversationId, body);
        setText("");
        load();
      } else if (draftTo) {
        const res = await messagingApi.startConversation(draftTo.id, body);
        setText("");
        onStarted(res.conversationId);
      }
      onActivity();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : t("msg.send_failed"));
      load(); // the rules may have changed; show why
    } finally {
      setSending(false);
    }
  };

  const other = detail?.other ?? draftTo;
  const messages = [...older, ...(detail?.messages || [])];
  const canReply = conversationId ? detail?.canReply ?? false : !!draftTo;
  const left = MAX_LENGTH - text.length;

  if (!other) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        {error ? (
          <p className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" /> {error}
          </p>
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
        <button onClick={onBack} aria-label={t("msg.back")} className="rounded-lg p-1 text-gray-500 hover:text-gray-800 lg:hidden">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <Avatar person={other} />
        <PersonLine person={other} t={t} />
      </div>

      <div className="chat-wallpaper flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2">
        {hasOlder && (
          <div className="flex justify-center pb-2">
            <button
              onClick={loadOlder}
              disabled={loadingOlder}
              className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-60"
            >
              {loadingOlder ? <Loader2 className="h-4 w-4 animate-spin" /> : t("msg.older")}
            </button>
          </div>
        )}
        {!conversationId && <p className="py-8 text-center text-sm text-gray-500">{t("msg.draft_hint")}</p>}
        {messages.map((m, i) => {
          const mine = m.senderId !== other.id;
          const d = new Date(m.createdAt);
          const prev = messages[i - 1];
          const newDay = !prev || !sameDay(new Date(prev.createdAt), d);
          return (
            <div key={m.id}>
              {newDay && (
                <p className="py-3 text-center">
                  <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gray-500 shadow-sm ring-1 ring-gray-100">
                    {dayLabel(t, locale, d)}
                  </span>
                </p>
              )}
              <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    mine ? "rounded-br-md bg-[#053d26] text-white" : "rounded-bl-md border border-gray-100 bg-white text-gray-900"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-right text-[10px] ${mine ? "text-green-200" : "text-gray-400"}`}>
                    {d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && conversationId && (
        <p className="flex items-center gap-2 border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </p>
      )}

      {conversationId && detail && !canReply ? (
        <div className="flex items-start gap-2 border-t border-gray-100 bg-gray-50 px-4 py-4 text-sm text-gray-600">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          {t(`msg.blocked.${detail.blockedReason || "not_allowed"}`)}
        </div>
      ) : (
        <div className="border-t border-gray-100 p-3">
          {sendError && (
            <p className="mb-2 flex items-center gap-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4" /> {sendError}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={Math.min(5, Math.max(1, text.split("\n").length))}
              placeholder={t("msg.type")}
              aria-label={t("msg.type")}
              className="flex-1 resize-none rounded-2xl border border-gray-200 px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
            />
            <button
              onClick={send}
              disabled={!text.trim() || sending}
              aria-label={t("msg.send")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#053d26] text-white hover:bg-[#095838] disabled:opacity-40"
            >
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
          {left <= 200 && <p className="mt-1 pl-2 text-[11px] text-gray-400">{t("msg.limit", { n: left })}</p>}
        </div>
      )}
    </div>
  );
}

function Messages() {
  const { t, language } = useLanguage();
  const locale = localeFor(language);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const openId = searchParams.get("c");
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [picking, setPicking] = useState(false);
  const [draftTo, setDraftTo] = useState<MessagePerson | null>(null);
  const latest = useRef(0);

  const loadList = useCallback(() => {
    const id = ++latest.current;
    messagingApi
      .getConversations()
      .then((c) => id === latest.current && (setConversations(c), setError("")))
      .catch((err) => id === latest.current && setError(err instanceof Error ? err.message : t("msg.load_failed")));
  }, [t]);

  useEffect(() => {
    loadList();
    const timer = setInterval(() => document.visibilityState === "visible" && loadList(), LIST_POLL_MS);
    window.addEventListener("focus", loadList);
    window.addEventListener(MESSAGES_READ_EVENT, loadList);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", loadList);
      window.removeEventListener(MESSAGES_READ_EVENT, loadList);
    };
  }, [loadList]);

  const open = (id: string | null) => {
    setDraftTo(null);
    router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false });
  };

  const pick = (c: MessageContact) => {
    setPicking(false);
    if (c.conversationId) open(c.conversationId);
    else {
      router.replace(pathname, { scroll: false });
      setDraftTo(c);
    }
  };

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!conversations || !q) return conversations;
    return conversations.filter((c) => c.other.name.toLowerCase().includes(q) || formatTag(t, c.other.tag).toLowerCase().includes(q));
  }, [conversations, filter, t]);

  // A draft to someone new takes over from whatever conversation the URL still points at
  const activeId = draftTo ? null : openId;
  const threadOpen = !!activeId || !!draftTo;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-6">
      <PageHeader
        icon={MessagesSquare}
        eyebrow={t("msg.eyebrow")}
        title={t("msg.title")}
        subtitle={t("msg.subtitle")}
        actions={
          <button
            onClick={() => setPicking(true)}
            className="flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#053d26] shadow-md hover:bg-green-50 transition-colors"
          >
            <PenSquare className="h-4 w-4" /> {t("msg.new")}
          </button>
        }
      />

      <div className="flex h-[calc(100dvh-18rem)] min-h-[460px] overflow-hidden rounded-[2rem] border border-gray-100 bg-white shadow-xl shadow-green-950/5">
        {/* Conversation list */}
        <aside className={`${threadOpen ? "hidden lg:flex" : "flex"} w-full lg:w-80 shrink-0 flex-col border-r border-gray-100 bg-gradient-to-b from-[#053d26]/[0.03] to-transparent`}>
          <div className="p-3 border-b border-gray-100">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t("msg.search")}
                className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#053d26]"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {error && !conversations ? (
              <p className="flex items-center gap-2 p-4 text-sm text-red-700">
                <AlertCircle className="h-4 w-4" /> {error}
              </p>
            ) : !shown ? (
              <div className="flex justify-center p-8">
                <Loader2 className="h-6 w-6 animate-spin text-[#053d26]" />
              </div>
            ) : shown.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center text-sm text-gray-500">
                {!filter && (
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#053d26]/5 text-[#053d26]">
                    <MessageSquare className="h-6 w-6" />
                  </div>
                )}
                <p className="font-semibold text-gray-700">{filter ? t("msg.no_matches") : t("msg.empty_list")}</p>
                {!filter && <p className="mt-1">{t("msg.empty_list_start")}</p>}
              </div>
            ) : (
              shown.map((c) => {
                const active = c.id === activeId;
                const last = c.lastMessage;
                const fromMe = last && last.senderId !== c.other.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => open(c.id)}
                    className={`flex w-full items-start gap-3 border-b border-gray-50 border-l-4 px-4 py-3 text-left transition-colors ${
                      active ? "border-l-[#053d26] bg-[#053d26]/[0.06]" : "border-l-transparent hover:bg-white"
                    }`}
                  >
                    <Avatar person={c.other} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={`truncate text-sm ${c.unread ? "font-extrabold text-gray-900" : "font-bold text-gray-800"}`}>
                          {c.other.name || t("msg.former")}
                        </p>
                        <span className="shrink-0 text-[11px] text-gray-400">{shortTime(locale, c.lastMessageAt)}</span>
                      </div>
                      <p className="truncate text-[11px] font-semibold text-[#b05e1c]">{formatTag(t, c.other.tag)}</p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <p className={`flex-1 truncate text-xs ${c.unread ? "font-semibold text-gray-800" : "text-gray-500"}`}>
                          {last ? `${fromMe ? t("msg.you") : ""}${last.body}` : ""}
                        </p>
                        {c.unread > 0 && (
                          <span className="shrink-0 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">{c.unread}</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Open conversation */}
        <section className={`${threadOpen ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
          {threadOpen ? (
            <Thread
              key={draftTo ? `draft-${draftTo.id}` : activeId!}
              conversationId={activeId}
              draftTo={draftTo}
              onBack={() => open(null)}
              onStarted={(id) => open(id)}
              onActivity={loadList}
            />
          ) : (
            <div className="chat-wallpaper flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center">
              {/* Two overlapping chat bubbles */}
              <div aria-hidden className="relative h-28 w-36">
                <div className="absolute left-0 top-0 flex h-16 w-24 items-center justify-center rounded-2xl rounded-bl-md bg-white shadow-md ring-1 ring-gray-100">
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-12 rounded-full bg-gray-200" />
                    <div className="h-1.5 w-8 rounded-full bg-gray-200" />
                  </div>
                </div>
                <div className="absolute bottom-0 right-0 flex h-16 w-24 items-center justify-center rounded-2xl rounded-br-md bg-gradient-to-br from-[#053d26] to-[#0a6642] shadow-lg shadow-green-900/20">
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-12 rounded-full bg-white/50" />
                    <div className="h-1.5 w-6 rounded-full bg-[#f0a35e]" />
                  </div>
                </div>
              </div>
              <div>
                <p className="font-bold text-gray-800">{t("msg.pick")}</p>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-gray-500">
                  <ShieldCheck className="h-4 w-4 text-[#053d26]" /> {t("msg.private_note")}
                </p>
              </div>
              <button
                onClick={() => setPicking(true)}
                className="flex items-center gap-2 rounded-xl bg-[#053d26] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#095838]"
              >
                <PenSquare className="h-4 w-4" /> {t("msg.new")}
              </button>
            </div>
          )}
        </section>
      </div>

      {picking && <NewMessageDialog onPick={pick} onClose={() => setPicking(false)} />}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <Messages />
    </Suspense>
  );
}
