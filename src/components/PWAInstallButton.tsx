import { Download, X } from "lucide-react";
import { useState } from "react";
import { usePWAInstall } from "../lib/usePWAInstall";
import { Language } from "../types";

interface PWAInstallButtonProps {
  language: Language;
}

export function PWAInstallButton({ language }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{language === "hi" ? "ऐप इंस्टॉल करें" : "Install App"}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#1E293B] rounded-lg whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{language === "hi" ? "iOS पर इंस्टॉल" : "Install on iOS"}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] p-6 shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {language === "hi" ? "iPhone / iPad पर इंस्टॉल करें" : "Install on iPhone / iPad"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 text-[#64748B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#475569] dark:text-[#CBD5E1] list-decimal list-inside leading-relaxed">
                <li>
                  {language === "hi" ? (
                    <>Safari टूलबार में <strong>Share</strong> बटन दबाएँ।</>
                  ) : (
                    <>Tap the <strong>Share</strong> button in the Safari toolbar.</>
                  )}
                </li>
                <li>
                  {language === "hi" ? (
                    <>नीचे स्क्रॉल करके <strong>Add to Home Screen</strong> चुनें।</>
                  ) : (
                    <>Scroll down and tap <strong>Add to Home Screen</strong>.</>
                  )}
                </li>
                <li>
                  {language === "hi" ? (
                    <>ऊपर दाईं ओर <strong>Add</strong> दबाएँ।</>
                  ) : (
                    <>Tap <strong>Add</strong> in the top-right corner.</>
                  )}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 text-xs font-medium rounded-lg bg-[#1E40AF] text-white"
              >
                {language === "hi" ? "ठीक है" : "Got it"}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
