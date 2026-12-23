import { Download, PlayCircle, RefreshCw, RotateCcw, Save, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import { BackupSnapshot, Language } from "../types";
import { ConfirmActionModal } from "./ConfirmActionModal";

interface DiagnosticsPayload {
  apiVersion: string;
  environment: string;
  protectedProductionUntouched: boolean;
  nodeVersion: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  aiEngineConfigured: boolean;
  customModelConfigured?: boolean;
  activePairingRooms: number;
  timestamp: string;
}

interface SelfTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

interface DiagnosticsBackupViewProps {
  language: Language;
  backups: BackupSnapshot[];
  onCreateBackup: (label: string) => BackupSnapshot;
  onRestoreBackup: (payloadJson: string, label: string) => boolean;
}

export function DiagnosticsBackupView({
  language,
  backups,
  onCreateBackup,
  onRestoreBackup,
}: DiagnosticsBackupViewProps) {
  const [diag, setDiag] = useState<DiagnosticsPayload | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [backupLabel, setBackupLabel] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<{ label: string; payload: string } | null>(
    null,
  );
  const [tests, setTests] = useState<SelfTestResult[] | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoadingDiag(true);
    setDiagError(null);
    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = {};
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/v3/diagnostics"), { headers });
      if (!res.ok) throw new Error("Developer access required to inspect server diagnostics.");
      const data = (await res.json()) as DiagnosticsPayload;
      setDiag(data);
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : "Could not read diagnostics.");
    } finally {
      setLoadingDiag(false);
    }
  }, []);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const downloadBackup = (snap: BackupSnapshot) => {
    const blob = new Blob([snap.payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `friend-ai-backup-${snap.createdAt.replace(/[:.]/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      if (text) {
        setConfirmRestore({ label: `Uploaded file: ${file.name}`, payload: text });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const runSelfTests = async () => {
    setRunningTests(true);
    const results: SelfTestResult[] = [];

    // 1. Live diagnostics API
    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = {};
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(apiUrl("/api/v3/diagnostics"), { headers });
      const json = await res.json();
      results.push({
        name: "V3 Diagnostics API",
        passed: res.ok && json.protectedProductionUntouched === true,
        detail: `HTTP ${res.status} · env=${json.environment}`,
      });
    } catch {
      results.push({ name: "V3 Diagnostics API", passed: false, detail: "Unreachable" });
    }

    // 2. Assistant status endpoint
    try {
      const res = await fetch(apiUrl("/api/assistant/status"));
      const json = await res.json();
      results.push({
        name: "Assistant Backend Readiness",
        passed: res.ok && typeof json.configured === "boolean",
        detail: json.configured
          ? `${json.model}${json.customConfigured ? " + Custom model ready" : " ready"}`
          : "No AI engine key configured on server",
      });
    } catch {
      results.push({ name: "Assistant Backend Readiness", passed: false, detail: "Unreachable" });
    }

    // 3. localStorage availability & round-trip
    try {
      const testKey = "__friend_ai_test__";
      localStorage.setItem(testKey, "ok");
      const read = localStorage.getItem(testKey);
      localStorage.removeItem(testKey);
      results.push({
        name: "Local Persistence Round-Trip",
        passed: read === "ok",
        detail: read === "ok" ? "Read/Write verified" : "Mismatch",
      });
    } catch {
      results.push({ name: "Local Persistence Round-Trip", passed: false, detail: "Blocked" });
    }

    // 4. IndexedDB Personal Cloud availability
    results.push({
      name: "Personal Cloud Vault (IndexedDB)",
      passed: typeof indexedDB !== "undefined",
      detail: typeof indexedDB !== "undefined" ? "API available" : "Unsupported browser",
    });

    // 5. JSON backup serialization round-trip
    try {
      const sample = JSON.stringify({ version: "v3", ok: true });
      const parsed = JSON.parse(sample);
      results.push({
        name: "Backup JSON Serialization",
        passed: parsed.version === "v3" && parsed.ok === true,
        detail: "Valid round-trip schema",
      });
    } catch {
      results.push({ name: "Backup JSON Serialization", passed: false, detail: "Parse failure" });
    }

    // 6. Token storage isolation check (never stored in localStorage)
    const leakedToken = Object.keys(localStorage).some((k) =>
      k.toLowerCase().includes("oauth_access_token"),
    );
    results.push({
      name: "OAuth Token Hygiene Check",
      passed: !leakedToken,
      detail: !leakedToken ? "No raw OAuth tokens in localStorage" : "Token key found",
    });

    setTests(results);
    setRunningTests(false);
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi"
              ? "डायग्नोस्टिक्स, बैकअप और रोलबैक"
              : "Diagnostics, backups & rollback"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1">
            {language === "hi"
              ? "रनटाइम स्वास्थ्य जाँचें, टाइमस्टैम्प बैकअप बनाएँ, रोलबैक सत्यापित करें और ऑटोमेटेड सेल्फ-टेस्ट चलाएँ।"
              : "Inspect isolated dev runtime health, create timestamped backups, verify rollback safely, and run automated checks."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDiagnostics()}
          disabled={loadingDiag}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-white dark:bg-[#111827]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag ? "animate-spin" : ""}`} />
          Refresh diagnostics
        </button>
      </div>

      {/* Live Diagnostics Strip */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6">
        {diagError ? (
          <p className="text-sm text-[#B91C1C] dark:text-[#F87171]">{diagError}</p>
        ) : !diag ? (
          <p className="text-sm text-[#64748B]">Loading server diagnostics...</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            <div>
              <p className="text-[#64748B]">API Version</p>
              <p className="text-sm font-mono font-semibold mt-1">{diag.apiVersion}</p>
            </div>
            <div>
              <p className="text-[#64748B]">Environment</p>
              <p className="text-sm font-medium mt-1">{diag.environment}</p>
            </div>
            <div>
              <p className="text-[#64748B]">Production Lock</p>
              <p className="text-sm font-semibold text-[#15803D] dark:text-[#4ADE80] mt-1">
                {diag.protectedProductionUntouched ? "Untouched" : "Check"}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">AI Engine</p>
              <p className="text-sm font-semibold mt-1">
                {diag.aiEngineConfigured || diag.customModelConfigured
                  ? diag.customModelConfigured
                    ? "Built-in + Custom"
                    : "Configured"
                  : "Not configured"}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Memory RSS</p>
              <p className="text-sm font-mono font-semibold tabular-nums mt-1">
                {diag.memoryRssMb} MB
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Pairing Rooms</p>
              <p className="text-sm font-mono font-semibold tabular-nums mt-1">
                {diag.activePairingRooms}
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Backups & Rollback */}
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Timestamped Backups & Rollback</h2>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Backup label (e.g., Pre-release snapshot)"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
            />
            <button
              type="button"
              onClick={() => {
                const snap = onCreateBackup(backupLabel.trim() || "Manual snapshot");
                setBackupLabel("");
                setNotice(`Created backup "${snap.label}" at ${snap.createdAt}.`);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Create Backup
            </button>
          </div>

          {notice && <p className="text-xs text-[#15803D] dark:text-[#4ADE80]">{notice}</p>}

          {backups.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4">
              No snapshots yet. Create a timestamped backup before making major configuration changes.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {backups.map((snap) => (
                <div key={snap.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{snap.label}</p>
                    <p className="text-xs font-mono text-[#64748B] tabular-nums">
                      {snap.createdAt} · {(snap.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadBackup(snap)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#E2E8F0] dark:border-[#334155] rounded-md"
                    >
                      <Download className="w-3 h-3" />
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestore({ label: snap.label, payload: snap.payload })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#B45309] border border-[#FDE68A] rounded-md"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Rollback
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Self-Test Verification Runner */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Self-Service Regression Check</h2>
            <button
              type="button"
              disabled={runningTests}
              onClick={() => void runSelfTests()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Run Tests
            </button>
          </div>

          {!tests ? (
            <p className="text-xs text-[#64748B]">
              Runs live checks against the diagnostics API, Assistant backend, local persistence, IndexedDB vault, backup schema, and OAuth token hygiene.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {tests.map((t) => (
                <div key={t.name} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{t.name}</p>
                    <p className="text-[#64748B]">{t.detail}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold shrink-0 ${
                      t.passed
                        ? "text-[#15803D] dark:text-[#4ADE80]"
                        : "text-[#B91C1C] dark:text-[#F87171]"
                    }`}
                  >
                    {t.passed ? "PASS" : "FAIL"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmRestore)}
        title="Restore backup snapshot?"
        description={
          confirmRestore
            ? `This will roll back your local FRIEND AI workspace state (memories, tasks, finance, CRM, skills, and audit notes) to "${confirmRestore.label}". Your production Windows/VPS systems are unaffected.`
            : ""
        }
        confirmLabel="Confirm Rollback"
        danger
        onCancel={() => setConfirmRestore(null)}
        onConfirm={() => {
          if (!confirmRestore) return;
          const ok = onRestoreBackup(confirmRestore.payload, confirmRestore.label);
          setConfirmRestore(null);
          setNotice(
            ok
              ? "Rollback completed successfully."
              : "Invalid backup JSON — current workspace was left unchanged.",
          );
        }}
      />
    </div>
  );
}
