import { Check, Copy, KeyRound, Loader2, RefreshCw, ShieldBan, UserCheck, UserPlus } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import { AdminManagedUser, Language } from "../types";

interface OwnerAccessPanelProps {
  language: Language;
}

export function OwnerAccessPanel({ language }: OwnerAccessPanelProps) {
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [note, setNote] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedCodeInfo, setIssuedCodeInfo] = useState<{
    name: string;
    code: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getCurrentIdToken();
      if (!token) return;
      const res = await apiFetch("/api/admin/users", {}, token);
      if (!res.ok) {
        setError("Could not load user access list.");
        return;
      }
      const data = (await res.json()) as { users?: AdminManagedUser[] };
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch {
      setError("Could not reach server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) return;
    setIssuing(true);
    setError(null);
    try {
      const token = await getCurrentIdToken();
      const res = await apiFetch(
        "/api/admin/users/issue",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayName: displayName.trim(), note: note.trim() }),
        },
        token,
      );
      const data = (await res.json()) as {
        oneTimeCode?: string;
        user?: AdminManagedUser;
        error?: string;
      };
      if (!res.ok || !data.oneTimeCode || !data.user) {
        setError(data.error || "Could not issue access code.");
        return;
      }
      setIssuedCodeInfo({ name: data.user.displayName, code: data.oneTimeCode });
      setCopied(false);
      setDisplayName("");
      setNote("");
      await loadUsers();
    } catch {
      setError("Could not reach server.");
    } finally {
      setIssuing(false);
    }
  };

  const handleDecision = async (
    ref: string,
    name: string,
    decision: "approved" | "revoked" | "rotate",
  ) => {
    setError(null);
    try {
      const token = await getCurrentIdToken();
      const res = await apiFetch(
        `/api/admin/users/${encodeURIComponent(ref)}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        },
        token,
      );
      const data = (await res.json()) as { oneTimeCode?: string | null; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not update user access.");
        return;
      }
      if (data.oneTimeCode) {
        setIssuedCodeInfo({ name, code: data.oneTimeCode });
        setCopied(false);
      }
      await loadUsers();
    } catch {
      setError("Network error while updating user.");
    }
  };

  const handleCopy = async () => {
    if (!issuedCodeInfo) return;
    try {
      await navigator.clipboard.writeText(issuedCodeInfo.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi"
              ? "स्वीकृत यूज़र और गोपनीय एक्सेस कोड"
              : "Approved Users & Private Access Codes"}
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === "hi"
              ? "केवल आपके अनुमोदन से ही कोई भी FRIEND Messenger या सुरक्षित खाते में प्रवेश कर सकता है।"
              : "Only you can approve members, issue one-time access codes, or revoke sessions. Internal IDs stay hidden on the server."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {language === "hi" ? "रिफ़्रेश" : "Refresh"}
        </button>
      </div>

      <div className="p-6 space-y-5">
        {error && (
          <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {issuedCodeInfo && (
          <div className="p-4 rounded-xl border border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/20 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                  {language === "hi"
                    ? `${issuedCodeInfo.name} के लिए एक-बार दिखने वाला निजी कोड:`
                    : `One-time private access code for ${issuedCodeInfo.name}:`}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi"
                    ? "इसे अभी कॉपी करके केवल उस यूज़र को निजी रूप से भेजें। बंद करने के बाद यह दोबारा नहीं दिखेगा (सर्वर पर केवल हैश रहता है)।"
                    : "Copy and share this privately right now. Only a secure hash is saved on the server, so it cannot be viewed again."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssuedCodeInfo(null)}
                className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                {language === "hi" ? "छुपाएँ" : "Hide"}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#0B0F17] border border-[#BFDBFE] dark:border-[#1E3A8A] text-sm font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC] select-all">
                {issuedCodeInfo.code}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleIssue(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={language === "hi" ? "नया सदस्य नाम" : "Member display name"}
            className="sm:col-span-4 px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={language === "hi" ? "नोट (वैकल्पिक)" : "Note (optional)"}
            className="sm:col-span-5 px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
          />
          <button
            type="submit"
            disabled={issuing || displayName.trim().length < 2}
            className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg whitespace-nowrap"
          >
            {issuing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            {language === "hi" ? "कोड जारी करें" : "Approve & Issue Code"}
          </button>
        </form>

        {users.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center border border-dashed border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
            {language === "hi"
              ? "अभी कोई सदस्य जोड़ा नहीं गया है। ऊपर से नया सदस्य जोड़ें या अनुरोध की प्रतीक्षा करें।"
              : "No approved members or pending requests yet. Issue a private access code above."}
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
            {users.map((u) => (
              <div
                key={u.ref}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0F172A]/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        u.online ? "bg-[#16A34A]" : "bg-[#CBD5E1] dark:bg-[#475569]"
                      }`}
                    />
                    <span className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {u.displayName}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                        u.status === "approved"
                          ? "bg-[#F0FDF4] dark:bg-[#052E16]/50 text-[#15803D] dark:text-[#4ADE80]"
                          : u.status === "pending"
                            ? "bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FBBF24]"
                            : "bg-[#FEF2F2] dark:bg-[#450A0A]/50 text-[#B91C1C] dark:text-[#F87171]"
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>
                  {u.note && (
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                      {u.note}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {u.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => void handleDecision(u.ref, u.displayName, "approved")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {language === "hi" ? "मंज़ूर" : "Approve"}
                    </button>
                  )}
                  {u.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => void handleDecision(u.ref, u.displayName, "rotate")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] border border-[#E2E8F0] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] rounded-lg"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {language === "hi" ? "नया कोड" : "Rotate Code"}
                    </button>
                  )}
                  {u.status !== "revoked" && (
                    <button
                      type="button"
                      onClick={() => void handleDecision(u.ref, u.displayName, "revoked")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 rounded-lg"
                    >
                      <ShieldBan className="w-3.5 h-3.5" />
                      {language === "hi" ? "बंद करें" : "Revoke"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
