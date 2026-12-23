import { Language, NavSection } from "../types";

export const NAV_LABELS: Record<NavSection, Record<Language, string>> = {
  overview: { en: "Overview", hi: "ओवरव्यू" },
  assistant: { en: "Assistant", hi: "असिस्टेंट" },
  orchestrator: { en: "Multi-Agent Router", hi: "मल्टी-एजेंट राउटर" },
  documents: { en: "Document & OCR", hi: "डॉक्यूमेंट और OCR" },
  gmail: { en: "Gmail", hi: "Gmail" },
  whatsapp: { en: "WhatsApp", hi: "WhatsApp" },
  social: { en: "Social Studio", hi: "सोशल स्टूडियो" },
  devices: { en: "Phone & Laptop", hi: "फ़ोन और लैपटॉप" },
  cloud: { en: "Personal Cloud", hi: "पर्सनल क्लाउड" },
  cctv: { en: "Guardian CCTV", hi: "गार्जियन CCTV" },
  business: { en: "Finance & CRM", hi: "वित्त और CRM" },
  search: { en: "Personal Search", hi: "पर्सनल सर्च" },
  updates: { en: "Self-Update Skills", hi: "नए फीचर अपडेट" },
  v3hub: { en: "V3 Architecture", hi: "V3 आर्किटेक्चर" },
  diagnostics: { en: "Diagnostics & Backup", hi: "जाँच और बैकअप" },
  features: { en: "A–Z Features", hi: "A–Z फीचर" },
  platforms: { en: "Platforms", hi: "प्लेटफ़ॉर्म" },
  memory: { en: "Memory & Tasks", hi: "मेमोरी और कार्य" },
  security: { en: "Trust & Security", hi: "ट्रस्ट और सुरक्षा" },
  training: { en: "Model Training", hi: "मॉडल ट्रेनिंग" },
  about: { en: "About", hi: "परिचय" },
};

export const UI_TEXT = {
  tagline: {
    en: "Your Personal AI. Your Digital World.",
    hi: "आपका पर्सनल AI. आपकी डिजिटल दुनिया.",
  },
  subtitle: {
    en: "One modular Personal AI Operating Ecosystem connecting devices, knowledge, communication, and approval-gated actions.",
    hi: "एक मॉड्यूलर पर्सनल AI ऑपरेटिंग इकोसिस्टम जो डिवाइस, जानकारी, संचार और अनुमति-आधारित कार्यों को जोड़ता है।",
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
    en: "Isolated V3 development workspace — production Windows/VPS systems remain untouched and every domain reports its real stage.",
    hi: "आइसोलेटेड V3 डेवलपमेंट वर्कस्पेस — प्रोडक्शन Windows/VPS सिस्टम सुरक्षित हैं और हर मॉड्यूल की वास्तविक स्थिति दिखाई गई है।",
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
