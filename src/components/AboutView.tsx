import { ShieldCheck, UserCheck } from "lucide-react";
import { OFFICIAL_CREATOR_ANSWER, OFFICIAL_CREATOR_NAME } from "../lib/appOperations";
import { Language } from "../types";

interface AboutViewProps {
  language: Language;
}

export function AboutView({ language }: AboutViewProps) {
  return (
    <div className="space-y-6 pb-12 max-w-3xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "FRIEND AI के बारे में" : "About FRIEND AI"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
          {language === "hi"
            ? "आधिकारिक निर्माता, डेवलपर जानकारी, सुरक्षा सिद्धांत और ओपन-सोर्स सूचना।"
            : "Official creator attribution, developer details, safety principles, and open-source notices."}
        </p>
      </div>

      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <UserCheck className="w-5 h-5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "आधिकारिक निर्माता और डेवलपर" : "Official Creator & Developer"}
            </p>
            <h2 className="text-xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {OFFICIAL_CREATOR_NAME}
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] pt-1">
              {OFFICIAL_CREATOR_ANSWER}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "एप्लिकेशन संस्करण" : "Application Version"}
            </p>
            <p className="font-mono font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
              FRIEND AI V3 (Isolated Development)
            </p>
          </div>
          <div>
            <p className="text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "मॉडल आर्किटेक्चर" : "Model Architecture"}
            </p>
            <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
              {language === "hi"
                ? "प्लगेबल इंजन (बिल्ट-इन या कस्टम / अपना मॉडल)"
                : "Pluggable engine (Built-in or Custom / Own Model)"}
            </p>
          </div>
          <div>
            <p className="text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "भाषा समर्थन" : "Languages"}
            </p>
            <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
              English · हिंदी · Hinglish
            </p>
          </div>
          <div>
            <p className="text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "भूमिका नियंत्रण" : "Access Separation"}
            </p>
            <p className="font-medium text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
              {language === "hi"
                ? "सत्यापित डेवलपर और मानक यूज़र मोड"
                : "Verified Developer & Standard User Mode"}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
          {language === "hi" ? "मुख्य सुरक्षा नियम" : "Core Safety Principles"}
        </h3>
        <ul className="space-y-1.5 text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
          <li>
            •{" "}
            {language === "hi"
              ? "हर महत्वपूर्ण कार्रवाई (ईमेल भेजना, डेटा बदलना, PC कमांड अनुरोध, CCTV प्रोफ़ाइल जोड़ना) से पहले यूज़र की स्पष्ट अनुमति अनिवार्य है।"
              : "Every state-changing or external action (sending Gmail, saving records, PC command requests, attaching cameras) waits for explicit user confirmation."}
          </li>
          <li>
            •{" "}
            {language === "hi"
              ? "गार्जियन CCTV कभी भी AI अनुमान के आधार पर अपने आप पुलिस रिपोर्ट दर्ज नहीं करता।"
              : "Guardian CCTV never automatically files police reports from motion or AI alerts."}
          </li>
          <li>
            •{" "}
            {language === "hi"
              ? "API कुंजियाँ और CCTV पासवर्ड ब्राउज़र या localStorage में सहेजे नहीं जाते।"
              : "API keys and CCTV passwords are never stored in browser UI or localStorage."}
          </li>
          <li>
            •{" "}
            {language === "hi"
              ? "मौजूदा Windows/VPS प्रोडक्शन सिस्टम पूरी तरह अलग और सुरक्षित रहते हैं।"
              : "Existing Windows/VPS production deployments remain completely separate and untouched."}
          </li>
        </ul>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-2">
        <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "ओपन-सोर्स और थर्ड-पार्टी सूचना" : "Third-Party & Open-Source Notice"}
        </h3>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
          {language === "hi"
            ? `FRIEND AI के मूल उत्पाद, डिज़ाइन और ब्रांडिंग के आधिकारिक निर्माता और डेवलपर ${OFFICIAL_CREATOR_NAME} हैं। सभी उपयोग किए गए ओपन-सोर्स पैकेज (React, Express, Tailwind CSS, Lucide Icons, Vite आदि) के मूल कॉपीराइट और लाइसेंस अपने-अपने स्वामियों के पास सुरक्षित हैं।`
            : `FRIEND AI product architecture and branding are created and developed by ${OFFICIAL_CREATOR_NAME}. Original third-party open-source copyright notices and licenses (such as React, Express, Tailwind CSS, Vite, Lucide Icons, and TypeScript) remain unchanged with their respective authors.`}
        </p>
      </section>
    </div>
  );
}
