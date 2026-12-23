export type Language = "en" | "hi";

export type NavSection =
  | "overview"
  | "assistant"
  | "messenger"
  | "gmail"
  | "whatsapp"
  | "devices"
  | "cloud"
  | "cctv"
  | "social"
  | "updates"
  | "orchestrator"
  | "documents"
  | "business"
  | "search"
  | "v3hub"
  | "diagnostics"
  | "features"
  | "platforms"
  | "memory"
  | "security"
  | "training"
  | "about";

export type ReadinessStatus =
  | "recorded_pass"
  | "in_progress"
  | "pending_verification"
  | "planned"
  | "not_configured";

export type V3LifecycleStage =
  | "PLANNED"
  | "IMPLEMENTED"
  | "CONFIGURED"
  | "UNIT_TESTED"
  | "INTEGRATION_TESTED"
  | "VERIFIED"
  | "PRODUCTION_READY";

export type InferenceMode = "cloud" | "local" | "hybrid";

export interface V3DomainSpec {
  id: string;
  order: number;
  titleEn: string;
  titleHi: string;
  stage: V3LifecycleStage;
  inference: InferenceMode;
  dependencies: string[];
  apiContract: string;
  dataModel: string;
  ownerMaintenanceEn: string;
  ownerMaintenanceHi: string;
  evidenceEn: string;
  evidenceHi: string;
  linkedSection?: NavSection;
}

export type FeatureCategory =
  | "Intelligence"
  | "Communication"
  | "Devices & PC"
  | "Productivity"
  | "Trust & Security"
  | "Personal & Home";

export interface FriendFeature {
  letter: string;
  id: string;
  titleEn: string;
  titleHi: string;
  category: FeatureCategory;
  status: ReadinessStatus;
  bulletsHi: string[];
  bulletsEn: string[];
  noteHi?: string;
  noteEn?: string;
  guardrailHi?: string;
  guardrailEn?: string;
  assistantPromptEn: string;
  assistantPromptHi: string;
  assistantMode: "general" | "translate" | "draft" | "planner" | "technical" | "social" | "whatsapp";
  webDemoAvailable: boolean;
}

export interface PlatformItem {
  id: string;
  order: number;
  name: string;
  nameHi: string;
  statusLabelEn: string;
  statusLabelHi: string;
  status: ReadinessStatus;
  summaryHi: string;
  summaryEn: string;
  scope: string;
  checklist: { id: string; textEn: string; textHi: string; defaultDone: boolean }[];
}

export interface MemoryItem {
  id: string;
  title: string;
  content: string;
  category: "Preference" | "Project" | "Contact" | "Health Note" | "Knowledge";
  includeInAssistant: boolean;
  createdAt: string;
}

export interface TaskReminder {
  id: string;
  title: string;
  dueLabel: string;
  priority: "Normal" | "Important";
  completed: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imagePreview?: string;
  timestamp: string;
  tier?: "standard" | "premium";
  error?: boolean;
  actions?: FriendActionInstance[];
}

export interface ApprovalPolicy {
  id: string;
  featureLetter: string;
  actionNameEn: string;
  actionNameHi: string;
  descriptionEn: string;
  descriptionHi: string;
  policy: "always_ask" | "read_only" | "blocked";
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  decision:
    | "Approved"
    | "Denied"
    | "Policy Updated"
    | "Note Saved"
    | "Task Added"
    | "Status Updated"
    | "Skill Installed"
    | "Email Sent"
    | "Email Trashed"
    | "File Saved"
    | "CCTV Snapshot"
    | "Backup Created"
    | "Rollback Executed"
    | "Finance Logged"
    | "CRM Updated"
    | "Action Executed";
  detail: string;
}

export interface CustomSkill {
  id: string;
  name: string;
  category: "Assistant" | "Productivity" | "Communication" | "Security" | "Social" | "Devices";
  description: string;
  starterPrompt: string;
  systemInstruction: string;
  safetyNote: string;
  version: string;
  installedAt: string;
  enabled: boolean;
}

