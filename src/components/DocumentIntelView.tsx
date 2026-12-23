import { FileText, Image as ImageIcon, Loader2, Save, Wallet, X } from "lucide-react";
import { useRef, useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import { Language, ModelProviderConfig } from "../types";

interface DocAnalysisResult {
  documentType: string;
  summary: string;
  extractedText: string;
  keyPoints: string[];
  actionItems: string[];
  amountDetected: number;
}

interface DocumentIntelViewProps {
  language: Language;
  modelConfig: ModelProviderConfig;
  onSaveMemory: (title: string, content: string) => void;
  onAddExpense: (amount: number, note: string) => void;
}

export function DocumentIntelView({
  language,
  modelConfig,
  onSaveMemory,
  onAddExpense,
}: DocumentIntelViewProps) {
  const [textInput, setTextInput] = useState("");
  const [image, setImage] = useState<{
    mimeType: string;
    data: string;
    preview: string;
    name: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<DocAnalysisResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a PNG, JPEG, WebP, or GIF image of your document.");
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setError("Please choose an image smaller than 4.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === "string" ? reader.result : "";
      const base64 = str.split(",")[1] || "";
      if (base64) {
        setImage({ mimeType: file.type, data: base64, preview: str, name: file.name });
        setError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!textInput.trim() && !image) || loading) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    setResult(null);

    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/v3/document-analyze"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: textInput.trim(),
          language,
          modelConfig,
          image: image ? { mimeType: image.mimeType, data: image.data } : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Document analysis failed.");
      setResult(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze document.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi"
            ? "डॉक्यूमेंट इंटेलिजेंस और OCR स्टूडियो"
            : "Document intelligence & OCR"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[68ch]">
          {language === "hi"
            ? "रसीद, नोट्स या स्क्रीनशॉट की फ़ोटो अपलोड करें (या टेक्स्ट पेस्ट करें)। FRIEND AI टेक्स्ट निकालकर सारांश, कार्य-सूची और राशि पहचान लेगा।"
            : "Upload a receipt, handwritten note, or screenshot image (or paste text) to extract OCR text, summaries, action items, and detected monetary totals."}
        </p>
      </div>

      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
        <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <ImageIcon className="w-4 h-4" />
              {language === "hi" ? "इमेज / रसीद चुनें" : "Upload document image"}
            </button>

            {image && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-xs">
                <img src={image.preview} alt="Document preview" className="w-6 h-6 object-cover rounded" />
                <span className="truncate max-w-[180px]">{image.name}</span>
                <button type="button" onClick={() => setImage(null)} aria-label="Remove image">
                  <X className="w-3.5 h-3.5 text-[#64748B]" />
                </button>
              </div>
            )}
          </div>

          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder={
              language === "hi"
                ? "या किसी दस्तावेज़, अनुबंध या ईमेल का टेक्स्ट यहाँ पेस्ट करें..."
                : "Or paste document, invoice, or contract text here..."
            }
            className="w-full px-4 py-3 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
          />

          <button
            type="submit"
            disabled={loading || (!textInput.trim() && !image)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {language === "hi" ? "विश्लेषण और OCR करें" : "Analyze & Extract"}
          </button>
        </form>

        {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}
        {notice && <p className="text-xs text-[#15803D] dark:text-[#4ADE80] font-medium">{notice}</p>}
      </section>

      {result && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {result.documentType}
              </h2>
              {result.amountDetected > 0 && (
                <span className="text-sm font-mono font-semibold text-[#1E40AF] dark:text-[#60A5FA] tabular-nums">
                  Amount: {result.amountDetected.toLocaleString()}
                </span>
              )}
            </div>

            <p className="text-sm text-[#0F172A] dark:text-[#E2E8F0] leading-relaxed">
              {result.summary}
            </p>

            {result.keyPoints.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#64748B]">Key points</p>
                <ul className="space-y-1 text-sm text-[#475569] dark:text-[#CBD5E1]">
                  {result.keyPoints.map((pt, i) => (
                    <li key={i}>• {pt}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => {
                  onSaveMemory(result.documentType || "Document Summary", result.summary);
                  setNotice("Saved summary to Personal Memory.");
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
              >
                <Save className="w-3.5 h-3.5" />
                Save to Memory
              </button>
              {result.amountDetected > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onAddExpense(result.amountDetected, result.documentType || "Scanned receipt");
                    setNotice(`Logged ${result.amountDetected} to Finance & CRM.`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  Log as Expense
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Extracted text (OCR)
            </h3>
            <pre className="text-xs font-mono text-[#475569] dark:text-[#CBD5E1] whitespace-pre-wrap break-words max-h-64 overflow-y-auto bg-[#F8F9FB] dark:bg-[#0B0F17] p-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B]">
              {result.extractedText || "No text extracted."}
            </pre>

            {result.actionItems.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#64748B]">Action items</p>
                <ul className="space-y-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  {result.actionItems.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
