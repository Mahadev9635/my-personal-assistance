import { Check, Copy, Loader2, Share2, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { Language, SocialDraft } from "../types";

interface SocialStudioViewProps {
  language: Language;
  drafts: SocialDraft[];
  onSaveDraft: (draft: Omit<SocialDraft, "id" | "createdAt">) => void;
  onDeleteDraft: (id: string) => void;
}

const PLATFORMS: SocialDraft["platform"][] = [
  "Instagram",
  "YouTube",
  "WhatsApp Status",
  "X / Twitter",
  "LinkedIn",
];

export function SocialStudioView({
  language,
  drafts,
  onSaveDraft,
  onDeleteDraft,
}: SocialStudioViewProps) {
  const [platform, setPlatform] = useState<SocialDraft["platform"]>("Instagram");
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("Friendly & authentic");
  const [tier, setTier] = useState<"standard" | "premium">("standard");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || loading) return;

    setLoading(true);
    setOutput("");
    setError(null);

    try {
      const prompt = `Create a ready-to-publish ${platform} post in ${language === "hi" ? "natural Hindi/Hinglish" : "English"} about: "${topic.trim()}". Tone: ${tone}. Include concise structure and relevant hashtags if appropriate for ${platform}.`;
      const res = await fetch(apiUrl("/api/assistant/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: prompt,
          language,
          mode: "social",
          tier,
          history: [],
          memories: [],
        }),
      });
      if (!res.ok || !res.body) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || "Could not generate social content.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let text = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const chunk of parts) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const evt = JSON.parse(line.slice(6));
          if (evt.type === "delta" && evt.text) {
            text += evt.text;
            setOutput(text);
          } else if (evt.type === "error") {
            throw new Error(evt.error);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate post.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShare = async (title: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text });
      } catch {
        // User cancelled share sheet
      }
    } else {
      await handleCopy("share", text);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === "hi" ? "सोशल मीडिया स्टूडियो" : "Social media studio"}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[68ch]">
          {language === "hi"
            ? "Instagram, YouTube, WhatsApp Status, X और LinkedIn के लिए हिंदी या English में पोस्ट तैयार करें और सीधे अपने फ़ोन के शेयर मेनू से भेजें।"
            : "Draft authentic posts for Instagram, YouTube, WhatsApp Status, X, and LinkedIn in Hindi or English, save drafts locally, and push them via your phone's Share menu."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <form onSubmit={(e) => void handleGenerate(e)} className="space-y-4">
            <div className="flex flex-wrap gap-1 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatform(p)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    platform === p
                      ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                      : "text-[#64748B]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                language === "hi"
                  ? "पोस्ट का विषय (जैसे: FRIEND AI का नया अपडेट)"
                  : "Topic (e.g., Sharing progress on FRIEND AI cross-device hub)"
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                aria-label="Tone"
                className="px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              >
                <option value="Friendly & authentic">Friendly & authentic</option>
                <option value="Crisp & professional">Crisp & professional</option>
                <option value="Energetic & short">Energetic & short</option>
                <option value="Thoughtful & educational">Thoughtful & educational</option>
              </select>

              <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
                {(["standard", "premium"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTier(t)}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      tier === t
                        ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                        : "text-[#64748B]"
                    }`}
                  >
                    {t === "premium" ? "Premium" : "Standard"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !topic.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {language === "hi" ? "पोस्ट तैयार करें" : "Generate draft"}
            </button>
          </form>

          {error && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{error}</p>}

          {output && (
            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
              <textarea
                value={output}
                onChange={(e) => setOutput(e.target.value)}
                rows={7}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveDraft({ platform, topic: topic.trim() || platform, content: output });
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                >
                  {language === "hi" ? "ड्राफ्ट सेव करें" : "Save draft"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy("current", output)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
                >
                  {copiedId === "current" ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare(topic || platform, output)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Saved Drafts */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {language === "hi" ? `सेव किए गए ड्राफ्ट (${drafts.length})` : `Saved drafts (${drafts.length})`}
          </h2>
          {drafts.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">
              {language === "hi"
                ? "तैयार किए गए पोस्ट यहाँ सहेजे जाएँगे।"
                : "Your saved social media drafts will appear here."}
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] max-h-[500px] overflow-y-auto">
              {drafts.map((d) => (
                <div key={d.id} className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span>
                      {d.platform} · {d.createdAt}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopy(d.id, d.content)}
                        className="p-1 hover:text-[#1E40AF]"
                        aria-label="Copy draft"
                      >
                        {copiedId === d.id ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDraft(d.id)}
                        className="p-1 hover:text-[#B91C1C]"
                        aria-label="Delete draft"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">{d.topic}</p>
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1] whitespace-pre-wrap line-clamp-4">
                    {d.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
