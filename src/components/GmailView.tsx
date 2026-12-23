import {
  Archive,
  LogOut,
  Mail,
  MailOpen,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import {
  createGmailDraft,
  fetchGmailMessageDetail,
  fetchGmailMessages,
  fetchGmailProfile,
  GmailAuthError,
  GmailMessageFull,
  GmailMessageSummary,
  GmailProfile,
  modifyGmailLabels,
  sendGmailMessage,
  trashGmailMessage,
} from "../lib/gmailApi";
import { Language } from "../types";
import { ConfirmActionModal } from "./ConfirmActionModal";

interface GmailViewProps {
  language: Language;
  googleUser: User | null;
  accessToken: string | null;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onTokenExpired: () => void;
  onLaunchAssistant: (prompt: string, mode: "draft" | "general") => void;
  onAudit: (
    decision: "Email Sent" | "Email Trashed" | "Status Updated",
    detail: string,
  ) => void;
}

const FOLDERS: Array<{ id: string; labelEn: string; labelHi: string }> = [
  { id: "INBOX", labelEn: "Inbox", labelHi: "इनबॉक्स" },
  { id: "STARRED", labelEn: "Starred", labelHi: "स्टार किए गए" },
  { id: "SENT", labelEn: "Sent", labelHi: "भेजे गए" },
  { id: "DRAFT", labelEn: "Drafts", labelHi: "ड्राफ्ट" },
  { id: "TRASH", labelEn: "Trash", labelHi: "ट्रैश" },
];

export function GmailView({
  language,
  googleUser,
  accessToken,
  isCheckingAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onTokenExpired,
  onLaunchAssistant,
  onAudit,
}: GmailViewProps) {
  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [folder, setFolder] = useState("INBOX");
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GmailMessageFull | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);
  const [composeNotice, setComposeNotice] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const loadMessages = useCallback(async () => {
    if (!accessToken) return;
    setLoadingList(true);
    setListError(null);
    try {
      const [prof, items] = await Promise.all([
        fetchGmailProfile(accessToken),
        fetchGmailMessages(accessToken, { labelId: folder, query: activeQuery, maxResults: 20 }),
      ]);
      setProfile(prof);
      setMessages(items);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onTokenExpired();
        return;
      }
      setListError(
        err instanceof Error
          ? err.message
          : language === "hi"
            ? "ईमेल लोड नहीं हो सके।"
            : "Could not load Gmail messages.",
      );
    } finally {
      setLoadingList(false);
    }
  }, [accessToken, folder, activeQuery, language, onTokenExpired]);

  useEffect(() => {
    if (accessToken) {
      void loadMessages();
    } else {
      setMessages([]);
      setDetail(null);
      setProfile(null);
    }
  }, [accessToken, loadMessages]);

  const openMessage = async (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setSelectedId(msg.id);
    setLoadingDetail(true);
    try {
      const full = await fetchGmailMessageDetail(accessToken, msg.id);
      setDetail(full);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onTokenExpired();
        return;
      }
      setListError(err instanceof Error ? err.message : "Failed to load message.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmSend = () => {
    if (!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()) {
      setComposeNotice(
        language === "hi"
          ? "कृपया To, Subject और संदेश सभी भरें।"
          : "Please enter recipient, subject, and message body.",
      );
      return;
    }

    setConfirmState({
      open: true,
      title: language === "hi" ? "क्या यह ईमेल भेजें?" : "Send this email?",
      description:
        language === "hi"
          ? `प्राप्तकर्ता: ${composeTo}\nविषय: ${composeSubject}\n\nआपकी पुष्टि के बिना कोई ईमेल नहीं भेजा जाएगा।`
          : `To: ${composeTo}\nSubject: ${composeSubject}\n\nSending emails immediately delivers the message from your Gmail account.`,
      confirmLabel: language === "hi" ? "पुष्टि करें और भेजें" : "Confirm & Send",
      action: async () => {
        if (!accessToken) return;
        setIsMutating(true);
        try {
          await sendGmailMessage(accessToken, composeTo, composeSubject, composeBody, composeThreadId);
          onAudit("Email Sent", `Sent "${composeSubject}" to ${composeTo}`);
          setComposeOpen(false);
          setComposeTo("");
          setComposeSubject("");
          setComposeBody("");
          setComposeThreadId(undefined);
          setComposeNotice(null);
          await loadMessages();
        } catch (err) {
          if (err instanceof GmailAuthError) {
            onTokenExpired();
            return;
          }
          setComposeNotice(err instanceof Error ? err.message : "Failed to send email.");
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const handleSaveDraft = async () => {
    if (!accessToken) return;
    if (!composeTo.trim() && !composeSubject.trim() && !composeBody.trim()) return;
    setIsMutating(true);
    setComposeNotice(null);
    try {
      await createGmailDraft(accessToken, composeTo, composeSubject, composeBody);
      onAudit("Status Updated", `Saved Gmail draft: "${composeSubject || "(no subject)"}"`);
      setComposeNotice(
        language === "hi" ? "ड्राफ्ट Gmail में सेव हो गया।" : "Draft saved to your Gmail account.",
      );
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onTokenExpired();
        return;
      }
      setComposeNotice(err instanceof Error ? err.message : "Failed to save draft.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleTrashMessage = (msg: GmailMessageFull) => {
    setConfirmState({
      open: true,
      title: language === "hi" ? "ईमेल ट्रैश में भेजें?" : "Move email to Trash?",
      description:
        language === "hi"
          ? `"${msg.subject}" (${msg.from}) को Gmail Trash में स्थानांतरित किया जाएगा।`
          : `Move "${msg.subject}" from ${msg.from} to your Gmail Trash?`,
      confirmLabel: language === "hi" ? "ट्रैश में भेजें" : "Move to Trash",
      danger: true,
      action: async () => {
        if (!accessToken) return;
        setIsMutating(true);
        try {
          await trashGmailMessage(accessToken, msg.id);
          onAudit("Email Trashed", `Trashed "${msg.subject}"`);
          setDetail(null);
          setSelectedId(null);
          await loadMessages();
        } catch (err) {
          if (err instanceof GmailAuthError) {
            onTokenExpired();
            return;
          }
          setListError(err instanceof Error ? err.message : "Failed to move email to trash.");
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const handleToggleStar = async (msg: GmailMessageFull) => {
    if (!accessToken) return;
    try {
      await modifyGmailLabels(
        accessToken,
        msg.id,
        msg.isStarred ? [] : ["STARRED"],
        msg.isStarred ? ["STARRED"] : [],
      );
      setDetail({ ...msg, isStarred: !msg.isStarred });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, isStarred: !m.isStarred } : m)),
      );
    } catch (err) {
      if (err instanceof GmailAuthError) onTokenExpired();
    }
  };

  const handleToggleRead = async (msg: GmailMessageFull) => {
    if (!accessToken) return;
    try {
      await modifyGmailLabels(
        accessToken,
        msg.id,
        msg.isUnread ? [] : ["UNREAD"],
        msg.isUnread ? ["UNREAD"] : [],
      );
      setDetail({ ...msg, isUnread: !msg.isUnread });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, isUnread: !m.isUnread } : m)),
      );
    } catch (err) {
      if (err instanceof GmailAuthError) onTokenExpired();
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-12 text-center">
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
          {language === "hi" ? "Gmail कनेक्शन जाँचा जा रहा है..." : "Checking Google account session..."}
        </p>
      </div>
    );
  }

  // Signed-out official Google Sign-In screen (never show fake/mock Gmail data)
  if (!googleUser || !accessToken) {
    return (
      <div className="max-w-xl mx-auto py-10">
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-8 space-y-6 text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#EFF6FF] dark:bg-[#172554]/50 flex items-center justify-center text-[#1E40AF] dark:text-[#60A5FA]">
            <Mail className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "अपना Gmail जोड़ें" : "Connect your Gmail"}
            </h1>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              {language === "hi"
                ? "Google साइन-इन करके FRIEND AI के भीतर अपने वास्तविक ईमेल पढ़ें, खोजें, ड्राफ्ट बनाएँ और AI सारांश या उत्तर तैयार करें। कोई भी ईमेल आपकी पुष्टि के बिना नहीं भेजा या डिलीट किया जाएगा।"
                : "Sign in with Google to read, search, draft, and manage your real Gmail messages inside FRIEND AI with permission. Every send or delete action always asks for your explicit confirmation first."}
            </p>
          </div>

          {authNotice && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171] bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#991B1B] rounded-lg px-4 py-2.5">
              {authNotice}
            </p>
          )}

          {/* Official-style Sign in with Google button */}
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-3 px-5 py-2.5 h-11 rounded-md border border-[#747775] bg-white hover:bg-[#F8FAFC] text-[#1F1F1F] text-sm font-medium transition-colors shadow-sm disabled:opacity-60"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>
                {isSigningIn
                  ? language === "hi"
                    ? "साइन-इन हो रहा है..."
                    : "Signing in..."
                  : "Sign in with Google"}
              </span>
            </button>
          </div>

          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi"
              ? "एक्सेस टोकन केवल वर्तमान सेशन की मेमोरी में सुरक्षित रहता है और साइन-आउट पर तुरंत हट जाता है।"
              : "Your access session stays in memory only and clears automatically when you sign out."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Account Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-5 py-3.5">
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
            {profile?.emailAddress || googleUser.email || "Gmail"}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {profile
              ? `${profile.messagesTotal.toLocaleString()} messages · ${profile.threadsTotal.toLocaleString()} threads`
              : language === "hi"
                ? "कनेक्टेड Gmail अकाउंट"
                : "Connected Gmail account"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setComposeThreadId(undefined);
              setComposeTo("");
              setComposeSubject("");
              setComposeBody("");
              setComposeNotice(null);
              setComposeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
          >
            <PenSquare className="w-3.5 h-3.5" />
            {language === "hi" ? "नया ईमेल" : "Compose"}
          </button>
          <button
            type="button"
            onClick={() => void loadMessages()}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
            {language === "hi" ? "रीफ़्रेश" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:text-[#B91C1C]"
          >
            <LogOut className="w-3.5 h-3.5" />
            {language === "hi" ? "साइन आउट" : "Sign out"}
          </button>
        </div>
      </div>

      {/* Folder + Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg overflow-x-auto">
          {FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFolder(f.id);
                setDetail(null);
                setSelectedId(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                folder === f.id
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B] dark:text-[#94A3B8]"
              }`}
            >
              {language === "hi" ? f.labelHi : f.labelEn}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveQuery(searchInput);
          }}
          className="flex items-center gap-2 flex-1 md:max-w-sm"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={language === "hi" ? "Gmail खोजें (जैसे: from:bank)" : "Search Gmail (e.g. from:google)"}
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            {language === "hi" ? "खोजें" : "Search"}
          </button>
        </form>
      </div>

      {listError && (
        <div className="px-4 py-3 bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#991B1B] rounded-xl text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center justify-between gap-4">
          <span>{listError}</span>
          <button type="button" onClick={() => void loadMessages()} className="underline whitespace-nowrap">
            Retry
          </button>
        </div>
      )}

      {/* Split Mail List + Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
          {loadingList ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-[#F1F5F9] dark:bg-[#1E293B] animate-pulse" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Archive className="w-7 h-7 mx-auto text-[#94A3B8]" />
              <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                {language === "hi" ? "यहाँ कोई ईमेल नहीं है।" : "No emails found in this view."}
              </p>
              {activeQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setActiveQuery("");
                  }}
                  className="text-xs text-[#1E40AF] dark:text-[#60A5FA] underline"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] max-h-[600px] overflow-y-auto">
              {messages.map((msg) => {
                const isSelected = msg.id === selectedId;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void openMessage(msg)}
                    className={`w-full text-left p-4 transition-colors space-y-1 ${
                      isSelected
                        ? "bg-[#EFF6FF] dark:bg-[#1E293B]"
                        : "hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`truncate ${
                          msg.isUnread
                            ? "font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                            : "text-[#475569] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {msg.from.replace(/<[^>]+>/g, "").trim() || msg.from}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B] shrink-0">
                        {msg.date ? new Date(msg.date).toLocaleDateString() : ""}
                      </span>
                    </div>
                    <p
                      className={`text-sm truncate ${
                        msg.isUnread
                          ? "font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                          : "font-normal text-[#334155] dark:text-[#CBD5E1]"
                      }`}
                    >
                      {msg.subject}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                      {msg.snippet}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 min-h-[360px]">
          {loadingDetail ? (
            <div className="space-y-3">
              <div className="h-6 w-2/3 rounded bg-[#F1F5F9] dark:bg-[#1E293B] animate-pulse" />
              <div className="h-4 w-1/3 rounded bg-[#F1F5F9] dark:bg-[#1E293B] animate-pulse" />
              <div className="h-32 rounded bg-[#F1F5F9] dark:bg-[#1E293B] animate-pulse mt-4" />
            </div>
          ) : !detail ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center text-sm text-[#64748B] dark:text-[#94A3B8] space-y-2">
              <MailOpen className="w-8 h-8 text-[#94A3B8]" />
              <p>
                {language === "hi"
                  ? "पढ़ने के लिए बाईं ओर से किसी ईमेल को चुनें।"
                  : "Select an email from the list to read it."}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {detail.subject}
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1] break-all">
                    From: {detail.from}
                  </p>
                  {detail.date && (
                    <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {detail.date}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleStar(detail)}
                    aria-label="Toggle star"
                    className={`p-2 rounded-lg border border-[#E2E8F0] dark:border-[#334155] ${
                      detail.isStarred ? "text-[#D97706]" : "text-[#64748B]"
                    }`}
                  >
                    <Star className="w-4 h-4" fill={detail.isStarred ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleRead(detail)}
                    aria-label="Toggle read status"
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#64748B]"
                  >
                    {detail.isUnread ? <MailOpen className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const replyTo = detail.from.match(/<([^>]+)>/)?.[1] || detail.from;
                      setComposeTo(replyTo);
                      setComposeSubject(
                        detail.subject.startsWith("Re:") ? detail.subject : `Re: ${detail.subject}`,
                      );
                      setComposeBody("");
                      setComposeThreadId(detail.threadId);
                      setComposeNotice(null);
                      setComposeOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    {language === "hi" ? "उत्तर दें" : "Reply"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTrashMessage(detail)}
                    aria-label="Move to Trash"
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#64748B] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-sm leading-relaxed text-[#0F172A] dark:text-[#E2E8F0] whitespace-pre-wrap break-words max-h-[380px] overflow-y-auto">
                {detail.bodyText}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() =>
                    onLaunchAssistant(
                      `Summarize this email clearly in ${language === "hi" ? "Hindi" : "English"} and list any required action:\n\nSubject: ${detail.subject}\nFrom: ${detail.from}\n\n${detail.bodyText.slice(0, 3500)}`,
                      "general",
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/40"
                >
                  {language === "hi" ? "AI से सार समझें" : "Summarize with AI"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchAssistant(
                      `Draft a polite, concise reply to this email in ${language === "hi" ? "Hindi/English" : "English"}:\n\nSubject: ${detail.subject}\nFrom: ${detail.from}\n\n${detail.bodyText.slice(0, 3000)}`,
                      "draft",
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  {language === "hi" ? "AI से जवाब ड्राफ्ट करें" : "Draft reply with AI"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compose Drawer/Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1E293B] pb-3">
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "ईमेल लिखें" : "Compose Gmail"}
              </h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="p-1 text-[#64748B]"
                aria-label="Close composer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="email"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="To: recipient@example.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              <input
                type="text"
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder={language === "hi" ? "विषय (Subject)" : "Subject"}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              <textarea
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                rows={7}
                placeholder={language === "hi" ? "अपना संदेश लिखें..." : "Write your email message..."}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              {composeNotice && (
                <p className="text-xs text-[#1E40AF] dark:text-[#60A5FA]">{composeNotice}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleSaveDraft()}
                className="px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
              >
                {language === "hi" ? "ड्राफ्ट सेव करें" : "Save draft"}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleConfirmSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
              >
                <Send className="w-3.5 h-3.5" />
                {language === "hi" ? "भेजें" : "Review & Send"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmActionModal
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          onCancel={() => setConfirmState(null)}
          onConfirm={() => {
            const fn = confirmState.action;
            setConfirmState(null);
            void fn();
          }}
        />
      )}
    </div>
  );
}
