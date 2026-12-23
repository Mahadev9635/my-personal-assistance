import {
  Camera,
  CameraOff,
  CircleDot,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Send,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, apiUrl } from "../lib/apiClient";
import { getCurrentIdToken } from "../lib/firebaseAuth";
import {
  AccessProfile,
  CallSignalEvent,
  CallSignalKind,
  Language,
  MessengerContact,
  MessengerMessage,
  MessengerStatusItem,
  NavSection,
} from "../types";

interface MessengerViewProps {
  language: Language;
  accessProfile: AccessProfile;
  onOpenSignIn: () => void;
  onNavigate: (section: NavSection) => void;
}

const COMMUNITY_ROOM_KEY = "community";
const STATUS_COLORS = ["#1E40AF", "#0F172A", "#15803D", "#7C2D12", "#4338CA", "#0F766E"];

function makeDirectRoomKey(a: string, b: string): string {
  return `direct:${[a, b].sort().join(":")}`;
}

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface ActiveCallState {
  callId: string;
  peerKey: string;
  peerName: string;
  mediaType: "audio" | "video";
  phase: "incoming" | "outgoing" | "connected";
}

export function MessengerView({
  language,
  accessProfile,
  onOpenSignIn,
  onNavigate,
}: MessengerViewProps) {
  const [tab, setTab] = useState<"chats" | "status" | "calls">("chats");
  const [contacts, setContacts] = useState<MessengerContact[]>([]);
  const [selfKey, setSelfKey] = useState<string>(accessProfile.contactKey || "");
  const [activePeer, setActivePeer] = useState<MessengerContact | null>(null); // null => Group room
  const [messages, setMessages] = useState<MessengerMessage[]>([]);
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);

  const [statuses, setStatuses] = useState<MessengerStatusItem[]>([]);
  const [statusText, setStatusText] = useState("");
  const [statusBg, setStatusBg] = useState(STATUS_COLORS[0]);
  const [statusImage, setStatusImage] = useState<string | undefined>(undefined);
  const [postingStatus, setPostingStatus] = useState(false);

  const [messengerNotice, setMessengerNotice] = useState<string | null>(null);
  const [callHistory, setCallHistory] = useState<
    Array<{ id: string; peerName: string; mediaType: "audio" | "video"; time: string; label: string }>
  >([]);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const isApproved = accessProfile.authenticated && accessProfile.status === "approved";

  const authToken = useCallback(async (): Promise<string | null> => {
    if (accessProfile.authMethod === "google") {
      return await getCurrentIdToken();
    }
    return null; // apiFetch automatically uses in-memory access-code Bearer token
  }, [accessProfile.authMethod]);

  const activeRoomKey = activePeer
    ? makeDirectRoomKey(selfKey || accessProfile.contactKey || "me", activePeer.contactKey)
    : COMMUNITY_ROOM_KEY;

  const loadContacts = useCallback(async () => {
    if (!isApproved) return;
    try {
      const tok = await authToken();
      const res = await apiFetch("/api/messenger/contacts", {}, tok);
      if (!res.ok) return;
      const data = (await res.json()) as {
        selfContactKey?: string;
        contacts?: MessengerContact[];
      };
      if (data.selfContactKey) setSelfKey(data.selfContactKey);
      if (Array.isArray(data.contacts)) {
        setContacts(data.contacts.filter((c) => !c.isSelf));
      }
    } catch {
      // ignore transient network errors
    }
  }, [authToken, isApproved]);

  const loadMessages = useCallback(
    async (roomKey: string) => {
      if (!isApproved) return;
      try {
        const tok = await authToken();
        const res = await apiFetch(
          `/api/messenger/threads/${encodeURIComponent(roomKey)}/messages`,
          {},
          tok,
        );
        if (!res.ok) return;
        const data = (await res.json()) as { messages?: MessengerMessage[] };
        setMessages(Array.isArray(data.messages) ? data.messages : []);
      } catch {
        // ignore transient network errors
      }
    },
    [authToken, isApproved],
  );

  const loadStatuses = useCallback(async () => {
    if (!isApproved) return;
    try {
      const tok = await authToken();
      const res = await apiFetch("/api/messenger/statuses", {}, tok);
      if (!res.ok) return;
      const data = (await res.json()) as { statuses?: MessengerStatusItem[] };
      setStatuses(Array.isArray(data.statuses) ? data.statuses : []);
    } catch {
      // ignore
    }
  }, [authToken, isApproved]);

  const sendSignal = useCallback(
    async (
      toKey: string,
      callId: string,
      kind: CallSignalKind,
      mediaType: "audio" | "video",
      payload?: unknown,
    ) => {
      const tok = await authToken();
      await apiFetch(
        "/api/messenger/calls/signal",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ toKey, callId, kind, mediaType, payload }),
        },
        tok,
      );
    },
    [authToken],
  );

  const cleanupCallMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) track.stop();
      localStreamRef.current = null;
    }
    pendingOfferRef.current = null;
    setMicMuted(false);
    setCamOff(false);
    setActiveCall(null);
  }, []);

  const createPeerConnection = useCallback(
    async (peerKey: string, callId: string, mediaType: "audio" | "video") => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mediaType === "video",
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      pcRef.current = pc;

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerKey, callId, "ice", mediaType, event.candidate);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          cleanupCallMedia();
        }
      };

      return pc;
    },
    [cleanupCallMedia, sendSignal],
  );

  const handleIncomingSignal = useCallback(
    async (sig: CallSignalEvent) => {
      if (sig.kind === "ring") {
        if (activeCallRef.current) {
          void sendSignal(sig.fromKey, sig.callId, "decline", sig.mediaType);
          return;
        }
        setActiveCall({
          callId: sig.callId,
          peerKey: sig.fromKey,
          peerName: sig.fromName,
          mediaType: sig.mediaType,
          phase: "incoming",
        });
        setCallHistory((prev) => [
          {
            id: sig.callId,
            peerName: sig.fromName,
            mediaType: sig.mediaType,
            time: formatClock(Date.now()),
            label: "Incoming",
          },
          ...prev.slice(0, 19),
        ]);
      } else if (sig.kind === "offer") {
        pendingOfferRef.current = sig.payload as RTCSessionDescriptionInit;
      } else if (sig.kind === "answer") {
        if (pcRef.current && sig.payload) {
          try {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit),
            );
            setActiveCall((prev) => (prev ? { ...prev, phase: "connected" } : null));
          } catch {
            // ignore stale SDP
          }
        }
      } else if (sig.kind === "ice") {
        if (pcRef.current && sig.payload) {
          try {
            await pcRef.current.addIceCandidate(
              new RTCIceCandidate(sig.payload as RTCIceCandidateInit),
            );
          } catch {
            // ignore late ICE
          }
        }
      } else if (sig.kind === "decline" || sig.kind === "hangup") {
        if (activeCallRef.current?.callId === sig.callId) {
          setMessengerNotice(
            sig.kind === "decline"
              ? `${sig.fromName} declined the call.`
              : `Call with ${sig.fromName} ended.`,
          );
          cleanupCallMedia();
        }
      }
    },
    [cleanupCallMedia, sendSignal],
  );

  // Initial load & real-time SSE stream connection
  useEffect(() => {
    if (!isApproved) return;
    void loadContacts();
    void loadStatuses();
    void loadMessages(activeRoomKey);
  }, [activeRoomKey, isApproved, loadContacts, loadMessages, loadStatuses]);

  useEffect(() => {
    if (!isApproved) return;
    let es: EventSource | null = null;
    let cancelled = false;

    const connect = async () => {
      try {
        const tok = await authToken();
        const res = await apiFetch("/api/messenger/stream-ticket", { method: "POST" }, tok);
        if (!res.ok || cancelled) return;
        const { ticket } = (await res.json()) as { ticket?: string };
        if (!ticket || cancelled) return;

        es = new EventSource(apiUrl(`/api/messenger/stream?ticket=${encodeURIComponent(ticket)}`));
        es.addEventListener("contacts_updated", () => {
          void loadContacts();
        });
        es.addEventListener("status", () => {
          void loadStatuses();
        });
        es.addEventListener("message", (evt) => {
          try {
            const msg = JSON.parse((evt as MessageEvent).data) as MessengerMessage;
            const currentRoom = activePeer
              ? makeDirectRoomKey(selfKey || accessProfile.contactKey || "me", activePeer.contactKey)
              : COMMUNITY_ROOM_KEY;
            if (msg.roomKey === currentRoom) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                return [
                  ...prev,
                  { ...msg, isMine: msg.senderKey === (selfKey || accessProfile.contactKey) },
                ];
              });
            }
          } catch {
            // ignore malformed event
          }
        });
        es.addEventListener("call_signal", (evt) => {
          try {
            const sig = JSON.parse((evt as MessageEvent).data) as CallSignalEvent;
            void handleIncomingSignal(sig);
          } catch {
            // ignore
          }
        });
      } catch {
        // ignore reconnect errors
      }
    };

    void connect();
    return () => {
      cancelled = true;
      es?.close();
    };
  }, [
    accessProfile.contactKey,
    activePeer,
    authToken,
    handleIncomingSignal,
    isApproved,
    loadContacts,
    loadStatuses,
    selfKey,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text || !isApproved) return;
    setSending(true);
    setMessengerNotice(null);
    try {
      const tok = await authToken();
      const targetRoom = activePeer ? `peer:${activePeer.contactKey}` : COMMUNITY_ROOM_KEY;
      const res = await apiFetch(
        `/api/messenger/threads/${encodeURIComponent(targetRoom)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        },
        tok,
      );
      const data = (await res.json()) as { message?: MessengerMessage; error?: string };
      if (!res.ok || !data.message) {
        setMessengerNotice(data.error || "Could not send message.");
        return;
      }
      setDraftText("");
      setMessages((prev) =>
        prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!],
      );
    } catch {
      setMessengerNotice("Message failed to send. Check server connection.");
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 1_800_000) {
      setMessengerNotice("Please select a PNG, JPG, WebP, or GIF image under 1.8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setStatusImage(typeof reader.result === "string" ? reader.result : undefined);
    reader.readAsDataURL(file);
  };

  const handlePostStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!statusText.trim() && !statusImage) return;
    setPostingStatus(true);
    setMessengerNotice(null);
    try {
      const tok = await authToken();
      const res = await apiFetch(
        "/api/messenger/statuses",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: statusText.trim(),
            bgColor: statusBg,
            imageDataUrl: statusImage,
          }),
        },
        tok,
      );
      const data = (await res.json()) as { status?: MessengerStatusItem; error?: string };
      if (!res.ok) {
        setMessengerNotice(data.error || "Could not post status update.");
        return;
      }
      setStatusText("");
      setStatusImage(undefined);
      await loadStatuses();
    } catch {
      setMessengerNotice("Could not post status right now.");
    } finally {
      setPostingStatus(false);
    }
  };

  const handleDeleteStatus = async (id: string) => {
    try {
      const tok = await authToken();
      await apiFetch(`/api/messenger/statuses/${encodeURIComponent(id)}`, { method: "DELETE" }, tok);
      await loadStatuses();
    } catch {
      // ignore
    }
  };

  const startCall = async (peer: MessengerContact, mediaType: "audio" | "video") => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessengerNotice("Camera/microphone access is not available in this browser.");
      return;
    }
    const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setActiveCall({
      callId,
      peerKey: peer.contactKey,
      peerName: peer.displayName,
      mediaType,
      phase: "outgoing",
    });
    setCallHistory((prev) => [
      {
        id: callId,
        peerName: peer.displayName,
        mediaType,
        time: formatClock(Date.now()),
        label: "Outgoing",
      },
      ...prev.slice(0, 19),
    ]);
    try {
      const pc = await createPeerConnection(peer.contactKey, callId, mediaType);
      await sendSignal(peer.contactKey, callId, "ring", mediaType);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(peer.contactKey, callId, "offer", mediaType, offer);
    } catch {
      setMessengerNotice("Could not start call. Allow microphone/camera permission and try again.");
      cleanupCallMedia();
    }
  };

  const acceptIncomingCall = async () => {
    const call = activeCallRef.current;
    if (!call) return;
    try {
      const pc = await createPeerConnection(call.peerKey, call.callId, call.mediaType);
      if (pendingOfferRef.current) {
        await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(call.peerKey, call.callId, "answer", call.mediaType, answer);
      }
      setActiveCall((prev) => (prev ? { ...prev, phase: "connected" } : null));
    } catch {
      setMessengerNotice("Could not answer call. Please check microphone/camera permission.");
      void sendSignal(call.peerKey, call.callId, "decline", call.mediaType);
      cleanupCallMedia();
    }
  };

  const endOrDeclineCall = () => {
    const call = activeCallRef.current;
    if (call) {
      void sendSignal(
        call.peerKey,
        call.callId,
        call.phase === "incoming" ? "decline" : "hangup",
        call.mediaType,
      );
    }
    cleanupCallMedia();
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micMuted;
    for (const track of stream.getAudioTracks()) track.enabled = !next;
    setMicMuted(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camOff;
    for (const track of stream.getVideoTracks()) track.enabled = !next;
    setCamOff(next);
  };

  if (!isApproved) {
    return (
      <div className="max-w-xl mx-auto py-14">
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA] mx-auto flex items-center justify-center">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === "hi" ? "FRIEND मैसेंजर" : "FRIEND Messenger"}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {language === "hi"
                ? "बिना WhatsApp के सीधे मैसेज, ग्रुप चैट, 24 घंटे का स्टेटस और ऑडियो/वीडियो कॉल — केवल स्वीकृत FRIEND AI सदस्यों के लिए।"
                : "Private messages, group room, 24-hour status updates, and direct audio/video calls inside FRIEND AI — no WhatsApp required."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg"
            >
              <Lock className="w-4 h-4" />
              {language === "hi" ? "एक्सेस कोड से साइन इन करें" : "Sign in to Messenger"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("whatsapp")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] border border-[#E2E8F0] dark:border-[#334155] rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <ExternalLink className="w-4 h-4" />
              {language === "hi" ? "वैकल्पिक WhatsApp लिंक" : "WhatsApp Deep-Links"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === "hi" ? "FRIEND मैसेंजर" : "FRIEND Messenger"}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {language === "hi"
              ? "चैट, स्टेटस और ऑडियो/वीडियो कॉल — बिना WhatsApp के सीधे ऐप में।"
              : "Direct chat, 24h status updates, and audio/video calls without WhatsApp."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg text-xs font-medium">
            {(["chats", "status", "calls"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-md capitalize transition-colors ${
                  tab === t
                    ? "bg-white dark:bg-[#0F172A] text-[#1E40AF] dark:text-[#60A5FA] shadow-sm"
                    : "text-[#64748B] dark:text-[#94A3B8]"
                }`}
              >
                {t === "chats"
                  ? language === "hi"
                    ? "चैट"
                    : "Chats"
                  : t === "status"
                    ? language === "hi"
                      ? "स्टेटस"
                      : "Status"
                    : language === "hi"
                      ? "कॉल"
                      : "Calls"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate("whatsapp")}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            WhatsApp
          </button>
        </div>
      </div>

      {messengerNotice && (
        <div className="px-4 py-2.5 text-xs rounded-lg border border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/20 text-[#1E40AF] dark:text-[#93C5FD] flex items-center justify-between gap-2">
          <span>{messengerNotice}</span>
          <button
            type="button"
            onClick={() => setMessengerNotice(null)}
            className="underline font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------- CHATS TAB ---------------- */}
      {tab === "chats" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl overflow-hidden min-h-[540px]">
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] dark:border-[#1E293B] flex flex-col">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi"
                ? `स्वीकृत सदस्य (${contacts.length + 1})`
                : `Approved conversations (${contacts.length + 1})`}
            </div>
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] overflow-y-auto flex-1">
              <button
                type="button"
                onClick={() => setActivePeer(null)}
                className={`w-full px-4 py-3.5 text-left flex items-center gap-3 transition-colors ${
                  activePeer === null
                    ? "bg-[#EFF6FF] dark:bg-[#1E293B]"
                    : "hover:bg-[#F8FAFC] dark:hover:bg-[#0F172A]"
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-[#1E40AF] text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {language === "hi" ? "फ़्रेंड फैमिली / ग्रुप रूम" : "FRIEND Circle (Group)"}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    {language === "hi" ? "सभी स्वीकृत सदस्य" : "All approved members"}
                  </p>
                </div>
              </button>

              {contacts.map((c) => {
                const selected = activePeer?.contactKey === c.contactKey;
                return (
                  <button
                    key={c.contactKey}
                    type="button"
                    onClick={() => setActivePeer(c)}
                    className={`w-full px-4 py-3.5 text-left flex items-center gap-3 transition-colors ${
                      selected
                        ? "bg-[#EFF6FF] dark:bg-[#1E293B]"
                        : "hover:bg-[#F8FAFC] dark:hover:bg-[#0F172A]"
                    }`}
                  >
                    <div className="relative w-10 h-10 rounded-full bg-[#F1F5F9] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F8FAFC] font-semibold flex items-center justify-center shrink-0">
                      {c.displayName.charAt(0).toUpperCase()}
                      <span
                        className={`w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#111827] absolute bottom-0 right-0 ${
                          c.online ? "bg-[#16A34A]" : "bg-[#94A3B8]"
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {c.displayName}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {c.online
                          ? language === "hi"
                            ? "ऑनलाइन"
                            : "Online"
                          : language === "hi"
                            ? "ऑफ़लाइन"
                            : "Offline"}
                      </p>
                    </div>
                  </button>
                );
              })}

              {contacts.length === 0 && (
                <div className="px-4 py-6 text-xs text-[#64748B] dark:text-[#94A3B8] text-center">
                  {language === "hi"
                    ? "अन्य सदस्यों के स्वीकृत होते ही वे यहाँ दिखाई देंगे।"
                    : "Other approved members will appear here automatically."}
                </div>
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activePeer
                    ? activePeer.displayName
                    : language === "hi"
                      ? "फ़्रेंड फैमिली / ग्रुप रूम"
                      : "FRIEND Circle (Group)"}
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {activePeer
                    ? activePeer.online
                      ? "Online now"
                      : "Direct private chat"
                    : "Real-time server-backed group chat"}
                </p>
              </div>
              {activePeer && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startCall(activePeer, "audio")}
                    className="p-2 rounded-lg text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E293B]"
                    title="Voice call"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void startCall(activePeer, "video")}
                    className="p-2 rounded-lg text-[#1E40AF] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E293B]"
                    title="Video call"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F8F9FB] dark:bg-[#0B0F17]">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 text-sm text-[#64748B] dark:text-[#94A3B8]">
                  <MessageCircle className="w-8 h-8 mb-2 opacity-50" />
                  {language === "hi"
                    ? "अभी कोई संदेश नहीं है। नीचे से पहली बातचीत शुरू करें!"
                    : "No messages yet. Say hello below!"}
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                        m.isMine
                          ? "bg-[#1E40AF] text-white rounded-br-md"
                          : "bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] rounded-bl-md"
                      }`}
                    >
                      {!m.isMine && activePeer === null && (
                        <p className="text-[11px] font-semibold text-[#1E40AF] dark:text-[#60A5FA] mb-0.5">
                          {m.senderName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                      <p
                        className={`text-[10px] mt-1 text-right ${
                          m.isMine ? "text-blue-200" : "text-[#94A3B8]"
                        }`}
                      >
                        {formatClock(m.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={(e) => void handleSendMessage(e)}
              className="p-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={
                  language === "hi" ? "मैसेज लिखें..." : "Type a message..."
                }
                className="flex-1 px-4 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
              <button
                type="submit"
                disabled={sending || !draftText.trim()}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 text-white shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      )}

      {/* ---------------- STATUS TAB ---------------- */}
      {tab === "status" && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handlePostStatus(e)}
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
                <CircleDot className="w-4 h-4 text-[#1E40AF] dark:text-[#60A5FA]" />
                {language === "hi" ? "24 घंटे का नया स्टेटस लगाएँ" : "Post a 24-hour status"}
              </h2>
              <div className="flex items-center gap-1.5">
                {STATUS_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setStatusBg(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-5 h-5 rounded-full border-2 ${
                      statusBg === hex
                        ? "border-[#0F172A] dark:border-white scale-110"
                        : "border-transparent"
                    }`}
                    aria-label="Select status color"
                  />
                ))}
              </div>
            </div>
            <textarea
              rows={2}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder={
                language === "hi"
                  ? "आज क्या शेयर करना चाहते हैं?"
                  : "Share an update with approved FRIEND AI members..."
              }
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#334155] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
            />
            {statusImage && (
              <div className="relative inline-block">
                <img
                  src={statusImage}
                  alt="Status preview"
                  className="h-28 rounded-xl object-cover border border-[#E2E8F0] dark:border-[#334155]"
                />
                <button
                  type="button"
                  onClick={() => setStatusImage(undefined)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5" />
                {language === "hi" ? "फ़ोटो जोड़ें" : "Add photo"}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleImagePick} className="hidden" />
              </label>
              <button
                type="submit"
                disabled={postingStatus || (!statusText.trim() && !statusImage)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
              >
                {language === "hi" ? "स्टेटस पोस्ट करें" : "Share Status"}
              </button>
            </div>
          </form>

          {statuses.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-dashed border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              {language === "hi" ? "अभी कोई सक्रिय स्टेटस नहीं है।" : "No active status updates right now."}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {statuses.map((st) => (
                <article
                  key={st.id}
                  className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl overflow-hidden flex flex-col"
                >
                  {st.imageDataUrl ? (
                    <img
                      src={st.imageDataUrl}
                      alt={st.authorName}
                      className="w-full h-44 object-cover"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: st.bgColor }}
                      className="w-full h-36 px-5 flex items-center justify-center text-center text-white text-sm font-medium leading-relaxed"
                    >
                      {st.text}
                    </div>
                  )}
                  <div className="p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {st.authorName}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {formatClock(st.createdAt)} · expires in 24h
                      </p>
                      {st.imageDataUrl && st.text && (
                        <p className="text-xs text-[#475569] dark:text-[#CBD5E1] mt-1">{st.text}</p>
                      )}
                    </div>
                    {(st.isMine || accessProfile.isOwner) && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteStatus(st.id)}
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40"
                        aria-label="Delete status"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- CALLS TAB ---------------- */}
      {tab === "calls" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "सीधी ऑडियो / वीडियो कॉल करें" : "Start a direct voice or video call"}
              </h2>
            </div>
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {contacts.map((c) => (
                <div key={c.contactKey} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#F1F5F9] dark:bg-[#0B0F17] flex items-center justify-center font-semibold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                      {c.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {c.displayName}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {c.online ? "Online" : "Offline"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void startCall(c, "audio")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => void startCall(c, "video")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1E40AF] text-white hover:bg-[#1D4ED8]"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Video
                    </button>
                  </div>
                </div>
              ))}
              {contacts.length === 0 && (
                <p className="px-5 py-8 text-xs text-center text-[#64748B] dark:text-[#94A3B8]">
                  {language === "hi"
                    ? "कॉल करने के लिए कम से कम एक और स्वीकृत सदस्य ऑनलाइन होना चाहिए।"
                    : "At least one other approved member is required to place a call."}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === "hi" ? "हालिया कॉल" : "Recent calls"}
              </h3>
              {callHistory.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No calls in this session yet.
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-xs">
                  {callHistory.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.peerName} · {item.mediaType}
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {item.label} · {item.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed px-1">
              {language === "hi"
                ? "कॉल सीधे WebRTC से दोनों ब्राउज़र के बीच जुड़ती हैं। सख्त मोबाइल/ऑफ़िस नेटवर्क के लिए प्रोडक्शन में TURN सर्वर जोड़ना आवश्यक होता है।"
                : "Calls connect peer-to-peer via WebRTC with server-relayed signaling. Restrictive corporate or mobile NAT networks may require a TURN server in production."}
            </p>
          </div>
        </div>
      )}

      {/* ---------------- ACTIVE CALL OVERLAY ---------------- */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-[#0B0F17]/90 backdrop-blur flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#111827] border border-[#1E293B] rounded-2xl overflow-hidden text-white shadow-2xl">
            <div className="px-6 py-4 border-b border-[#1E293B] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <PhoneIncoming className="w-5 h-5 text-[#60A5FA]" />
                <div>
                  <p className="font-semibold text-base">{activeCall.peerName}</p>
                  <p className="text-xs text-[#94A3B8] capitalize">
                    {activeCall.mediaType} call · {activeCall.phase}
                  </p>
                </div>
              </div>
            </div>

            <div className="relative bg-[#0B0F17] h-[340px] flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover ${activeCall.mediaType === "video" ? "block" : "hidden"}`}
              />
              {activeCall.mediaType === "audio" && (
                <div className="text-center space-y-3">
                  <div className="w-20 h-20 rounded-full bg-[#1E40AF]/40 border border-[#3B82F6] mx-auto flex items-center justify-center text-2xl font-bold">
                    {activeCall.peerName.charAt(0).toUpperCase()}
                  </div>
                  <p className="text-sm text-[#CBD5E1] capitalize">{activeCall.phase}…</p>
                </div>
              )}
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`absolute bottom-4 right-4 w-32 h-24 object-cover rounded-xl border border-white/20 bg-black ${
                  activeCall.mediaType === "video" ? "block" : "hidden"
                }`}
              />
            </div>

            <div className="px-6 py-5 flex items-center justify-center gap-4 bg-[#0F172A]">
              {activeCall.phase === "incoming" ? (
                <>
                  <button
                    type="button"
                    onClick={() => void acceptIncomingCall()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-sm font-medium"
                  >
                    <Phone className="w-4 h-4" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={endOrDeclineCall}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-sm font-medium"
                  >
                    <PhoneOff className="w-4 h-4" />
                    Decline
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`p-3 rounded-full ${micMuted ? "bg-[#DC2626]" : "bg-[#1E293B] hover:bg-[#334155]"}`}
                    aria-label="Toggle microphone"
                  >
                    {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                  {activeCall.mediaType === "video" && (
                    <button
                      type="button"
                      onClick={toggleCam}
                      className={`p-3 rounded-full ${camOff ? "bg-[#DC2626]" : "bg-[#1E293B] hover:bg-[#334155]"}`}
                      aria-label="Toggle camera"
                    >
                      {camOff ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={endOrDeclineCall}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-sm font-medium"
                  >
                    <PhoneOff className="w-4 h-4" />
                    End Call
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
