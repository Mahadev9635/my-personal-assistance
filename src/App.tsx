import {
  Activity,
  BookOpen,
  Camera,
  Cloud,
  Cpu,
  Database,
  FileText,
  Info,
  Layers,
  LayoutDashboard,
  Mail,
  Menu,
  MessageCircle,
  MessageSquare,
  Moon,
  PlusSquare,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sun,
  Wallet,
  Workflow,
  X,
} from "lucide-react";
import { User } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_APPROVAL_POLICIES,
  DEFAULT_MEMORIES,
  DEFAULT_TASKS,
  FRIEND_FEATURES,
} from "./data/friendAiData";
import { DEFAULT_TRAINING_DATASET } from "./data/trainingDataset";
import { NAV_LABELS, UI_TEXT } from "./data/translations";
import { ALL_NAV_SECTIONS, OPERATION_BY_NAME } from "./lib/appOperations";
import {
  clearCachedAccessToken,
  getCurrentIdToken,
  initGoogleAuth,
  onAuthIdentityChange,
  signInDeveloperIdentity,
  signInWithGoogleGmail,
  signOutGoogleGmail,
} from "./lib/firebaseAuth";
import { apiFetch, setMemorySessionToken } from "./lib/apiClient";
import {
  AccessProfile,
  ApprovalPolicy,
  AuditLogEntry,
  BackupSnapshot,
  CctvAlertLog,
  CctvCameraSource,
  ChatMessage,
  CrmProject,
  CustomSkill,
  FinanceEntry,
  FriendActionInstance,
  FriendFeature,
  Language,
  MemoryItem,
  ModelProviderConfig,
  NavSection,
  ReadinessStatus,
  SocialDraft,
  TaskReminder,
  TrainingExample,
  WhatsAppContact,
} from "./types";
import { AboutView } from "./components/AboutView";
import { AssistantView } from "./components/AssistantView";
import { BusinessFinanceView } from "./components/BusinessFinanceView";
import { CctvGuardianView } from "./components/CctvGuardianView";
import { DevicesPairingView } from "./components/DevicesPairingView";
import { DiagnosticsBackupView } from "./components/DiagnosticsBackupView";
import { DocumentIntelView } from "./components/DocumentIntelView";
import { FeaturesRegistryView } from "./components/FeaturesRegistryView";
import { GmailView } from "./components/GmailView";
import { MemoryTasksView } from "./components/MemoryTasksView";
import { MessengerView } from "./components/MessengerView";
import { ModelTrainingView } from "./components/ModelTrainingView";
import { MultiAgentView } from "./components/MultiAgentView";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { OverviewView } from "./components/OverviewView";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { PersonalCloudView } from "./components/PersonalCloudView";
import { PersonalSearchView } from "./components/PersonalSearchView";
import { PlatformsView } from "./components/PlatformsView";
import { SecurityTrustView } from "./components/SecurityTrustView";
import { SelfUpdateSkillsView } from "./components/SelfUpdateSkillsView";
import { SocialStudioView } from "./components/SocialStudioView";
import { UserAccessModal } from "./components/UserAccessModal";
import { V3ArchitectureView } from "./components/V3ArchitectureView";
import { WhatsAppView } from "./components/WhatsAppView";

const STORAGE_KEY = "friend_ai_workspace_v3";

interface PersistedState {
  language: Language;
  darkMode: boolean;
  memories: MemoryItem[];
  tasks: TaskReminder[];
  policies: ApprovalPolicy[];
  auditLogs: AuditLogEntry[];
  statusOverrides: Record<string, ReadinessStatus>;
  auditNotes: Record<string, string>;
  checklistState: Record<string, boolean>;
  customSkills: CustomSkill[];
  whatsAppContacts: WhatsAppContact[];
  socialDrafts: SocialDraft[];
  cctvAlerts: CctvAlertLog[];
  cctvCameras?: CctvCameraSource[];
  activeRoomCode: string | null;
  financeEntries: FinanceEntry[];
  crmProjects: CrmProject[];
  backups: BackupSnapshot[];
  modelConfig?: ModelProviderConfig;
  trainingExamples?: TrainingExample[];
}

const DEFAULT_MODEL_CONFIG: ModelProviderConfig = {
  provider: "builtin",
  customModelName: "",
  customEndpointUrl: "",
};

