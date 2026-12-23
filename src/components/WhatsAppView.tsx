import { ExternalLink, MessageCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Language, WhatsAppContact } from "../types";

interface WhatsAppViewProps {
  language: Language;
  contacts: WhatsAppContact[];
  onAddContact: (c: Omit<WhatsAppContact, "id">) => void;
  onDeleteContact: (id: string) => void;
  onLaunchAssistant: (prompt: string, mode: "whatsapp") => void;
}

function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function WhatsAppView({
  language,
  contacts,
  onAddContact,
  onDeleteContact,
  onLaunchAssistant,
}: WhatsAppViewProps) {
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactNote, setContactNote] = useState("");

  const cleanPhone = sanitizePhone(phone);
  const waHref = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const num = sanitizePhone(contactPhone);
    if (!contactName.trim() || num.length < 8) return;
    onAddContact({
      name: contactName.trim(),
      phone: num,
      note: contactNote.trim(),
    });
    setContactName("");
    setContactPhone("");
    setContactNote("");
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "WhatsApp कम्युनिकेशन हब" : "WhatsApp messaging hub"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[68ch]">
          {language === "hi"
            ? "हिंदी/Hinglish/English में AI संदेश तैयार करें और एक क्लिक में अपने फ़ोन या लैपटॉप के WhatsApp ऐप में खोलें। कोई संदेश आपकी अनुमति के बिना नहीं भेजा जाता।"
            : "Compose or draft WhatsApp messages in Hindi, Hinglish, or English and open them directly in WhatsApp on your phone or laptop. Automated WhatsApp Business API bot access is not linked here."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer */}
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "तुरंत संदेश भेजें" : "Quick message composer"}
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                {language === "hi" ? "मोबाइल नंबर (देश कोड सहित, जैसे 9198XXXXXXXX)" : "Phone number (with country code, e.g. 9198XXXXXXXX)"}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="919876543210"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17] font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                {language === "hi" ? "संदेश" : "Message"}
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                placeholder={
                  language === "hi"
                    ? "अपना WhatsApp संदेश यहाँ लिखें..."
                    : "Write your WhatsApp message here..."
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {language === "hi" ? "WhatsApp में खोलें" : "Open in WhatsApp"}
            </a>
            <button
              type="button"
              onClick={() =>
                onLaunchAssistant(
                  `Write a natural, warm WhatsApp message in ${language === "hi" ? "Hindi/Hinglish" : "English"} for this topic: ${message || "Quick polite check-in with an update"}`,
                  "whatsapp",
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/40 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {language === "hi" ? "AI से संदेश ड्राफ्ट करें" : "Draft with AI"}
            </button>
          </div>
        </section>

        {/* Saved Contacts */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "त्वरित संपर्क" : "Quick contacts"}
          </h2>

          <form onSubmit={handleSaveContact} className="space-y-2.5 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder={language === "hi" ? "नाम" : "Name"}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <div className="flex gap-2">
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="9198XXXXXXXX"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {language === "hi" ? "सेव" : "Save"}
              </button>
            </div>
            <input
              type="text"
              value={contactNote}
              onChange={(e) => setContactNote(e.target.value)}
              placeholder={language === "hi" ? "छोटा नोट (वैकल्पिक)" : "Note (optional)"}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
          </form>

          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {contacts.length === 0 ? (
              <p className="py-5 text-xs text-center text-[#64748B] dark:text-[#94A3B8]">
                {language === "hi"
                  ? "बार-बार उपयोग के लिए अपने मुख्य संपर्क यहाँ सेव करें।"
                  : "Save frequent contacts here for one-tap WhatsApp launches."}
              </p>
            ) : (
              contacts.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPhone(c.phone)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {c.name}
                    </p>
                    <p className="text-xs font-mono text-[#64748B] tabular-nums">
                      +{c.phone}
                      {c.note ? ` · ${c.note}` : ""}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    aria-label="Delete contact"
                    className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
