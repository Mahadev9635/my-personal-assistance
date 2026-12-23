import { Camera, CameraOff, Plus, RefreshCw, ShieldAlert, Trash2, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveVaultFile } from "../lib/vaultDb";
import { CctvAlertLog, CctvCameraKind, CctvCameraSource, Language } from "../types";

interface CctvGuardianViewProps {
  language: Language;
  cameras: CctvCameraSource[];
  alerts: CctvAlertLog[];
  onAddCamera: (camera: Omit<CctvCameraSource, "id" | "addedAt">) => void;
  onDeleteCamera: (id: string) => void;
  onAddAlert: (alert: CctvAlertLog) => void;
  onSnapshotSaved: (fileName: string) => void;
}

interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

function validateCameraUrl(kind: CctvCameraKind, rawUrl: string): { ok: boolean; error?: string; clean?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter a camera stream URL." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Please enter a valid URL." };
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "Do not include passwords or credentials in the URL. Keep camera credentials in your local bridge agent.",
    };
  }
  if (kind === "http_mjpeg" && parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "IP camera / MJPEG URL must start with https:// or http://." };
  }
  if (kind === "rtsp_bridge" && parsed.protocol !== "rtsp:" && parsed.protocol !== "rtsps:") {
    return { ok: false, error: "RTSP profile URL must start with rtsp:// or rtsps://." };
  }
  return { ok: true, clean: trimmed };
}

