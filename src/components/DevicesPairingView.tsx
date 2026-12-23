import { Check, Copy, Laptop, Link2, Send, Smartphone, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { Language } from "../types";

interface PairedDevice {
  id: string;
  name: string;
  type: "phone" | "laptop" | "web";
  lastSeen: number;
}

interface PairMessage {
  id: string;
  fromDeviceId: string;
  fromName: string;
  fromType: "phone" | "laptop" | "web";
  kind: "note" | "link" | "command_request" | "file_meta";
  text: string;
  status: "sent" | "approved" | "dismissed";
  createdAt: number;
}

interface DevicesPairingViewProps {
  language: Language;
  activeRoomCode: string | null;
  onSetRoomCode: (code: string | null) => void;
}

function getOrCreateDeviceId(): string {
  const key = "friend_ai_device_id";
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const next = `dev-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, next);
    return next;
  } catch {
    return "dev-temp";
  }
}

export function DevicesPairingView({
  language,
  activeRoomCode,
  onSetRoomCode,
}: DevicesPairingViewProps) {
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [deviceName, setDeviceName] = useState(() =>
    typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent)
      ? "My Phone"
      : "My Laptop",
  );
  const [deviceType, setDeviceType] = useState<"phone" | "laptop">(() =>
    typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent)
      ? "phone"
      : "laptop",
  );

  const [joinCode, setJoinCode] = useState("");
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [messages, setMessages] = useState<PairMessage[]>([]);
  const [msgText, setMsgText] = useState("");
  const [msgKind, setMsgKind] = useState<PairMessage["kind"]>("note");
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const refreshRoom = useCallback(async (code: string) => {
    try {
      const res = await fetch(
        `/api/pairing/${code}?deviceId=${encodeURIComponent(deviceId)}`,
      );
      if (res.status === 404) {
        onSetRoomCode(null);
        setDevices([]);
        setMessages([]);
        setNotice(
          language === "hi"
            ? "पेयरिंग सेशन समाप्त हो गया है। नया कोड बनाएँ।"
            : "Pairing session expired. Create a new room.",
        );
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setDevices(data.devices || []);
      setMessages(data.messages || []);
    } catch {
      // Transient poll failure ignored
    }
  }, [deviceId, language, onSetRoomCode]);

  useEffect(() => {
    if (!activeRoomCode) return;
    void refreshRoom(activeRoomCode);
    const timer = window.setInterval(() => {
      void refreshRoom(activeRoomCode);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [activeRoomCode, refreshRoom]);

  const handleCreate = async () => {
    setNotice(null);
    try {
      const res = await fetch(apiUrl("/api/pairing/create"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, deviceName, deviceType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create session.");
      onSetRoomCode(data.code);
      setDevices(data.devices || []);
      setMessages(data.messages || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to create pairing code.");
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      const res = await fetch(apiUrl("/api/pairing/join"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: joinCode.trim(),
          deviceId,
          deviceName,
          deviceType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join pairing room.");
      onSetRoomCode(data.code);
      setDevices(data.devices || []);
      setMessages(data.messages || []);
      setJoinCode("");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Invalid pairing code.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomCode || !msgText.trim()) return;
    try {
      const res = await fetch(apiUrl(`/api/pairing/${activeRoomCode}/send`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, kind: msgKind, text: msgText.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        setMsgText("");
      }
    } catch {
      setNotice("Could not send to paired devices.");
    }
  };

  const handleDecision = async (msgId: string, status: "approved" | "dismissed") => {
    if (!activeRoomCode) return;
    const res = await fetch(
      `/api/pairing/${activeRoomCode}/messages/${msgId}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  };

  const copyCode = async () => {
    if (!activeRoomCode) return;
    try {
      await navigator.clipboard.writeText(activeRoomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "फ़ोन और लैपटॉप कनेक्ट हब"
            : "Phone & laptop live sync"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
          {language === "hi"
            ? "इसी ऐप को अपने फ़ोन और लैपटॉप दोनों पर खोलें और 6-अंकों के कोड से जोड़ें। तुरंत नोट्स, लिंक और अनुमति-आधारित कमांड अनुरोध साझा करें।"
            : "Open FRIEND AI on both your phone and laptop, then pair with a 6-digit code to beam notes, links, and approval-gated action requests in real time."}
        </p>
      </div>

      {notice && (
        <div className="px-4 py-3 text-xs rounded-xl bg-[#FFFBEB] dark:bg-[#451A03]/30 border border-[#FDE68A] dark:border-[#78350F] text-[#92400E] dark:text-[#FCD34D]">
          {notice}
        </div>
      )}

      {!activeRoomCode ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "1. इस डिवाइस की पहचान" : "1. This device"}
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Device name"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
                <button
                  type="button"
                  onClick={() => setDeviceType("laptop")}
                  className={`flex-1 inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md ${
                    deviceType === "laptop"
                      ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                      : "text-[#64748B]"
                  }`}
                >
                  <Laptop className="w-3.5 h-3.5" />
                  Laptop / PC
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceType("phone")}
                  className={`flex-1 inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md ${
                    deviceType === "phone"
                      ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                      : "text-[#64748B]"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Phone
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCreate()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <Link2 className="w-4 h-4" />
              {language === "hi" ? "नया पेयरिंग कोड बनाएँ" : "Create pairing code"}
            </button>
          </section>

          <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "2. दूसरे डिवाइस से जुड़ें" : "2. Join existing device"}
              </h2>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? "अपने लैपटॉप या फ़ोन पर दिख रहा 6-अंकों का कोड यहाँ डालें।"
                  : "Enter the 6-digit code shown on your other device."}
              </p>
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-3 pt-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="w-full px-4 py-3 text-center text-xl tracking-[0.4em] font-mono rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
                <button
                  type="submit"
                  disabled={joinCode.length !== 6}
                  className="w-full px-4 py-2.5 text-sm font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {language === "hi" ? "कनेक्ट करें" : "Pair device"}
                </button>
              </form>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Room Sidebar */}
          <section className="lg:col-span-4 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
            <div className="space-y-2">
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi" ? "सक्रिय पेयरिंग कोड" : "Active pairing code"}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-3xl font-mono font-semibold tracking-[0.18em] text-[#1E40AF] dark:text-[#60A5FA] tabular-nums">
                  {activeRoomCode}
                </span>
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]"
                  aria-label="Copy code"
                >
                  {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F1F5F9] dark:border-[#1E293B] space-y-2.5">
              <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {language === "hi"
                  ? `जुड़े डिवाइस (${devices.length})`
                  : `Connected devices (${devices.length})`}
              </p>
              <ul className="space-y-2">
                {devices.map((d) => (
                  <li key={d.id} className="flex items-center gap-2.5 text-sm">
                    {d.type === "phone" ? (
                      <Smartphone className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                    ) : (
                      <Laptop className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                    )}
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      {d.name}
                      {d.id === deviceId ? " (you)" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => {
                onSetRoomCode(null);
                setDevices([]);
                setMessages([]);
              }}
              className="w-full px-4 py-2 text-xs font-medium text-[#B91C1C] border border-[#FECACA] dark:border-[#991B1B] rounded-lg hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/30"
            >
              {language === "hi" ? "डिस्कनेक्ट करें" : "Leave pairing room"}
            </button>
          </section>

          {/* Live Shared Feed */}
          <section className="lg:col-span-8 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "लाइव शेयर स्ट्रीम" : "Cross-device stream"}
            </h2>

            <form onSubmit={(e) => void handleSend(e)} className="space-y-2.5">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg w-fit">
                {(
                  [
                    ["note", language === "hi" ? "नोट" : "Note"],
                    ["link", language === "hi" ? "लिंक" : "Link"],
                    ["command_request", language === "hi" ? "PC अनुमति" : "PC Request"],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setMsgKind(kind)}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      msgKind === kind
                        ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                        : "text-[#64748B]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={
                    msgKind === "command_request"
                      ? language === "hi"
                        ? "उदाहरण: Downloads फ़ोल्डर की सूची जाँचें (अनुमति आवश्यक)"
                        : "Example: Open work workspace folder (approval required)"
                      : language === "hi"
                        ? "दूसरे डिवाइस पर भेजने के लिए कुछ लिखें..."
                        : "Send a note or URL to your paired device..."
                  }
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {language === "hi" ? "भेजें" : "Send"}
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] max-h-[380px] overflow-y-auto">
              {messages.length === 0 ? (
                <p className="py-8 text-sm text-center text-[#64748B] dark:text-[#94A3B8]">
                  {language === "hi"
                    ? "अभी कोई संदेश नहीं भेजा गया है।"
                    : "No cross-device items yet. Send a note or link above."}
                </p>
              ) : (
                messages
                  .slice()
                  .reverse()
                  .map((m) => (
                    <div key={m.id} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <span>
                          {m.fromName} · {m.kind.replace("_", " ")}
                        </span>
                        <span className="font-mono tabular-nums">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-sm text-[#0F172A] dark:text-[#F1F5F9] break-words">
                        {m.text}
                      </p>
                      {m.kind === "command_request" && (
                        <div className="flex items-center gap-2 pt-1">
                          {m.status === "sent" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDecision(m.id, "approved")}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#15803D] border border-[#BBF7D0] rounded-md"
                              >
                                <Check className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDecision(m.id, "dismissed")}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#B91C1C] border border-[#FECACA] rounded-md"
                              >
                                <X className="w-3 h-3" />
                                Dismiss
                              </button>
                            </>
                          ) : (
                            <span
                              className={`text-xs font-medium ${
                                m.status === "approved"
                                  ? "text-[#15803D] dark:text-[#4ADE80]"
                                  : "text-[#64748B]"
                              }`}
                            >
                              {m.status === "approved" ? "Approved by owner" : "Dismissed"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))
              )}
            </div>

            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi"
                ? "नोट: Windows PowerShell को सीधे ब्राउज़र से चलाने के लिए लोकल डेस्कटॉप एजेंट आवश्यक होता है; यहाँ अनुमति रिकॉर्ड की जाती है।"
                : "Note: Executing Windows PowerShell commands locally requires your Windows desktop agent; requests here queue owner approval safely."}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
