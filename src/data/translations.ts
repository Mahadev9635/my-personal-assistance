import { Language, NavSection } from "../types";

export const NAV_LABELS: Record<NavSection, Record<Language, string>> = {
  overview: { en: "Overview", hi: "ओवरव्यू" },
  assistant: { en: "Assistant", hi: "असिस्टेंट" },
  features: { en: "A–Z Features", hi: "A–Z फीचर" },
  platforms: { en: "Platforms", hi: "प्लेटफ़ॉर्म" },
  memory: { en: "Memory & Tasks", hi: "मेमोरी और कार्य" },
  security: { en: "Trust & Security", hi: "ट्रस्ट और सुरक्षा" },
};

export const UI_TEXT = {
  tagline: {
    en: "Your Personal AI. Your Digital World.",
    hi: "आपका पर्सनल AI. आपकी डिजिटल दुनिया.",
  },
  subtitle: {
    en: "One AI platform connecting your devices, information, communication, and authorized actions.",
    hi: "एक AI प्लेटफ़ॉर्म जो आपके डिवाइस, जानकारी, संचार और अधिकृत कार्यों को जोड़ता है।",
  },
  openAssistant: {
    en: "Open Assistant",
    hi: "असिस्टेंट खोलें",
  },
  exploreFeatures: {
    en: "Explore A–Z Features",
    hi: "A–Z फीचर देखें",
  },
  readinessDisclaimer: {
    en: "Intended product coverage — not a claim that every connector or platform is live today.",
    hi: "यह आपके प्रोडक्ट का लक्षित कवरेज है, न कि हर जगह वर्तमान में उपलब्ध होने का दावा।",
  },
  searchPlaceholder: {
    en: "Search capabilities, notes, or status...",
    hi: "फीचर, नोट या स्थिति खोजें...",
  },
  allStatuses: { en: "All statuses", hi: "सभी स्थितियाँ" },
  allCategories: { en: "All categories", hi: "सभी श्रेणियाँ" },
  tryInAssistant: { en: "Try with Assistant", hi: "असिस्टेंट में आज़माएँ" },
  lightMode: { en: "Light", hi: "लाइट" },
  darkMode: { en: "Dark", hi: "डार्क" },
  clearChat: { en: "New conversation", hi: "नई बातचीत" },
  sendMessage: { en: "Send", hi: "भेजें" },
  attachImage: { en: "Attach image", hi: "इमेज जोड़ें" },
  voiceInput: { en: "Voice input", hi: "वॉइस इनपुट" },
  speakReplies: { en: "Speak replies", hi: "बोलकर जवाब" },
  stopListening: { en: "Stop listening", hi: "रिकॉर्डिंग रोकें" },
  exportAudit: { en: "Export Markdown", hi: "Markdown एक्सपोर्ट" },
  resetFilters: { en: "Reset filters", hi: "फ़िल्टर रीसेट" },
  safetyRule: { en: "Permission & Safety Rule", hi: "अनुमति और सुरक्षा नियम" },
  verificationNote: { en: "Current Verification Note", hi: "वर्तमान सत्यापन नोट" },
  personalNoteLabel: { en: "Your local audit note", hi: "आपका लोकल ऑडिट नोट" },
  saveNote: { en: "Save note", hi: "नोट सेव करें" },
};