export function CctvGuardianView({
  language,
  cameras,
  alerts,
  onAddCamera,
  onDeleteCamera,
  onAddAlert,
  onSnapshotSaved,
}: CctvGuardianViewProps) {
  const [selectedCameraId, setSelectedCameraId] = useState<string>("default");
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceOption[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [mjpegTick, setMjpegTick] = useState<number>(0);
  const [mjpegError, setMjpegError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add camera form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newKind, setNewKind] = useState<CctvCameraKind>("device");
  const [newUrl, setNewUrl] = useState("");
  const [newDeviceId, setNewDeviceId] = useState("");
  const [newRefreshSec, setNewRefreshSec] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const lastAlertAtRef = useRef<number>(0);

  const activeCamera =
    selectedCameraId === "default"
      ? null
      : cameras.find((c) => c.id === selectedCameraId) ?? null;

  const activeCameraLabel = activeCamera
    ? activeCamera.name
    : language === "hi"
      ? "फ़ोन / लैपटॉप कैमरा"
      : "Built-in / USB Camera";

  const listVideoDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices
        .filter((d) => d.kind === "videoinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setAvailableDevices(vids);
    } catch {
      // ignore permission-gated labels
    }
  }, []);

  useEffect(() => {
    void listVideoDevices();
  }, [listVideoDevices]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevFrameRef.current = null;
    setStreaming(false);
  }, []);

  const startDeviceCamera = async (
    mode: "environment" | "user" = facingMode,
    deviceIdOverride?: string,
  ) => {
    setError(null);
    setNotice(null);
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        language === "hi"
          ? "इस ब्राउज़र में कैमरा एक्सेस उपलब्ध नहीं है।"
          : "Camera access is not supported in this browser.",
      );
      return;
    }
    try {
      const videoConstraint: MediaTrackConstraints = deviceIdOverride
        ? { deviceId: { exact: deviceIdOverride }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreaming(true);
      void listVideoDevices();
    } catch {
      setError(
        language === "hi"
          ? "कैमरा अनुमति नहीं मिली या चुना गया कैमरा जुड़ा नहीं है।"
          : "Camera permission was denied or the selected camera device is not connected.",
      );
    }
  };

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Reset active stream when switching camera selection
  const handleSelectCamera = (id: string) => {
    stopCamera();
    setError(null);
    setNotice(null);
    setMjpegError(false);
    setSelectedCameraId(id);
  };

  // Optional auto-refresh for IP snapshot URLs
  useEffect(() => {
    if (
      !activeCamera ||
      activeCamera.kind !== "http_mjpeg" ||
      !activeCamera.refreshSeconds ||
      activeCamera.refreshSeconds <= 0
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setMjpegError(false);
      setMjpegTick(Date.now());
    }, activeCamera.refreshSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [activeCamera]);

  // Genuine frame-delta motion detection for active device camera
  useEffect(() => {
    if (!streaming || !motionEnabled) return;

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const w = 120;
      const h = 90;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const curr = ctx.getImageData(0, 0, w, h).data;
      const prev = prevFrameRef.current;

      if (prev && prev.length === curr.length) {
        let changed = 0;
        for (let i = 0; i < curr.length; i += 16) {
          const diff =
            Math.abs(curr[i] - prev[i]) +
            Math.abs(curr[i + 1] - prev[i + 1]) +
            Math.abs(curr[i + 2] - prev[i + 2]);
          if (diff > 65) changed++;
        }
        const totalSamples = Math.floor(curr.length / 16);
        const pct = Math.round((changed / Math.max(totalSamples, 1)) * 100);
        const now = Date.now();
        if (pct >= 18 && now - lastAlertAtRef.current > 8000) {
          lastAlertAtRef.current = now;
          onAddAlert({
            id: `alert-${now}`,
            cameraName: activeCameraLabel,
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
            motionScore: pct,
            note:
              language === "hi"
                ? `[${activeCameraLabel}] हलचल दर्ज हुई (${pct}%) — केवल मालिक समीक्षा के लिए`
                : `[${activeCameraLabel}] Motion detected (${pct}%) — queued for owner review`,
          });
        }
      }
      prevFrameRef.current = new Uint8ClampedArray(curr);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [streaming, motionEnabled, language, activeCameraLabel, onAddAlert]);

  const handleCaptureSnapshot = async () => {
    const video = videoRef.current;
    if (!video || !streaming) return;

    const snapCanvas = document.createElement("canvas");
    snapCanvas.width = video.videoWidth || 1280;
    snapCanvas.height = video.videoHeight || 720;
    const ctx = snapCanvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);

    snapCanvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const safeCam = activeCameraLabel.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 24);
        const name = `cctv-${safeCam}-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`;
        await saveVaultFile({
          id: `cctv-${Date.now()}`,
          name,
          mimeType: "image/jpeg",
          size: blob.size,
          category: "CCTV Snapshot",
          createdAt: new Date().toISOString(),
          blob,
        });
        onSnapshotSaved(name);
        setNotice(
          language === "hi"
            ? `स्नैपशॉट "${name}" पर्सनल क्लाउड वॉल्ट में सेव हुआ।`
            : `Evidence snapshot saved to Personal Cloud: ${name}`,
        );
      },
      "image/jpeg",
      0.88,
    );
  };

  const handleSaveNewCamera = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const name = newName.trim();
    if (!name) {
      setFormError(language === "hi" ? "कृपया कैमरे का नाम लिखें।" : "Please enter a camera name.");
      return;
    }

    if (newKind === "http_mjpeg" || newKind === "rtsp_bridge") {
      const check = validateCameraUrl(newKind, newUrl);
      if (!check.ok) {
        setFormError(check.error || "Invalid URL.");
        return;
      }
      onAddCamera({
        name,
        location: newLocation.trim() || "General",
        kind: newKind,
        streamUrl: check.clean,
        refreshSeconds: newKind === "http_mjpeg" ? newRefreshSec : undefined,
      });
    } else {
      onAddCamera({
        name,
        location: newLocation.trim() || "Local Device",
        kind: "device",
        deviceId: newDeviceId || undefined,
      });
    }

    setNewName("");
    setNewLocation("");
    setNewUrl("");
    setNewDeviceId("");
    setNewRefreshSec(0);
    setShowAddForm(false);
    setNotice(
      language === "hi"
        ? `कैमरा "${name}" जोड़ दिया गया।`
        : `Attached camera "${name}".`,
    );
  };

  const buildMjpegSrc = (cam: CctvCameraSource): string => {
    const base = cam.streamUrl || "";
    if (!cam.refreshSeconds || cam.refreshSeconds <= 0 || !mjpegTick) return base;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}_t=${mjpegTick}`;
  };

  const isDeviceMode = !activeCamera || activeCamera.kind === "device";
  const isMjpegMode = activeCamera?.kind === "http_mjpeg";
  const isRtspMode = activeCamera?.kind === "rtsp_bridge";

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "गार्जियन CCTV मॉनिटर" : "Guardian CCTV monitor"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[70ch]">
            {language === "hi"
              ? "अपने USB/लैपटॉप/फ़ोन कैमरे, IP MJPEG/स्नैपशॉट कैमरे या RTSP CCTV प्रोफ़ाइल जोड़ें और सुरक्षित रूप से मॉनिटर करें।"
              : "Attach your own USB/device webcams, IP camera MJPEG/snapshot streams, or RTSP/ONVIF camera profiles for private owner monitoring."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((v) => !v);
            setFormError(null);
            void listVideoDevices();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {language === "hi" ? "CCTV कैमरा जोड़ें" : "Attach CCTV camera"}
        </button>
      </div>

      {/* Mandatory Safety Guardrail */}
      <div className="p-4 rounded-xl bg-[#FFFBEB] dark:bg-[#451A03]/30 border border-[#FDE68A] dark:border-[#78350F] flex items-start gap-2.5 text-sm text-[#78350F] dark:text-[#FDE68A]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309] dark:text-[#FBBF24]" />
        <span>
          {language === "hi"
            ? "सुरक्षा नियम: Guardian AI prediction के आधार पर अपने-आप police report नहीं भेजेगा। URL में कैमरा पासवर्ड कभी न डालें।"
            : "Safety rule: Guardian never auto-files police reports based on AI predictions. Never place camera passwords inside URLs — keep credentials inside your local bridge agent."}
        </span>
      </div>

      {/* Add Camera Form */}
      {showAddForm && (
        <section className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "नया CCTV कैमरा अटैच करें" : "Attach a new camera"}
          </h2>

          <form onSubmit={handleSaveNewCamera} className="space-y-4">
            <div className="flex flex-wrap gap-1.5 p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg w-fit">
              {(
                [
                  { id: "device", en: "USB / Phone / Webcam", hi: "USB / फ़ोन / वेबकैम" },
                  { id: "http_mjpeg", en: "IP MJPEG / Snapshot", hi: "IP MJPEG / स्नैपशॉट" },
                  { id: "rtsp_bridge", en: "RTSP / ONVIF Profile", hi: "RTSP / ONVIF प्रोफ़ाइल" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setNewKind(opt.id);
                    setFormError(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    newKind === opt.id
                      ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                      : "text-[#64748B]"
                  }`}
                >
                  {language === "hi" ? opt.hi : opt.en}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "कैमरे का नाम" : "Camera name"}
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={language === "hi" ? "जैसे: मेन गेट, दुकान, हॉल" : "e.g., Main Gate, Shop, Office"}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {language === "hi" ? "स्थान / कमरा" : "Location / room"}
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder={language === "hi" ? "जैसे: घर के बाहर" : "e.g., Front entrance"}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                />
              </div>

              {newKind === "device" ? (
                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                    {language === "hi" ? "कनेक्टेड कैमरा चुनें" : "Select connected camera device"}
                  </label>
                  <select
                    value={newDeviceId}
                    onChange={(e) => setNewDeviceId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                  >
                    <option value="">
                      {language === "hi" ? "डिफ़ॉल्ट कैमरा (ऑटो)" : "Default device camera (Auto)"}
                    </option>
                    {availableDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                      {newKind === "http_mjpeg"
                        ? language === "hi"
                          ? "IP कैमरा MJPEG / स्नैपशॉट URL (बिना पासवर्ड)"
                          : "IP Camera MJPEG / snapshot URL (no embedded password)"
                        : language === "hi"
                          ? "RTSP / ONVIF स्ट्रीम URL (बिना पासवर्ड)"
                          : "RTSP / ONVIF stream URL (no embedded password)"}
                    </label>
                    <input
                      type="text"
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      placeholder={
                        newKind === "http_mjpeg"
                          ? "https://camera.example.com/video.mjpg"
                          : "rtsp://192.168.1.50:554/stream1"
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                    />
                  </div>

                  {newKind === "http_mjpeg" && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                        {language === "hi"
                          ? "ऑटो-रिफ़्रेश अंतराल (स्नैपशॉट URL के लिए)"
                          : "Auto-refresh interval (for static snapshot URLs)"}
                      </label>
                      <select
                        value={newRefreshSec}
                        onChange={(e) => setNewRefreshSec(Number(e.target.value))}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B0F17]"
                      >
                        <option value={0}>
                          {language === "hi" ? "लगातार स्ट्रीम (MJPEG)" : "Continuous stream (MJPEG)"}
                        </option>
                        <option value={2}>2s</option>
                        <option value={5}>5s</option>
                        <option value={10}>10s</option>
                      </select>
                    </div>
                  )}

                  {newKind === "rtsp_bridge" && (
                    <p className="md:col-span-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {language === "hi"
                        ? "नोट: वेब ब्राउज़र सीधे RTSP स्ट्रीम नहीं चला सकते। यह प्रोफ़ाइल यहाँ सेव रहेगी और आपके लोकल Windows ब्रिज एजेंट / WebRTC गेटवे से जुड़ने पर लाइव चलेगी।"
                        : "Note: Standard web browsers cannot play raw RTSP streams directly. Saving this profile prepares it for your local Windows bridge agent or WebRTC/HLS gateway."}
                    </p>
                  )}
                </>
              )}
            </div>

            {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
              >
                {language === "hi" ? "कैमरा सेव करें" : "Save camera"}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
              >
                {language === "hi" ? "रद्द करें" : "Cancel"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Attached Cameras Bar */}
      <section className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSelectCamera("default")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
            selectedCameraId === "default"
              ? "border-[#1E40AF] bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA]"
              : "border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#475569] dark:text-[#CBD5E1]"
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          {language === "hi" ? "डिफ़ॉल्ट कैमरा" : "Default device"}
        </button>

        {cameras.map((cam) => {
          const active = selectedCameraId === cam.id;
          return (
            <div
              key={cam.id}
              className={`inline-flex items-center rounded-lg border overflow-hidden ${
                active
                  ? "border-[#1E40AF] bg-[#EFF6FF] dark:bg-[#1E293B]"
                  : "border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]"
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectCamera(cam.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium ${
                  active ? "text-[#1E40AF] dark:text-[#60A5FA]" : "text-[#0F172A] dark:text-[#E2E8F0]"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{cam.name}</span>
                <span className="text-[10px] opacity-70">
                  {cam.kind === "rtsp_bridge"
                    ? "RTSP"
                    : cam.kind === "http_mjpeg"
                      ? "IP"
                      : "USB"}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Remove ${cam.name}`}
                onClick={() => {
                  if (selectedCameraId === cam.id) handleSelectCamera("default");
                  onDeleteCamera(cam.id);
                }}
                className="px-2 py-2 text-[#64748B] hover:text-[#B91C1C] border-l border-[#E2E8F0] dark:border-[#334155]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
          <div className="relative bg-[#0B0F17] aspect-video flex items-center justify-center">
            {isDeviceMode && (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${streaming ? "block" : "hidden"}`}
                />
                {!streaming && (
                  <div className="text-center p-8 space-y-2 text-[#94A3B8]">
                    <CameraOff className="w-10 h-10 mx-auto" />
                    <p className="text-sm font-medium text-white">{activeCameraLabel}</p>
                    <p className="text-xs">
                      {language === "hi"
                        ? "कैमरा बंद है। शुरू करने के लिए नीचे क्लिक करें।"
                        : "Camera is off. Click Start camera below."}
                    </p>
                  </div>
                )}
              </>
            )}

            {isMjpegMode && activeCamera && (
              !mjpegError ? (
                <img
                  src={buildMjpegSrc(activeCamera)}
                  alt={`${activeCamera.name} live feed`}
                  onError={() => setMjpegError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-8 space-y-2 text-[#94A3B8] max-w-md">
                  <CameraOff className="w-10 h-10 mx-auto" />
                  <p className="text-sm text-white">{activeCamera.name}</p>
                  <p className="text-xs">
                    {language === "hi"
                      ? "इस IP कैमरा URL से स्ट्रीम लोड नहीं हो सकी। जाँचें कि कैमरा चालू है और ब्राउज़र HTTPS पर होने पर URL भी HTTPS है।"
                      : "Could not load this IP camera URL. Confirm the camera is online and uses HTTPS when viewed from an HTTPS browser."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMjpegError(false);
                      setMjpegTick(Date.now());
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E40AF] rounded-lg"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                </div>
              )
            )}

            {isRtspMode && activeCamera && (
              <div className="text-center p-8 space-y-2 text-[#94A3B8] max-w-lg">
                <Camera className="w-10 h-10 mx-auto text-[#60A5FA]" />
                <p className="text-base font-medium text-white">
                  {activeCamera.name} · {activeCamera.location}
                </p>
                <p className="text-xs font-mono text-[#CBD5E1] break-all">
                  {activeCamera.streamUrl}
                </p>
                <p className="text-xs pt-2">
                  {language === "hi"
                    ? "स्टेटस: लोकल ब्रिज आवश्यक — आपका RTSP कैमरा प्रोफ़ाइल सुरक्षित रूप से सेव है। लाइव वीडियो के लिए अपने Windows PC ब्रिज एजेंट या WebRTC/HLS गेटवे को जोड़ें।"
                    : "Status: Local bridge required — your RTSP profile is saved securely without passwords. Connect your local Windows bridge agent or WebRTC/HLS gateway to view live video in the browser."}
                </p>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center gap-2">
              {isDeviceMode ? (
                !streaming ? (
                  <button
                    type="button"
                    onClick={() => void startDeviceCamera(facingMode, activeCamera?.deviceId)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    <Camera className="w-4 h-4" />
                    {language === "hi" ? "कैमरा शुरू करें" : "Start camera"}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg"
                    >
                      <CameraOff className="w-4 h-4" />
                      {language === "hi" ? "बंद करें" : "Stop"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCaptureSnapshot()}
                      className="px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                    >
                      {language === "hi" ? "स्नैपशॉट सेव करें" : "Save snapshot"}
                    </button>
                    {!activeCamera?.deviceId && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = facingMode === "environment" ? "user" : "environment";
                          setFacingMode(next);
                          void startDeviceCamera(next);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {language === "hi" ? "कैमरा बदलें" : "Flip"}
                      </button>
                    )}
                  </>
                )
              ) : isMjpegMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setMjpegError(false);
                    setMjpegTick(Date.now());
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg"
                >
                  <RefreshCw className="w-4 h-4" />
                  {language === "hi" ? "फ़ीड रिफ़्रेश करें" : "Refresh feed"}
                </button>
              ) : (
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {language === "hi"
                    ? "RTSP प्रोफ़ाइल सेव है (लोकल ब्रिज के माध्यम से स्ट्रीम)"
                    : "RTSP profile saved (requires local bridge for live stream)"}
                </span>
              )}
            </div>

            {isDeviceMode && (
              <button
                type="button"
                onClick={() => setMotionEnabled((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  motionEnabled
                    ? "border-[#15803D] text-[#15803D] dark:border-[#4ADE80] dark:text-[#4ADE80]"
                    : "border-[#E2E8F0] dark:border-[#334155] text-[#64748B]"
                }`}
              >
                {motionEnabled
                  ? language === "hi"
                    ? "मोशन जाँच चालू"
                    : "Motion alerts on"
                  : language === "hi"
                    ? "मोशन जाँच बंद"
                    : "Motion alerts off"}
              </button>
            )}
          </div>

          {(error || notice) && (
            <div className="px-4 pb-4 text-xs">
              {error && <p className="text-[#B91C1C] dark:text-[#F87171]">{error}</p>}
              {notice && <p className="text-[#15803D] dark:text-[#4ADE80]">{notice}</p>}
            </div>
          )}
        </section>

        {/* Alert Log */}
        <section className="lg:col-span-4 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "मालिक अलर्ट लॉग" : "Owner review log"}
          </h2>

          {alerts.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4">
              {language === "hi"
                ? "अभी कोई मोशन अलर्ट दर्ज नहीं हुआ है।"
                : "No motion alerts recorded yet."}
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] max-h-[340px] overflow-y-auto">
              {alerts.slice(0, 20).map((a) => (
                <div key={a.id} className="py-2.5 space-y-0.5 text-xs">
                  <p className="font-mono text-[#64748B] tabular-nums">{a.timestamp}</p>
                  <p className="text-[#0F172A] dark:text-[#E2E8F0]">{a.note}</p>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] pt-3 border-t border-[#F1F5F9] dark:border-[#1E293B]">
            {language === "hi"
              ? "USB/फ़ोन कैमरे तुरंत लाइव चलते हैं। LAN RTSP/ONVIF CCTV कैमरों के लिए लोकल Windows ब्रिज आवश्यक होता है।"
              : "USB/device cameras stream immediately; raw LAN RTSP/ONVIF CCTV cameras need your local Windows bridge agent."}
          </p>
        </section>
      </div>
    </div>
  );
}
