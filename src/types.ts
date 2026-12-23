export type Language = "en" | "hi";

export type NavSection =
  | "overview"
  | "assistant"
  | "features"
  | "platforms"
  | "memory"
  | "security";

export type ReadinessStatus =
  | "recorded_pass"
  | "in_progress"
  | "pending_verification"
  | "planned"
  | "not_configured";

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
  assistantMode: "general" | "translate" | "draft" | "planner" | "technical";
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
  error?: boolean;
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
  decision: "Approved" | "Denied" | "Policy Updated" | "Note Saved" | "Task Added" | "Status Updated";
  detail: string;
}