export interface WhatsAppContact {
  id: string;
  name: string;
  phone: string;
  note: string;
}

export interface SocialDraft {
  id: string;
  platform: "Instagram" | "YouTube" | "WhatsApp Status" | "X / Twitter" | "LinkedIn";
  topic: string;
  content: string;
  createdAt: string;
}

export interface CctvAlertLog {
  id: string;
  timestamp: string;
  motionScore: number;
  note: string;
  cameraName?: string;
}

export type CctvCameraKind = "device" | "http_mjpeg" | "rtsp_bridge";

export interface CctvCameraSource {
  id: string;
  name: string;
  location: string;
  kind: CctvCameraKind;
  streamUrl?: string;
  deviceId?: string;
  refreshSeconds?: number;
  addedAt: string;
}

export interface FinanceEntry {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  note: string;
  date: string;
}

export interface CrmProject {
  id: string;
  name: string;
  client: string;
  stage: "Lead" | "Active" | "Review" | "Done";
  valueLabel: string;
  nextStep: string;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  label: string;
  sizeBytes: number;
  payload: string;
}

export type ModelProviderKind = "builtin" | "custom";

export interface ModelProviderConfig {
  provider: ModelProviderKind;
  customModelName: string;
  customEndpointUrl: string;
}

export type FriendActionName =
  | "navigate_section"
  | "get_workspace_summary"
  | "add_memory"
  | "add_task"
  | "complete_task"
  | "add_finance_entry"
  | "add_crm_project"
  | "save_social_draft"
  | "add_whatsapp_contact"
  | "add_cctv_camera"
  | "toggle_language"
  | "toggle_theme"
  | "open_gmail_draft"
  | "queue_pc_command"
  | "create_backup";

export interface FriendActionInstance {
  id: string;
  action: FriendActionName;
  params: Record<string, unknown>;
  reason: string;
  status: "pending" | "executed" | "cancelled" | "blocked";
  resultMessage?: string;
}

export type TrainingCategory =
  | "identity"
  | "navigation"
  | "memory_tasks"
  | "communication"
  | "finance_crm"
  | "devices_cctv"
  | "safety"
  | "developer";

export interface TrainingExample {
  id: string;
  category: TrainingCategory;
  language: "en" | "hi" | "hinglish";
  userPrompt: string;
  assistantReply: string;
  expectedAction?: {
    action: FriendActionName;
    params: Record<string, unknown>;
  };
  enabled: boolean;
  isCustom?: boolean;
}

export interface AccessProfile {
  authenticated: boolean;
  displayName: string;
  isOwner: boolean;
  status: "anonymous" | "pending" | "approved" | "revoked";
  authMethod?: "google" | "access_code";
  contactKey?: string;
}

export interface AdminManagedUser {
  ref: string;
  displayName: string;
  status: "pending" | "approved" | "revoked";
  note: string;
  createdAt: string;
  approvedAt?: string;
  hasCode: boolean;
  online: boolean;
}

export interface MessengerContact {
  contactKey: string;
  displayName: string;
  online: boolean;
  lastSeen: number;
  isSelf?: boolean;
}

export interface MessengerMessage {
  id: string;
  roomKey: string;
  senderKey: string;
  senderName: string;
  text: string;
  createdAt: number;
  isMine?: boolean;
}

export interface MessengerStatusItem {
  id: string;
  authorKey: string;
  authorName: string;
  text: string;
  bgColor: string;
  imageDataUrl?: string;
  createdAt: number;
  expiresAt: number;
  isMine?: boolean;
}

export type CallSignalKind =
  | "ring"
  | "accept"
  | "decline"
  | "offer"
  | "answer"
  | "ice"
  | "hangup";

export interface CallSignalEvent {
  id: string;
  callId: string;
  fromKey: string;
  fromName: string;
  toKey: string;
  kind: CallSignalKind;
  mediaType: "audio" | "video";
  payload?: unknown;
  createdAt: number;
}


