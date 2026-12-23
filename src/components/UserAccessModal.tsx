import { KeyRound, Loader2, Lock, Send, ShieldCheck, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { apiFetch, setMemorySessionToken } from "../lib/apiClient";
import { AccessProfile, Language } from "../types";

interface UserAccessModalProps {
  language: Language;
  isOpen: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onCodeSignedIn: (profile: AccessProfile) => void;
}

export function UserAccessModal({
  language,
  isOpen,
  onClose,
  onGoogleSignIn,
  onCodeSignedIn,
}: UserAccessModalProps) {
  const [tab, setTab] = useState<"code" | "request" | "google">("code");
  const [accessCode, setAccessCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const trimmed = accessCode.trim();
    if (!trimmed) {
      setError(
        language === "hi"
          ? "कृपया अपना निजी एक्सेस कोड दर्ज करें।"
          : "Please enter your private access code.",
      );
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/access/signin-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: trimmed }),
      });
      const data = (await res.json()) as {
        error?: string;
        sessionToken?: string;
        displayName?: string;
        isOwner?: boolean;
        status?: "approved" | "pending" | "revoked";
        contactKey?: string;
      };
      if (!res.ok || !data.sessionToken) {
        setError(
          data.error ||
            (language === "hi"
              ? "कोड अमान्य या स्वीकृति के लिए लंबित है।"
              : "Invalid, pending, or revoked access code."),
        );
        return;
      }

      // Hold session token strictly in memory — never localStorage/sessionStorage
      setMemorySessionToken(data.sessionToken);
      setAccessCode("");
      onCodeSignedIn({
        authenticated: true,
        displayName: data.displayName || "Member",
        isOwner: Boolean(data.isOwner),
        status: "approved",
        authMethod: "access_code",
        contactKey: data.contactKey,
      });
      onClose();
    } catch {
      setError(
        language === "hi"
          ? "सर्वर से संपर्क नहीं हो पाया। कृपया पुनः प्रयास करें।"
          : "Could not reach the server. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (displayName.trim().length < 2) {
      setError(
        language === "hi"
          ? "कृपया अपना नाम लिखें (कम से कम 2 अक्षर)।"
          : "Please enter your name (at least 2 characters).",
      );
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch("/api/access/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: displayName.trim(), note: note.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not submit request.");
        return;
      }
      setDisplayName("");
      setNote("");
      setSuccessMsg(
        language === "hi"
          ? "आपका अनुरोध सबमिट हो गया है। स्वीकृति के बाद एडमिन आपको निजी एक्सेस कोड देंगे।"
          : data.message ||
              "Request submitted. Once approved, you will receive your private access code.",
      );
    } catch {
      setError("Could not submit access request right now.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Sign-in was cancelled or blocked. Please allow pop-ups and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "FRIEND AI साइन इन" : "Sign in to FRIEND AI"}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {language === "hi"
                ? "निजी चैट, कॉल और सिंक के लिए सुरक्षित यूज़र प्रवेश"
                : "Private approval-gated access for chat, status & calls"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setTab("code");
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 rounded-md transition-colors ${
                tab === "code"
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "एक्सेस कोड" : "Access Code"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("request");
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 rounded-md transition-colors ${
                tab === "request"
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              {language === "hi" ? "अनुमति माँगें" : "Request Access"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("google");
                setError(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 rounded-md transition-colors ${
                tab === "google"
                  ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                  : "text-[#64748B]"
              }`}
            >
              Google
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#450A0A]/40 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg border border-[#BBF7D0] dark:border-[#14532D] bg-[#F0FDF4] dark:bg-[#052E16]/40 text-xs text-[#15803D] dark:text-[#86EFAC]">
              {successMsg}
            </div>
          )}

          {tab === "code" && (
            <form onSubmit={(e) => void handleCodeSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1] block">
                  {language === "hi" ? "आपका निजी एक्सेस कोड" : "Your Private Access Code"}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="FAI-XXXX-XXXX-XXXX"
                    autoComplete="off"
                    className="w-full pl-9 pr-3 py-2.5 text-sm font-mono bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                  />
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5 pt-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  {language === "hi"
                    ? "आपकी विशेष यूज़र ID सर्वर पर गोपनीय रहती है — यह कहीं दिखाई नहीं जाती।"
                    : "Your internal user ID stays hidden on the server and is never shown."}
                </p>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {language === "hi" ? "सुरक्षित साइन इन" : "Sign in"}
              </button>
            </form>
          )}

          {tab === "request" && (
            <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1] block">
                  {language === "hi" ? "आपका नाम" : "Display Name"}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={language === "hi" ? "अपना पूरा नाम लिखें" : "Enter your name"}
                  className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1] block">
                  {language === "hi" ? "छोटा नोट (वैकल्पिक)" : "Short note (optional)"}
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    language === "hi"
                      ? "जैसे: परिवार या टीम सदस्य"
                      : "e.g., Family or team member"
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {language === "hi" ? "अनुमति अनुरोध भेजें" : "Submit Access Request"}
              </button>
            </form>
          )}

          {tab === "google" && (
            <div className="space-y-4 text-center py-2">
              <div className="w-11 h-11 rounded-full bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA] mx-auto flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {language === "hi"
                  ? "अपने Google अकाउंट से साइन इन करें। अधिकृत खाते सर्वर पर अपने आप पहचान लिए जाते हैं।"
                  : "Sign in with your Google account. Permissions are verified automatically on the server."}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleClick()}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155] rounded-lg transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {language === "hi" ? "Google से जारी रखें" : "Continue with Google"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