function loadState(): Partial<PersistedState> {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem("friend_ai_workspace_v2") ||
      localStorage.getItem("friend_ai_workspace_v1");
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function makeTimestamp(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const DEVELOPER_ONLY_SECTIONS = new Set<NavSection>([
  "v3hub",
  "diagnostics",
  "updates",
  "features",
  "platforms",
  "training",
]);

const NAV_GROUPS: Array<{
  titleEn: string;
  titleHi: string;
  developerOnly?: boolean;
  items: Array<{ id: NavSection; icon: typeof LayoutDashboard }>;
}> = [
  {
    titleEn: "Personal AI",
    titleHi: "पर्सनल AI",
    items: [
      { id: "overview", icon: LayoutDashboard },
      { id: "assistant", icon: MessageSquare },
      { id: "orchestrator", icon: Workflow },
      { id: "documents", icon: FileText },
      { id: "search", icon: Search },
    ],
  },
  {
    titleEn: "Communication",
    titleHi: "संचार",
    items: [
      { id: "messenger", icon: MessageCircle },
      { id: "gmail", icon: Mail },
      { id: "whatsapp", icon: Smartphone },
      { id: "social", icon: Share2 },
    ],
  },
  {
    titleEn: "Devices & Life",
    titleHi: "डिवाइस और जीवन",
    items: [
      { id: "devices", icon: Smartphone },
      { id: "cloud", icon: Cloud },
      { id: "cctv", icon: Camera },
      { id: "business", icon: Wallet },
      { id: "memory", icon: Database },
      { id: "security", icon: ShieldCheck },
      { id: "about", icon: Info },
    ],
  },
  {
    titleEn: "Admin Console",
    titleHi: "ओनर कंट्रोल",
    developerOnly: true,
    items: [
      { id: "training", icon: Cpu },
      { id: "v3hub", icon: Layers },
      { id: "diagnostics", icon: Activity },
      { id: "updates", icon: PlusSquare },
      { id: "features", icon: BookOpen },
      { id: "platforms", icon: Smartphone },
    ],
  },
];

export default function App() {
  const initial = useMemo(() => loadState(), []);

  const [section, setSection] = useState<NavSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [language, setLanguage] = useState<Language>(initial.language ?? "en");
  const [darkMode, setDarkMode] = useState<boolean>(initial.darkMode ?? false);

  // Firebase Auth + in-memory session state + silent server-verified owner role
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [identityUser, setIdentityUser] = useState<User | null>(null);
  const [accessProfile, setAccessProfile] = useState<AccessProfile>({
    authenticated: false,
    displayName: "",
    isOwner: false,
    status: "anonymous",
  });
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [serverRole, setServerRole] = useState<"developer" | "user">("user");
  const [previewAsUser, setPreviewAsUser] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const isVerifiedDeveloper = serverRole === "developer";
  const isDeveloperView = isVerifiedDeveloper && !previewAsUser;

  const [memories, setMemories] = useState<MemoryItem[]>(initial.memories ?? DEFAULT_MEMORIES);
  const [tasks, setTasks] = useState<TaskReminder[]>(initial.tasks ?? DEFAULT_TASKS);
  const [policies, setPolicies] = useState<ApprovalPolicy[]>(
    initial.policies ?? DEFAULT_APPROVAL_POLICIES,
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initial.auditLogs ?? []);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, ReadinessStatus>>(
    initial.statusOverrides ?? {},
  );
  const [auditNotes, setAuditNotes] = useState<Record<string, string>>(initial.auditNotes ?? {});
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>(
    initial.checklistState ?? {},
  );
  const [customSkills, setCustomSkills] = useState<CustomSkill[]>(initial.customSkills ?? []);
  const [whatsAppContacts, setWhatsAppContacts] = useState<WhatsAppContact[]>(
    initial.whatsAppContacts ?? [],
  );
  const [socialDrafts, setSocialDrafts] = useState<SocialDraft[]>(initial.socialDrafts ?? []);
  const [cctvAlerts, setCctvAlerts] = useState<CctvAlertLog[]>(initial.cctvAlerts ?? []);
  const [cctvCameras, setCctvCameras] = useState<CctvCameraSource[]>(initial.cctvCameras ?? []);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(
    initial.activeRoomCode ?? null,
  );
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>(
    initial.financeEntries ?? [],
  );
  const [crmProjects, setCrmProjects] = useState<CrmProject[]>(initial.crmProjects ?? []);
  const [backups, setBackups] = useState<BackupSnapshot[]>(initial.backups ?? []);
  const [modelConfig, setModelConfig] = useState<ModelProviderConfig>(
    initial.modelConfig ?? DEFAULT_MODEL_CONFIG,
  );
  const [trainingExamples, setTrainingExamples] = useState<TrainingExample[]>(
    initial.trainingExamples && initial.trainingExamples.length > 0
      ? initial.trainingExamples
      : DEFAULT_TRAINING_DATASET,
  );

  const [selectedFeature, setSelectedFeature] = useState<FriendFeature | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingPrompt, setPendingPrompt] = useState<{
    text: string;
    mode: FriendFeature["assistantMode"];
    skillId?: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const unsubscribeGmail = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setIsCheckingAuth(false);
      },
    );

    const unsubscribeIdentity = onAuthIdentityChange((user) => {
      setIdentityUser(user);
      if (!user) {
        setServerRole("user");
        setPreviewAsUser(false);
        setAccessProfile((prev) =>
          prev.authMethod === "access_code"
            ? prev
            : { authenticated: false, displayName: "", isOwner: false, status: "anonymous" },
        );
        return;
      }
      void (async () => {
        try {
          const token = await getCurrentIdToken();
          if (!token) {
            setServerRole("user");
            return;
          }
          const res = await apiFetch("/api/auth/role", { method: "POST" }, token);
          const data = (await res.json()) as {
            role?: "developer" | "user";
            isOwner?: boolean;
            displayName?: string;
            status?: "approved" | "pending";
            contactKey?: string;
          };
          const owner = data.role === "developer" || Boolean(data.isOwner);
          setServerRole(owner ? "developer" : "user");
          setAccessProfile({
            authenticated: true,
            displayName: data.displayName || user.displayName || "Member",
            isOwner: owner,
            status: data.status === "approved" || owner ? "approved" : "pending",
            authMethod: "google",
            contactKey: data.contactKey,
          });
        } catch {
          setServerRole("user");
        }
      })();
    });

    return () => {
      unsubscribeGmail();
      unsubscribeIdentity();
    };
  }, []);

  useEffect(() => {
    if (!isDeveloperView && DEVELOPER_ONLY_SECTIONS.has(section)) {
      setSection("overview");
    }
  }, [isDeveloperView, section]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    try {
      const state: PersistedState = {
        language,
        darkMode,
        memories,
        tasks,
        policies,
        auditLogs,
        statusOverrides,
        auditNotes,
        checklistState,
        customSkills,
        whatsAppContacts,
        socialDrafts,
        cctvAlerts,
        cctvCameras,
        activeRoomCode,
        financeEntries,
        crmProjects,
        backups,
        modelConfig,
        trainingExamples,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    language,
    darkMode,
    memories,
    tasks,
    policies,
    auditLogs,
    statusOverrides,
    auditNotes,
    checklistState,
    customSkills,
    whatsAppContacts,
    socialDrafts,
    cctvAlerts,
    cctvCameras,
    activeRoomCode,
    financeEntries,
    crmProjects,
    backups,
    modelConfig,
    trainingExamples,
  ]);

  const effectiveStatuses = useMemo(() => {
    const map: Record<string, ReadinessStatus> = {};
    for (const f of FRIEND_FEATURES) {
      map[f.id] = statusOverrides[f.id] ?? f.status;
    }
    return map;
  }, [statusOverrides]);

  const appendLog = (decision: AuditLogEntry["decision"], detail: string) => {
    setAuditLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: makeTimestamp(),
        action: decision,
        decision,
        detail,
      },
      ...prev.slice(0, 79),
    ]);
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogleGmail();
      setGoogleUser(result.user);
      setAccessToken(result.accessToken);
      appendLog("Approved", `Connected Gmail: ${result.user.email || "Google account"}`);
    } catch (err) {
      setAuthNotice(
        err instanceof Error
          ? err.message
          : "Sign-in was cancelled or blocked. Please allow pop-ups and try again.",
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleIdentitySignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const user = await signInDeveloperIdentity();
      const token = await user.getIdToken();
      const res = await apiFetch("/api/auth/role", { method: "POST" }, token);
      const data = (await res.json()) as {
        role?: "developer" | "user";
        isOwner?: boolean;
        displayName?: string;
        status?: "approved" | "pending";
        contactKey?: string;
      };
      const owner = data.role === "developer" || Boolean(data.isOwner);
      setMemorySessionToken(null);
      setServerRole(owner ? "developer" : "user");
      setPreviewAsUser(false);
      setAccessProfile({
        authenticated: true,
        displayName: data.displayName || user.displayName || "Member",
        isOwner: owner,
        status: data.status === "approved" || owner ? "approved" : "pending",
        authMethod: "google",
        contactKey: data.contactKey,
      });
      if (owner) {
        appendLog("Approved", "Owner session verified");
      } else {
        setAuthNotice(
          language === "hi"
            ? "साइन इन सफल। FRIEND Messenger के लिए एडमिन द्वारा दिया गया एक्सेस कोड उपयोग करें।"
            : "Signed in. Enter your owner-issued access code to unlock FRIEND Messenger.",
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await apiFetch("/api/access/signout", { method: "POST" });
    } catch {
      // ignore network error during logout
    }
    setMemorySessionToken(null);
    await signOutGoogleGmail();
    setGoogleUser(null);
    setIdentityUser(null);
    setServerRole("user");
    setPreviewAsUser(false);
    setAccessToken(null);
    setAccessProfile({
      authenticated: false,
      displayName: "",
      isOwner: false,
      status: "anonymous",
    });
    appendLog("Status Updated", "Signed out of active account session");
  };

  const handleTokenExpired = () => {
    clearCachedAccessToken();
    setAccessToken(null);
    setAuthNotice(
      language === "hi"
        ? "Gmail सेशन समाप्त हो गया है। कृपया पुनः Sign in with Google करें।"
        : "Your Gmail session expired. Please sign in with Google again.",
    );
  };

  const handleCreateBackup = (label: string): BackupSnapshot => {
    const exportData = {
      schemaVersion: "friend-ai-v3",
      createdAt: new Date().toISOString(),
      memories,
      tasks,
      policies,
      statusOverrides,
      auditNotes,
      checklistState,
      customSkills,
      whatsAppContacts,
      socialDrafts,
      financeEntries,
      crmProjects,
    };
    const payload = JSON.stringify(exportData, null, 2);
    const snap: BackupSnapshot = {
      id: `bkp-${Date.now()}`,
      createdAt: new Date().toISOString(),
      label,
      sizeBytes: new Blob([payload]).size,
      payload,
    };
    setBackups((prev) => [snap, ...prev.slice(0, 9)]);
    appendLog("Backup Created", `Created snapshot: ${label}`);
    return snap;
  };

  const handleRestoreBackup = (payloadJson: string, label: string): boolean => {
    try {
      const parsed = JSON.parse(payloadJson) as Partial<PersistedState>;
      if (!parsed || typeof parsed !== "object") return false;
      if (Array.isArray(parsed.memories)) setMemories(parsed.memories);
      if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
      if (Array.isArray(parsed.policies)) setPolicies(parsed.policies);
      if (parsed.statusOverrides && typeof parsed.statusOverrides === "object") {
        setStatusOverrides(parsed.statusOverrides);
      }
      if (parsed.auditNotes && typeof parsed.auditNotes === "object") {
        setAuditNotes(parsed.auditNotes);
      }
      if (parsed.checklistState && typeof parsed.checklistState === "object") {
        setChecklistState(parsed.checklistState);
      }
      if (Array.isArray(parsed.customSkills)) setCustomSkills(parsed.customSkills);
      if (Array.isArray(parsed.whatsAppContacts)) setWhatsAppContacts(parsed.whatsAppContacts);
      if (Array.isArray(parsed.socialDrafts)) setSocialDrafts(parsed.socialDrafts);
      if (Array.isArray(parsed.financeEntries)) setFinanceEntries(parsed.financeEntries);
      if (Array.isArray(parsed.crmProjects)) setCrmProjects(parsed.crmProjects);
      appendLog("Rollback Executed", `Restored backup: ${label}`);
      return true;
    } catch {
      return false;
    }
  };

  const navigate = (next: NavSection) => {
    if (!isDeveloperView && DEVELOPER_ONLY_SECTIONS.has(next)) {
      setSection("overview");
      setMobileMenuOpen(false);
      return;
    }
    setSection(next);
    setMobileMenuOpen(false);
  };

  const handleLaunchPrompt = (
    text: string,
    mode: FriendFeature["assistantMode"],
    skillId?: string,
  ) => {
    setPendingPrompt({ text, mode, skillId, nonce: Date.now() });
    setSection("assistant");
    setMobileMenuOpen(false);
  };

  const handleExecuteAction = (
    actionReq: FriendActionInstance,
  ): { ok: boolean; message: string } => {
    const spec = OPERATION_BY_NAME.get(actionReq.action);
    if (!spec) {
      return { ok: false, message: "Unsupported action." };
    }
    if (spec.developerOnly && !isDeveloperView) {
      return {
        ok: false,
        message:
          language === "hi"
            ? "यह कार्य केवल सत्यापित डेवलपर मोड में अनुमत है।"
            : "This action is restricted to verified Developer Mode.",
      };
    }

    const p = actionReq.params || {};
    const str = (key: string, max = 300) =>
      typeof p[key] === "string" ? (p[key] as string).trim().slice(0, max) : "";

    switch (actionReq.action) {
      case "navigate_section": {
        const target = str("section", 40) as NavSection;
        if (!ALL_NAV_SECTIONS.has(target)) {
          return { ok: false, message: "Unknown screen name." };
        }
        if (DEVELOPER_ONLY_SECTIONS.has(target) && !isDeveloperView) {
          return {
            ok: false,
            message:
              language === "hi"
                ? "यह मॉड्यूल केवल डेवलपर मोड में उपलब्ध है।"
                : "This module is restricted to Developer Mode.",
          };
        }
        navigate(target);
        appendLog("Action Executed", `Opened module: ${target}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `${NAV_LABELS[target][language]} खोला गया।`
              : `Opened ${NAV_LABELS[target][language]}.`,
        };
      }

      case "get_workspace_summary": {
        const activeMem = memories.filter((m) => m.includeInAssistant).length;
        const openTasks = tasks.filter((t) => !t.completed).length;
        const msg =
          language === "hi"
            ? `मेमोरी: ${activeMem} सक्रिय | खुले कार्य: ${openTasks} | वित्त रिकॉर्ड: ${financeEntries.length} | CRM प्रोजेक्ट: ${crmProjects.length} | CCTV कैमरे: ${cctvCameras.length} | कस्टम स्किल्स: ${customSkills.length}`
            : `Memories: ${activeMem} active | Open tasks: ${openTasks} | Finance entries: ${financeEntries.length} | CRM projects: ${crmProjects.length} | CCTV cameras: ${cctvCameras.length} | Custom skills: ${customSkills.length}`;
        appendLog("Action Executed", "Fetched workspace summary");
        return { ok: true, message: msg };
      }

      case "add_memory": {
        const title = str("title", 120);
        const content = str("content", 1000);
        if (!title || !content) {
          return { ok: false, message: "Memory title and content are required." };
        }
        const allowedCats = new Set(["Preference", "Project", "Contact", "Health Note", "Knowledge"]);
        const rawCat = str("category", 40);
        const category = (allowedCats.has(rawCat) ? rawCat : "Knowledge") as MemoryItem["category"];
        setMemories((prev) => [
          {
            id: `mem-${Date.now()}`,
            title,
            content,
            category,
            includeInAssistant: true,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
        appendLog("Note Saved", `Assistant saved memory: ${title}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `मेमोरी सेव हुई: "${title}"`
              : `Saved memory: "${title}".`,
        };
      }

      case "add_task": {
        const title = str("title", 180);
        if (!title) {
          return { ok: false, message: "Task title is required." };
        }
        const dueLabel = str("dueLabel", 80) || (language === "hi" ? "आज" : "Upcoming");
        const priority: TaskReminder["priority"] =
          str("priority", 20) === "Important" ? "Important" : "Normal";
        setTasks((prev) => [
          {
            id: `task-${Date.now()}`,
            title,
            dueLabel,
            priority,
            completed: false,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
        appendLog("Task Added", `Assistant added task: ${title}`);
        return {
          ok: true,
          message:
            language === "hi" ? `कार्य जोड़ा गया: "${title}"` : `Added task: "${title}".`,
        };
      }

      case "complete_task": {
        const match = str("titleMatch", 120).toLowerCase();
        if (!match) return { ok: false, message: "Task title match is required." };
        const found = tasks.find((t) => !t.completed && t.title.toLowerCase().includes(match));
        if (!found) {
          return {
            ok: false,
            message:
              language === "hi"
                ? `"${match}" से मिलता कोई खुला कार्य नहीं मिला।`
                : `No open task matching "${match}" was found.`,
          };
        }
        setTasks((prev) => prev.map((t) => (t.id === found.id ? { ...t, completed: true } : t)));
        appendLog("Action Executed", `Completed task: ${found.title}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `पूर्ण चिह्नित: "${found.title}"`
              : `Marked completed: "${found.title}".`,
        };
      }

      case "add_finance_entry": {
        const amount = Number(p.amount);
        const note = str("note", 180);
        if (!Number.isFinite(amount) || amount <= 0 || !note) {
          return { ok: false, message: "Valid positive amount and note are required." };
        }
        const type: FinanceEntry["type"] = str("type", 20) === "income" ? "income" : "expense";
        const category = str("category", 60) || "General";
        setFinanceEntries((prev) => [
          {
            id: `fin-${Date.now()}`,
            type,
            amount,
            category,
            note,
            date: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
        appendLog("Finance Logged", `Assistant logged ${type}: ${amount} — ${note}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `${type === "income" ? "आय" : "खर्च"} दर्ज किया गया: ${amount} (${note})`
              : `Logged ${type}: ${amount} (${note}).`,
        };
      }

      case "add_crm_project": {
        const name = str("name", 120);
        const client = str("client", 120);
        if (!name || !client) {
          return { ok: false, message: "Project name and client are required." };
        }
        const allowedStages = new Set(["Lead", "Active", "Review", "Done"]);
        const rawStage = str("stage", 20);
        const stage = (allowedStages.has(rawStage) ? rawStage : "Lead") as CrmProject["stage"];
        setCrmProjects((prev) => [
          {
            id: `crm-${Date.now()}`,
            name,
            client,
            stage,
            valueLabel: str("valueLabel", 60) || "TBD",
            nextStep: str("nextStep", 180) || "Follow up",
          },
          ...prev,
        ]);
        appendLog("CRM Updated", `Assistant added project: ${name}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `CRM प्रोजेक्ट जोड़ा गया: "${name}" (${client})`
              : `Added CRM project: "${name}" (${client}).`,
        };
      }

      case "save_social_draft": {
        const allowedPlatforms = new Set([
          "Instagram",
          "YouTube",
          "WhatsApp Status",
          "X / Twitter",
          "LinkedIn",
        ]);
        const rawPlatform = str("platform", 40);
        const platform = (
          allowedPlatforms.has(rawPlatform) ? rawPlatform : "Instagram"
        ) as SocialDraft["platform"];
        const topic = str("topic", 120) || "Draft";
        const content = str("content", 2000);
        if (!content) return { ok: false, message: "Draft content is required." };
        setSocialDrafts((prev) => [
          {
            id: `soc-${Date.now()}`,
            platform,
            topic,
            content,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
        appendLog("Note Saved", `Assistant saved ${platform} draft: ${topic}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `${platform} ड्राफ्ट सेव हुआ: "${topic}"`
              : `Saved ${platform} draft: "${topic}".`,
        };
      }

      case "add_whatsapp_contact": {
        const name = str("name", 100);
        const phone = str("phone", 30).replace(/[^\d+\-\s()]/g, "");
        if (!name || !phone) {
          return { ok: false, message: "Contact name and phone are required." };
        }
        setWhatsAppContacts((prev) => [
          { id: `wa-${Date.now()}`, name, phone, note: str("note", 140) },
          ...prev,
        ]);
        appendLog("Note Saved", `Assistant saved WhatsApp contact: ${name}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `WhatsApp संपर्क सेव हुआ: ${name}`
              : `Saved WhatsApp contact: ${name}.`,
        };
      }

      case "add_cctv_camera": {
        const name = str("name", 100);
        if (!name) return { ok: false, message: "Camera name is required." };
        const rawKind = str("kind", 30);
        const kind: CctvCameraSource["kind"] =
          rawKind === "http_mjpeg" || rawKind === "rtsp_bridge" ? rawKind : "device";
        const streamUrl = str("streamUrl", 300);
        if (streamUrl) {
          if (/^[^/]+:\/\/[^/]*@/.test(streamUrl)) {
            return {
              ok: false,
              message:
                language === "hi"
                  ? "सुरक्षा के लिए CCTV URL में पासवर्ड/क्रेडेंशियल वर्जित हैं।"
                  : "Blocked: embedded credentials in CCTV URLs are not allowed.",
            };
          }
          if (/^(javascript|data):/i.test(streamUrl)) {
            return { ok: false, message: "Blocked unsafe URL scheme." };
          }
        }
        setCctvCameras((prev) => [
          {
            id: `cam-${Date.now()}`,
            name,
            location: str("location", 80) || "Local",
            kind,
            streamUrl: streamUrl || undefined,
            addedAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
        appendLog("Action Executed", `Attached CCTV camera: ${name} (${kind})`);
        return {
          ok: true,
          message:
            language === "hi"
              ? `CCTV कैमरा प्रोफ़ाइल जोड़ी गई: ${name}`
              : `Attached CCTV camera profile: ${name}.`,
        };
      }

      case "toggle_language": {
        const nextLang: Language = str("language", 10) === "hi" ? "hi" : "en";
        setLanguage(nextLang);
        appendLog("Action Executed", `Switched language to ${nextLang}`);
        return {
          ok: true,
          message: nextLang === "hi" ? "भाषा हिंदी पर सेट की गई।" : "Language switched to English.",
        };
      }

      case "toggle_theme": {
        const nextDark = str("theme", 10) === "dark";
        setDarkMode(nextDark);
        appendLog("Action Executed", `Switched theme to ${nextDark ? "dark" : "light"}`);
        return {
          ok: true,
          message: nextDark
            ? language === "hi"
              ? "डार्क मोड चालू हुआ।"
              : "Switched to Dark Mode."
            : language === "hi"
              ? "लाइट मोड चालू हुआ।"
              : "Switched to Light Mode.",
        };
      }

      case "open_gmail_draft": {
        navigate("gmail");
        appendLog("Action Executed", `Opened Gmail for draft review: ${str("subject", 80) || "Draft"}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? "समीक्षा के लिए Gmail खोला गया — भेजने से पहले स्वयं पुष्टि करें।"
              : "Opened Gmail so you can review and approve sending yourself.",
        };
      }

      case "queue_pc_command": {
        navigate("devices");
        appendLog("Action Executed", `Opened Phone & Laptop hub for PC request: ${str("summary", 120)}`);
        return {
          ok: true,
          message:
            language === "hi"
              ? "मैनुअल अनुमति के लिए Phone & Laptop हब खोला गया (ब्राउज़र में कमांड ऑटो-रन नहीं होते)।"
              : "Opened Phone & Laptop hub for manual approval (commands never auto-run in browser).",
        };
      }

      case "create_backup": {
        const label = str("label", 100) || `Assistant backup ${new Date().toLocaleDateString()}`;
        handleCreateBackup(label);
        return {
          ok: true,
          message:
            language === "hi"
              ? `बैकअप स्नैपशॉट बनाया गया: "${label}"`
              : `Created backup snapshot: "${label}".`,
        };
      }

      default:
        return { ok: false, message: "Unhandled action." };
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="overflow-y-auto flex-1">
        <div className="h-[60px] px-5 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1E293B] sticky top-0 bg-white dark:bg-[#0F172A] z-10">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            FRIEND AI
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#64748B]"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-4">
          {NAV_GROUPS.filter((g) => !g.developerOnly || isDeveloperView).map((group) => (
            <div key={group.titleEn} className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-medium text-[#94A3B8] dark:text-[#64748B]">
                {language === "hi" ? group.titleHi : group.titleEn}
              </p>
              {group.items.map(({ id, icon: Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? "bg-[#EFF6FF] dark:bg-[#1E293B] text-[#1E40AF] dark:text-[#60A5FA]"
                        : "text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#111827] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{NAV_LABELS[id][language]}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="p-3 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2 shrink-0">
        <div className="flex items-center p-1 bg-[#F1F5F9] dark:bg-[#0B0F17] rounded-lg">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === "en"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B] dark:text-[#94A3B8]"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("hi")}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === "hi"
                ? "bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                : "text-[#64748B] dark:text-[#94A3B8]"
            }`}
          >
            हिंदी
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {darkMode ? UI_TEXT.lightMode[language] : UI_TEXT.darkMode[language]}
        </button>

        <div className="pt-1 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5">
          {identityUser || accessProfile.authenticated ? (
            <div className="space-y-1">
              <p className="text-[11px] text-center text-[#475569] dark:text-[#CBD5E1] truncate font-medium">
                {accessProfile.displayName || (language === "hi" ? "सक्रिय सदस्य" : "Signed in")}
              </p>
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                className="w-full py-1.5 text-[11px] font-medium rounded-md border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
              >
                {language === "hi" ? "साइन आउट" : "Sign out"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => setSignInModalOpen(true)}
              className="w-full py-2 text-xs font-medium rounded-lg bg-[#1E40AF] text-white hover:bg-[#1D4ED8] transition-colors"
            >
              {language === "hi" ? "साइन इन" : "User Sign-In"}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate("about")}
          className="w-full pt-0.5 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E40AF] dark:hover:text-[#60A5FA] truncate"
        >
          Creator & Developer:{" "}
          <span className="font-medium text-[#0F172A] dark:text-[#E2E8F0]">
            Nishant Agnihotri
          </span>
        </button>
      </div>
    </div>
  );

  const mobileQuickNav: Array<{ id: NavSection; icon: typeof LayoutDashboard }> = isDeveloperView
    ? [
        { id: "overview", icon: LayoutDashboard },
        { id: "assistant", icon: MessageSquare },
        { id: "messenger", icon: MessageCircle },
        { id: "gmail", icon: Mail },
        { id: "v3hub", icon: Layers },
      ]
    : [
        { id: "overview", icon: LayoutDashboard },
        { id: "assistant", icon: MessageSquare },
        { id: "messenger", icon: MessageCircle },
        { id: "gmail", icon: Mail },
        { id: "memory", icon: Database },
      ];

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-[#1E293B] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/40">
          <aside className="w-[268px] bg-white dark:bg-[#0F172A] h-full border-r border-[#E2E8F0] dark:border-[#1E293B]">
            {sidebarContent}
          </aside>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-[60px] sticky top-0 z-30 bg-[#F8F9FB]/95 dark:bg-[#0B0F17]/95 backdrop-blur border-b border-[#E2E8F0] dark:border-[#1E293B] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/50 dark:hover:bg-[#1E293B]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap hidden sm:inline">
                FRIEND AI
              </span>
              <span className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">/</span>
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {NAV_LABELS[section][language]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton language={language} />
            {isVerifiedDeveloper ? (
              <div className="flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewAsUser(false)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    !previewAsUser
                      ? "bg-[#1E40AF] text-white"
                      : "text-[#64748B] dark:text-[#CBD5E1]"
                  }`}
                >
                  {language === "hi" ? "एडमिन" : "Admin"}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAsUser(true)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    previewAsUser
                      ? "bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-sm"
                      : "text-[#64748B] dark:text-[#CBD5E1]"
                  }`}
                >
                  {language === "hi" ? "यूज़र व्यू" : "User View"}
                </button>
              </div>
            ) : !accessProfile.authenticated ? (
              <button
                type="button"
                onClick={() => setSignInModalOpen(true)}
                className="px-3 py-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E293B] hover:bg-[#DBEAFE] dark:hover:bg-[#334155] rounded-lg whitespace-nowrap"
              >
                {language === "hi" ? "साइन इन" : "Sign in"}
              </button>
            ) : (
              <span className="px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg whitespace-nowrap truncate max-w-[140px]">
                {accessProfile.displayName}
              </span>
            )}
          </div>
        </header>

        {authNotice && !isVerifiedDeveloper && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div className="max-w-[1280px] mx-auto px-4 py-2.5 text-xs rounded-lg border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#451A03]/40 text-[#92400E] dark:text-[#FCD34D] flex items-center justify-between gap-3">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="font-medium underline shrink-0"
              >
                {language === "hi" ? "बंद करें" : "Dismiss"}
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 lg:pb-8">
          {section === "overview" && (
            <OverviewView
              language={language}
              isDeveloper={isDeveloperView}
              effectiveStatuses={effectiveStatuses}
              activeMemoryCount={memories.filter((m) => m.includeInAssistant).length}
              pendingTaskCount={tasks.filter((t) => !t.completed).length}
              onNavigate={navigate}
              onOpenFeature={(feat) => {
                if (!isDeveloperView) return;
                setSelectedFeature(feat);
                setSection("features");
              }}
              onLaunchPrompt={(prompt, mode) => handleLaunchPrompt(prompt, mode)}
            />
          )}

          {section === "assistant" && (
            <AssistantView
              language={language}
              messages={messages}
              setMessages={setMessages}
              memories={memories}
              customSkills={customSkills}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              onNavigate={navigate}
              modelConfig={modelConfig}
              onChangeModelConfig={(next) => {
                if (isDeveloperView) setModelConfig(next);
              }}
              isDeveloper={isDeveloperView}
              trainingExamples={trainingExamples}
              onExecuteAction={handleExecuteAction}
            />
          )}

          {section === "messenger" && (
            <MessengerView
              language={language}
              accessProfile={accessProfile}
              onOpenSignIn={() => setSignInModalOpen(true)}
              onNavigate={navigate}
            />
          )}

          {section === "orchestrator" && (
            <MultiAgentView
              language={language}
              isDeveloper={isDeveloperView}
              modelConfig={modelConfig}
              onChangeModelConfig={(next) => {
                if (isDeveloperView) setModelConfig(next);
              }}
              onAddTaskFromStep={(title, priority) => {
                setTasks((prev) => [
                  {
                    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    title,
                    dueLabel: "Multi-agent step",
                    priority,
                    completed: false,
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ]);
                appendLog("Task Added", title);
              }}
            />
          )}

          {section === "documents" && (
            <DocumentIntelView
              language={language}
              modelConfig={modelConfig}
              onSaveMemory={(title, content) => {
                setMemories((prev) => [
                  {
                    id: `mem-${Date.now()}`,
                    title,
                    content,
                    category: "Knowledge",
                    includeInAssistant: true,
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ]);
                appendLog("Note Saved", `OCR summary saved: ${title}`);
              }}
              onAddExpense={(amount, note) => {
                setFinanceEntries((prev) => [
                  {
                    id: `fin-${Date.now()}`,
                    type: "expense",
                    amount,
                    category: "General",
                    note,
                    date: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ]);
                appendLog("Finance Logged", `OCR expense: ${amount} — ${note}`);
              }}
            />
          )}

          {section === "gmail" && (
            <GmailView
              language={language}
              googleUser={googleUser}
              accessToken={accessToken}
              isCheckingAuth={isCheckingAuth}
              isSigningIn={isSigningIn}
              authNotice={authNotice}
              onSignIn={handleGoogleSignIn}
              onSignOut={handleGoogleSignOut}
              onTokenExpired={handleTokenExpired}
              onLaunchAssistant={(prompt, mode) => handleLaunchPrompt(prompt, mode)}
              onAudit={(decision, detail) => appendLog(decision, detail)}
            />
          )}

          {section === "whatsapp" && (
            <WhatsAppView
              language={language}
              contacts={whatsAppContacts}
              onAddContact={(c) => {
                setWhatsAppContacts((prev) => [{ ...c, id: `wa-${Date.now()}` }, ...prev]);
                appendLog("Note Saved", `Saved WhatsApp contact: ${c.name}`);
              }}
              onDeleteContact={(id) =>
                setWhatsAppContacts((prev) => prev.filter((c) => c.id !== id))
              }
              onLaunchAssistant={(prompt, mode) => handleLaunchPrompt(prompt, mode)}
            />
          )}

          {section === "devices" && (
            <DevicesPairingView
              language={language}
              activeRoomCode={activeRoomCode}
              onSetRoomCode={setActiveRoomCode}
            />
          )}

          {section === "cloud" && (
            <PersonalCloudView
              language={language}
              onFileAudit={(detail) => appendLog("File Saved", detail)}
            />
          )}

          {section === "cctv" && (
            <CctvGuardianView
              language={language}
              cameras={cctvCameras}
              alerts={cctvAlerts}
              onAddCamera={(cam) => {
                setCctvCameras((prev) => [
                  {
                    ...cam,
                    id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    addedAt: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ]);
                appendLog("Status Updated", `Attached CCTV camera: ${cam.name} (${cam.kind})`);
              }}
              onDeleteCamera={(id) => {
                setCctvCameras((prev) => prev.filter((c) => c.id !== id));
              }}
              onAddAlert={(a) => setCctvAlerts((prev) => [a, ...prev.slice(0, 49)])}
              onSnapshotSaved={(name) => appendLog("CCTV Snapshot", `Saved ${name}`)}
            />
          )}

          {section === "social" && (
            <SocialStudioView
              language={language}
              drafts={socialDrafts}
              onSaveDraft={(d) => {
                setSocialDrafts((prev) => [
                  { ...d, id: `soc-${Date.now()}`, createdAt: new Date().toISOString().slice(0, 10) },
                  ...prev,
                ]);
                appendLog("Note Saved", `Saved ${d.platform} draft: ${d.topic}`);
              }}
              onDeleteDraft={(id) => setSocialDrafts((prev) => prev.filter((d) => d.id !== id))}
            />
          )}

          {section === "business" && (
            <BusinessFinanceView
              language={language}
              entries={financeEntries}
              projects={crmProjects}
              onAddFinance={(e) => {
                setFinanceEntries((prev) => [{ ...e, id: `fin-${Date.now()}` }, ...prev]);
                appendLog("Finance Logged", `${e.type}: ${e.amount} (${e.note})`);
              }}
              onDeleteFinance={(id) => setFinanceEntries((prev) => prev.filter((x) => x.id !== id))}
              onAddProject={(p) => {
                setCrmProjects((prev) => [{ ...p, id: `crm-${Date.now()}` }, ...prev]);
                appendLog("CRM Updated", `Added project: ${p.name}`);
              }}
              onUpdateProjectStage={(id, stage) => {
                setCrmProjects((prev) => prev.map((p) => (p.id === id ? { ...p, stage } : p)));
                appendLog("CRM Updated", `Updated project stage → ${stage}`);
              }}
              onDeleteProject={(id) => setCrmProjects((prev) => prev.filter((x) => x.id !== id))}
            />
          )}

          {section === "search" && (
            <PersonalSearchView
              language={language}
              isDeveloper={isDeveloperView}
              memories={memories}
              tasks={tasks}
              contacts={whatsAppContacts}
              drafts={socialDrafts}
              skills={customSkills}
              financeEntries={financeEntries}
              crmProjects={crmProjects}
              onNavigate={navigate}
            />
          )}

          {section === "updates" && isDeveloperView && (
            <SelfUpdateSkillsView
              language={language}
              modelConfig={modelConfig}
              skills={customSkills}
              onInstallSkill={(skill) => {
                if (!isDeveloperView) return;
                setCustomSkills((prev) => [
                  {
                    ...skill,
                    id: `skill-${Date.now()}`,
                    installedAt: new Date().toISOString().slice(0, 10),
                    enabled: true,
                  },
                  ...prev,
                ]);
                appendLog("Skill Installed", `Installed custom skill: ${skill.name}`);
              }}
              onToggleSkill={(id) => {
                if (!isDeveloperView) return;
                setCustomSkills((prev) =>
                  prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
                );
              }}
              onDeleteSkill={(id) => {
                if (!isDeveloperView) return;
                setCustomSkills((prev) => prev.filter((s) => s.id !== id));
              }}
              onRunSkill={(skill) =>
                handleLaunchPrompt(skill.starterPrompt, "general", skill.id)
              }
            />
          )}

          {section === "training" && isDeveloperView && (
            <ModelTrainingView
              language={language}
              modelConfig={modelConfig}
              examples={trainingExamples}
              onAddExample={(ex) => {
                if (!isDeveloperView) return;
                setTrainingExamples((prev) => [
                  { ...ex, id: `tr-custom-${Date.now()}`, isCustom: true },
                  ...prev,
                ]);
                appendLog("Action Executed", `Added training example: ${ex.userPrompt.slice(0, 60)}`);
              }}
              onToggleExample={(id) => {
                if (!isDeveloperView) return;
                setTrainingExamples((prev) =>
                  prev.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e)),
                );
              }}
              onDeleteExample={(id) => {
                if (!isDeveloperView) return;
                setTrainingExamples((prev) => prev.filter((e) => e.id !== id));
              }}
              onResetDefaults={() => {
                if (!isDeveloperView) return;
                setTrainingExamples(DEFAULT_TRAINING_DATASET);
                appendLog("Status Updated", "Reset training dataset to defaults");
              }}
            />
          )}

          {section === "v3hub" && isDeveloperView && (
            <V3ArchitectureView language={language} onNavigate={navigate} />
          )}

          {section === "diagnostics" && isDeveloperView && (
            <DiagnosticsBackupView
              language={language}
              backups={backups}
              onCreateBackup={handleCreateBackup}
              onRestoreBackup={handleRestoreBackup}
            />
          )}

          {section === "features" && isDeveloperView && (
            <FeaturesRegistryView
              language={language}
              selectedFeature={selectedFeature}
              onSelectFeature={setSelectedFeature}
              effectiveStatuses={effectiveStatuses}
              auditNotes={auditNotes}
              onUpdateFeatureAudit={(featureId, status, note) => {
                if (!isDeveloperView) return;
                setStatusOverrides((prev) => ({ ...prev, [featureId]: status }));
                setAuditNotes((prev) => ({ ...prev, [featureId]: note }));
                const feat = FRIEND_FEATURES.find((f) => f.id === featureId);
                appendLog(
                  "Status Updated",
                  `${feat?.letter ?? featureId}: ${status}${note ? ` — ${note}` : ""}`,
                );
              }}
              onLaunchPrompt={(prompt, mode) => handleLaunchPrompt(prompt, mode)}
            />
          )}

          {section === "platforms" && isDeveloperView && (
            <PlatformsView
              language={language}
              checklistState={checklistState}
              onToggleChecklist={(itemId, label) => {
                if (!isDeveloperView) return;
                setChecklistState((prev) => {
                  const nextVal = !prev[itemId];
                  appendLog("Status Updated", `${nextVal ? "Checked" : "Unchecked"}: ${label}`);
                  return { ...prev, [itemId]: nextVal };
                });
              }}
            />
          )}

          {section === "memory" && (
            <MemoryTasksView
              language={language}
              memories={memories}
              tasks={tasks}
              onAddMemory={(item) => {
                setMemories((prev) => [
                  { ...item, id: `mem-${Date.now()}`, createdAt: new Date().toISOString().slice(0, 10) },
                  ...prev,
                ]);
                appendLog("Note Saved", `Saved memory: ${item.title}`);
              }}
              onToggleMemoryContext={(id) =>
                setMemories((prev) =>
                  prev.map((m) =>
                    m.id === id ? { ...m, includeInAssistant: !m.includeInAssistant } : m,
                  ),
                )
              }
              onDeleteMemory={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
              onAddTask={(item) => {
                setTasks((prev) => [
                  {
                    ...item,
                    id: `task-${Date.now()}`,
                    completed: false,
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ]);
                appendLog("Task Added", `Added task: ${item.title}`);
              }}
              onToggleTask={(id) =>
                setTasks((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
                )
              }
              onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
            />
          )}

          {section === "security" && (
            <SecurityTrustView
              language={language}
              isDeveloper={isDeveloperView}
              policies={policies}
              auditLogs={auditLogs}
              onChangePolicy={(id, policy) => {
                if (!isDeveloperView) return;
                setPolicies((prev) => prev.map((p) => (p.id === id ? { ...p, policy } : p)));
                const target = policies.find((p) => p.id === id);
                appendLog("Policy Updated", `${target?.actionNameEn ?? id} → ${policy}`);
              }}
            />
          )}

          {section === "about" && <AboutView language={language} />}
        </main>

        {/* Compact Mobile Bottom Nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur border-t border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-5">
          {mobileQuickNav.map(({ id, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  active ? "text-[#1E40AF] dark:text-[#60A5FA]" : "text-[#64748B]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full px-1">
                  {id === "v3hub"
                    ? "V3"
                    : id === "search"
                      ? language === "hi"
                        ? "खोज"
                        : "Search"
                      : NAV_LABELS[id][language]}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
      <UserAccessModal
        language={language}
        isOpen={signInModalOpen}
        onClose={() => setSignInModalOpen(false)}
        onGoogleSignIn={handleIdentitySignIn}
        onCodeSignedIn={(profile) => {
          setAccessProfile(profile);
          setServerRole("user");
          setPreviewAsUser(false);
          appendLog("Approved", `Member signed in: ${profile.displayName}`);
        }}
      />
      <OfflineIndicator language={language} />
    </div>
  );
}
