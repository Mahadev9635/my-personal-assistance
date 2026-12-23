import { Download, FileText, FolderOpen, Image as ImageIcon, Search, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  deleteVaultFile,
  formatBytes,
  listVaultFiles,
  saveVaultFile,
  VaultFileRecord,
} from "../lib/vaultDb";
import { Language } from "../types";
import { ConfirmActionModal } from "./ConfirmActionModal";

interface PersonalCloudViewProps {
  language: Language;
  onFileAudit: (detail: string) => void;
}

function guessCategory(mime: string): VaultFileRecord["category"] {
  if (mime.startsWith("image/")) return "Photo";
  if (mime.startsWith("audio/")) return "Audio";
  if (mime.includes("pdf") || mime.includes("text") || mime.includes("document")) {
    return "Document";
  }
  return "Other";
}

export function PersonalCloudView({ language, onFileAudit }: PersonalCloudViewProps) {
  const [files, setFiles] = useState<VaultFileRecord[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<VaultFileRecord["category"] | "all">("all");
  const [previewItem, setPreviewItem] = useState<{ record: VaultFileRecord; url: string } | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState<VaultFileRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = async () => {
    try {
      const rows = await listVaultFiles();
      setFiles(rows);
    } catch {
      setNotice("Unable to open local Personal Cloud vault in this browser.");
    }
  };

  useEffect(() => {
    void loadFiles();
  }, []);

  useEffect(() => {
    return () => {
      if (previewItem?.url) {
        URL.revokeObjectURL(previewItem.url);
      }
    };
  }, [previewItem]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    setNotice(null);
    for (const file of picked) {
      if (file.size > 15 * 1024 * 1024) {
        setNotice(`${file.name} exceeds the 15 MB browser vault limit.`);
        continue;
      }
      const record: VaultFileRecord = {
        id: `vault-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        category: guessCategory(file.type || ""),
        createdAt: new Date().toISOString(),
        blob: file,
      };
      await saveVaultFile(record);
      onFileAudit(`Uploaded ${file.name} (${formatBytes(file.size)})`);
    }
    await loadFiles();
    e.target.value = "";
  };

  const handleDownload = (rec: VaultFileRecord) => {
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = rec.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleOpenPreview = (rec: VaultFileRecord) => {
    if (previewItem?.url) {
      URL.revokeObjectURL(previewItem.url);
    }
    const url = URL.createObjectURL(rec.blob);
    setPreviewItem({ record: rec, url });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      if (category !== "all" && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
    });
  }, [files, search, category]);

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "पर्सनल क्लाउड वॉल्ट" : "Personal cloud vault"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 tabular-nums">
            {language === "hi"
              ? `${files.length} फ़ाइलें · ${formatBytes(totalBytes)} उपयोग में (ब्राउज़र IndexedDB वॉल्ट + CCTV स्नैपशॉट)`
              : `${files.length} files · ${formatBytes(totalBytes)} stored locally (documents, photos & CCTV snapshots)`}
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {language === "hi" ? "फ़ाइल अपलोड करें" : "Upload files"}
          </button>
        </div>
      </div>

      {notice && (
        <p className="text-xs text-[#B45309] dark:text-[#FBBF24]">{notice}</p>
      )}

      {/* Search & Category */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={language === "hi" ? "फ़ाइल का नाम खोजें..." : "Search vault files..."}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as VaultFileRecord["category"] | "all")}
          aria-label="Filter files by category"
          className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
        >
          <option value="all">All categories</option>
          <option value="Document">Document</option>
          <option value="Photo">Photo</option>
          <option value="CCTV Snapshot">CCTV Snapshot</option>
          <option value="Audio">Audio</option>
          <option value="Other">Other</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-3">
          <FolderOpen className="w-8 h-8 mx-auto text-[#94A3B8]" />
          <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {language === "hi"
              ? "आपका पर्सनल वॉल्ट अभी खाली है।"
              : "Your Personal Cloud vault is empty."}
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === "hi"
              ? "यहाँ दस्तावेज़ अपलोड करें या Guardian CCTV से स्नैपशॉट सेव करें।"
              : "Upload documents or photos here, or capture evidence snapshots from Guardian CCTV."}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-3 px-4">File</th>
                <th className="py-3 px-4 hidden sm:table-cell">Category</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {filtered.map((rec) => {
                const isImage = rec.mimeType.startsWith("image/");
                return (
                  <tr key={rec.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => (isImage ? handleOpenPreview(rec) : handleDownload(rec))}
                        className="inline-flex items-center gap-2.5 text-left font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#1E40AF] dark:hover:text-[#60A5FA]"
                      >
                        {isImage ? (
                          <ImageIcon className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#64748B] shrink-0" />
                        )}
                        <span className="truncate max-w-[240px]">{rec.name}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#94A3B8] hidden sm:table-cell">
                      {rec.category}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-right text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {formatBytes(rec.size)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDownload(rec)}
                        aria-label="Download file"
                        className="p-1.5 text-[#475569] dark:text-[#CBD5E1] hover:text-[#1E40AF]"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(rec)}
                        aria-label="Delete file"
                        className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
        {language === "hi"
          ? "ये फ़ाइलें इस डिवाइस के ब्राउज़र IndexedDB वॉल्ट में सुरक्षित रहती हैं (कोई नकली डेटा नहीं)।"
          : "Files are stored privately in this device's IndexedDB vault — no fake placeholders. For cross-network cloud backup, connect cloud storage."}
      </p>

      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="max-w-3xl w-full bg-white dark:bg-[#111827] rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <p className="text-sm font-medium truncate">{previewItem.record.name}</p>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-xs text-[#1E40AF] dark:text-[#60A5FA]"
              >
                Close
              </button>
            </div>
            <img
              src={previewItem.url}
              alt={previewItem.record.name}
              className="w-full max-h-[70vh] object-contain bg-black"
            />
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmDelete)}
        title={language === "hi" ? "फ़ाइल हटाएँ?" : "Delete file from vault?"}
        description={
          confirmDelete
            ? `"${confirmDelete.name}" (${formatBytes(confirmDelete.size)}) will be permanently removed from your local vault.`
            : ""
        }
        confirmLabel={language === "hi" ? "हटाएँ" : "Delete"}
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          void deleteVaultFile(target.id).then(loadFiles);
        }}
      />
    </div>
  );
}
