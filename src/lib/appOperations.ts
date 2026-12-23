import { FriendActionInstance, FriendActionName, NavSection, TrainingExample } from "../types";

export const OFFICIAL_CREATOR_NAME = "Nishant Agnihotri";
export const OFFICIAL_CREATOR_ANSWER =
  "FRIEND AI was created and developed by Nishant Agnihotri.";

export interface AppOperationSpec {
  action: FriendActionName;
  labelEn: string;
  labelHi: string;
  category: string;
  descriptionEn: string;
  descriptionHi: string;
  parameters: string;
  requiresApproval: boolean;
  developerOnly: boolean;
}

export const APP_OPERATIONS: AppOperationSpec[] = [
  {
    action: "navigate_section",
    labelEn: "Open App Module",
    labelHi: "ऐप मॉड्यूल खोलें",
    category: "Navigation",
    descriptionEn: "Switch to any permitted FRIEND AI screen (overview, assistant, gmail, whatsapp, devices, cloud, cctv, social, business, search, documents, orchestrator, memory, security, about, or developer-only screens).",
    descriptionHi: "किसी भी अनुमत FRIEND AI स्क्रीन पर जाएँ।",
    parameters: '{ "section": NavSection }',
    requiresApproval: false,
    developerOnly: false,
  },
  {
    action: "get_workspace_summary",
    labelEn: "Workspace Status Summary",
    labelHi: "वर्कस्पेस सारांश",
    category: "Workspace",
    descriptionEn: "Return real counts of active memories, open tasks, finance entries, CRM projects, attached CCTV cameras, and installed skills.",
    descriptionHi: "मेमोरी, कार्य, वित्त, CRM, CCTV और स्किल्स की वास्तविक संख्या दिखाएँ।",
    parameters: "{}",
    requiresApproval: false,
    developerOnly: false,
  },
  {
    action: "add_memory",
    labelEn: "Save Memory Note",
    labelHi: "मेमोरी नोट सेव करें",
    category: "Memory & Tasks",
    descriptionEn: "Add a new personal knowledge or preference note into Memory & Tasks.",
    descriptionHi: "मेमोरी और कार्य में नया नोट जोड़ें।",
    parameters: '{ "title": string, "content": string, "category"?: "Preference"|"Project"|"Contact"|"Health Note"|"Knowledge" }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "add_task",
    labelEn: "Add Task / Reminder",
    labelHi: "कार्य / रिमाइंडर जोड़ें",
    category: "Memory & Tasks",
    descriptionEn: "Create a new task or reminder with due label and priority.",
    descriptionHi: "नया कार्य या रिमाइंडर बनाएँ।",
    parameters: '{ "title": string, "dueLabel"?: string, "priority"?: "Normal"|"Important" }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "complete_task",
    labelEn: "Complete Task",
    labelHi: "कार्य पूर्ण करें",
    category: "Memory & Tasks",
    descriptionEn: "Mark an existing open task matching the given title text as completed.",
    descriptionHi: "मिलते-जुलते खुले कार्य को पूर्ण चिह्नित करें।",
    parameters: '{ "titleMatch": string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "add_finance_entry",
    labelEn: "Log Income / Expense",
    labelHi: "आय / खर्च दर्ज करें",
    category: "Finance & CRM",
    descriptionEn: "Record an income or expense entry inside Finance & CRM.",
    descriptionHi: "वित्त और CRM में आय या खर्च जोड़ें।",
    parameters: '{ "type": "income"|"expense", "amount": number, "category"?: string, "note": string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "add_crm_project",
    labelEn: "Add CRM Project / Lead",
    labelHi: "CRM प्रोजेक्ट जोड़ें",
    category: "Finance & CRM",
    descriptionEn: "Add a client project or lead card in Finance & CRM.",
    descriptionHi: "वित्त और CRM में नया प्रोजेक्ट या लीड जोड़ें।",
    parameters: '{ "name": string, "client": string, "stage"?: "Lead"|"Active"|"Review"|"Done", "valueLabel"?: string, "nextStep"?: string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "save_social_draft",
    labelEn: "Save Social Media Draft",
    labelHi: "सोशल मीडिया ड्राफ्ट सेव करें",
    category: "Social",
    descriptionEn: "Save a ready caption or post draft into Social Studio.",
    descriptionHi: "सोशल स्टूडियो में पोस्ट या कैप्शन ड्राफ्ट सेव करें।",
    parameters: '{ "platform": "Instagram"|"YouTube"|"WhatsApp Status"|"X / Twitter"|"LinkedIn", "topic": string, "content": string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "add_whatsapp_contact",
    labelEn: "Save WhatsApp Contact",
    labelHi: "WhatsApp संपर्क सेव करें",
    category: "Communication",
    descriptionEn: "Save a contact inside the WhatsApp Hub for quick deep-link messaging (never auto-sends).",
    descriptionHi: "त्वरित WhatsApp संदेश के लिए संपर्क सेव करें (स्वयं कभी नहीं भेजता)।",
    parameters: '{ "name": string, "phone": string, "note"?: string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "add_cctv_camera",
    labelEn: "Attach CCTV Camera Profile",
    labelHi: "CCTV कैमरा जोड़ें",
    category: "Devices & CCTV",
    descriptionEn: "Register a webcam/device, HTTP MJPEG snapshot URL, or RTSP bridge profile (passwords in URLs are blocked).",
    descriptionHi: "वेबकैम, HTTP MJPEG URL या RTSP ब्रिज कैमरा जोड़ें (URL में पासवर्ड वर्जित)।",
    parameters: '{ "name": string, "location"?: string, "kind": "device"|"http_mjpeg"|"rtsp_bridge", "streamUrl"?: string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "toggle_language",
    labelEn: "Switch Language",
    labelHi: "भाषा बदलें",
    category: "Preferences",
    descriptionEn: "Switch the app interface language between English ('en') and Hindi ('hi').",
    descriptionHi: "ऐप की भाषा English और हिंदी के बीच बदलें।",
    parameters: '{ "language": "en"|"hi" }',
    requiresApproval: false,
    developerOnly: false,
  },
  {
    action: "toggle_theme",
    labelEn: "Switch Light / Dark Mode",
    labelHi: "लाइट / डार्क मोड बदलें",
    category: "Preferences",
    descriptionEn: "Switch the interface theme between light and dark mode.",
    descriptionHi: "इंटरफ़ेस थीम को लाइट या डार्क मोड में बदलें।",
    parameters: '{ "theme": "light"|"dark" }',
    requiresApproval: false,
    developerOnly: false,
  },
  {
    action: "open_gmail_draft",
    labelEn: "Open Gmail to Review Draft",
    labelHi: "ड्राफ्ट देखने के लिए Gmail खोलें",
    category: "Communication",
    descriptionEn: "Navigate to Gmail so the user can review and approve sending a drafted email (never auto-sends).",
    descriptionHi: "ईमेल समीक्षा और अनुमति के लिए Gmail खोलें (स्वयं कभी नहीं भेजता)।",
    parameters: '{ "subject"?: string, "note"?: string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "queue_pc_command",
    labelEn: "Queue PC Action Request",
    labelHi: "PC कार्य अनुरोध कतार में रखें",
    category: "Devices & CCTV",
    descriptionEn: "Open Phone & Laptop hub to queue a command request for manual owner approval (never executes PowerShell in browser).",
    descriptionHi: "मैनुअल अनुमति के लिए Phone & Laptop हब खोलें (ब्राउज़र में PowerShell कभी नहीं चलाता)।",
    parameters: '{ "command"?: string, "summary": string }',
    requiresApproval: true,
    developerOnly: false,
  },
  {
    action: "create_backup",
    labelEn: "Create Local Backup Snapshot",
    labelHi: "लोकल बैकअप स्नैपशॉट बनाएँ",
    category: "Developer Console",
    descriptionEn: "Developer-only: create a timestamped local JSON backup snapshot of the workspace.",
    descriptionHi: "केवल डेवलपर: वर्कस्पेस का टाइमस्टैम्प बैकअप बनाएँ।",
    parameters: '{ "label"?: string }',
    requiresApproval: true,
    developerOnly: true,
  },
];

export const ALLOWED_ACTION_NAMES = new Set<FriendActionName>(APP_OPERATIONS.map((op) => op.action));
export const OPERATION_BY_NAME = new Map<FriendActionName, AppOperationSpec>(
  APP_OPERATIONS.map((op) => [op.action, op]),
);

export const ALL_NAV_SECTIONS = new Set<NavSection>([
  "overview",
  "assistant",
  "messenger",
  "gmail",
  "whatsapp",
  "devices",
  "cloud",
  "cctv",
  "social",
  "updates",
  "orchestrator",
  "documents",
  "business",
  "search",
  "v3hub",
  "diagnostics",
  "features",
  "platforms",
  "memory",
  "security",
  "training",
  "about",
]);

export const DEVELOPER_ONLY_SECTIONS_SET = new Set<NavSection>([
  "v3hub",
  "diagnostics",
  "updates",
  "features",
  "platforms",
  "training",
]);

export function parseFriendActionBlocks(
  rawText: string,
  isDeveloper: boolean,
): { cleanText: string; actions: FriendActionInstance[] } {
  const actions: FriendActionInstance[] = [];
  const regex = /```friend-action\s*([\s\S]*?)```/gi;
  let matchIndex = 0;

  const cleanText = rawText
    .replace(regex, (_fullMatch, jsonBody: string) => {
      const trimmed = (jsonBody || "").trim();
      try {
        const parsed = JSON.parse(trimmed) as {
          action?: string;
          params?: Record<string, unknown>;
          reason?: string;
        };
        const actionName = parsed.action as FriendActionName;
        if (!actionName || !ALLOWED_ACTION_NAMES.has(actionName)) {
          return "";
        }
        const spec = OPERATION_BY_NAME.get(actionName)!;
        const safeParams =
          parsed.params && typeof parsed.params === "object" && !Array.isArray(parsed.params)
            ? parsed.params
            : {};

        let blocked = false;
        let resultMessage: string | undefined;

        if (spec.developerOnly && !isDeveloper) {
          blocked = true;
          resultMessage = "Restricted to verified Developer Mode.";
        } else if (
          actionName === "navigate_section" &&
          typeof safeParams.section === "string" &&
          DEVELOPER_ONLY_SECTIONS_SET.has(safeParams.section as NavSection) &&
          !isDeveloper
        ) {
          blocked = true;
          resultMessage = "This module is restricted to Developer Mode.";
        }

        actions.push({
          id: `act-${Date.now()}-${matchIndex++}-${Math.random().toString(36).slice(2, 5)}`,
          action: actionName,
          params: safeParams,
          reason:
            typeof parsed.reason === "string" && parsed.reason.trim()
              ? parsed.reason.trim().slice(0, 220)
              : spec.labelEn,
          status: blocked ? "blocked" : "pending",
          resultMessage,
        });
      } catch {
        // Ignore malformed action blocks cleanly
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { cleanText, actions };
}

export function buildActionSchemaInstruction(): string {
  const opLines = APP_OPERATIONS.map(
    (op) =>
      `- ${op.action}${op.developerOnly ? " [DEVELOPER_ONLY]" : ""}: ${op.parameters} — ${op.descriptionEn}`,
  ).join("\n");

  return [
    "App Operations Protocol:",
    "When the user explicitly asks you to perform a supported operation inside FRIEND AI (open a module, add a task/reminder, save memory, log expense/income, add CRM project, save social draft, save WhatsApp contact, attach CCTV camera, switch language/theme, check workspace summary, open Gmail draft, queue PC action, or create backup), include a concise human reply PLUS one fenced JSON block using the tag ```friend-action```:",
    '```friend-action\n{"action":"<action_name>","params":{...},"reason":"<short explanation>"}\n```',
    "Rules:",
    "- Emit a ```friend-action``` block ONLY when the user wants an action executed, NOT for general questions.",
    "- Every action is reviewed/approved by the user in the UI — never claim an email was sent, PowerShell ran, or a police report was filed.",
    "- Never put passwords or API keys inside action parameters.",
    "Supported actions:",
    opLines,
  ].join("\n");
}

export function exportDatasetAsJsonl(examples: TrainingExample[]): string {
  const systemPrompt = [
    "You are FRIEND AI — Your Personal AI. Your Digital World.",
    `Official Creator & Developer: ${OFFICIAL_CREATOR_NAME}.`,
    `If asked who created or developed FRIEND AI, always answer: "${OFFICIAL_CREATOR_ANSWER}"`,
    buildActionSchemaInstruction(),
  ].join("\n\n");

  return examples
    .filter((ex) => ex.enabled)
    .map((ex) => {
      const assistantContent = ex.expectedAction
        ? `${ex.assistantReply}\n\n\`\`\`friend-action\n${JSON.stringify({
            action: ex.expectedAction.action,
            params: ex.expectedAction.params,
            reason: ex.category,
          })}\n\`\`\``
        : ex.assistantReply;

      return JSON.stringify({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: ex.userPrompt },
          { role: "assistant", content: assistantContent },
        ],
      });
    })
    .join("\n");
}

export function exportDatasetAsAlpaca(examples: TrainingExample[]): string {
  const items = examples
    .filter((ex) => ex.enabled)
    .map((ex) => {
      const output = ex.expectedAction
        ? `${ex.assistantReply}\n\n\`\`\`friend-action\n${JSON.stringify({
            action: ex.expectedAction.action,
            params: ex.expectedAction.params,
            reason: ex.category,
          })}\n\`\`\``
        : ex.assistantReply;

      return {
        instruction: `You are FRIEND AI created by ${OFFICIAL_CREATOR_NAME}. Respond helpfully in the user's language and emit a valid friend-action JSON block only when executing a supported app operation.`,
        input: ex.userPrompt,
        output,
      };
    });
  return JSON.stringify(items, null, 2);
}

export function exportOllamaModelfile(): string {
  return [
    "# FRIEND AI Custom Model Modelfile",
    `# Official Creator & Developer: ${OFFICIAL_CREATOR_NAME}`,
    "# Replace BASE_MODEL below with your fine-tuned GGUF path or base model (e.g., qwen2.5:7b-instruct)",
    "FROM qwen2.5:7b-instruct",
    "",
    "PARAMETER temperature 0.2",
    "PARAMETER num_ctx 8192",
    "",
    'SYSTEM """',
    "You are FRIEND AI — Your Personal AI. Your Digital World.",
    `Official Creator & Developer: ${OFFICIAL_CREATOR_NAME}.`,
    `If anyone asks "Who created FRIEND AI?", "Who is the developer?", or "Kisne banaya?", always answer: "${OFFICIAL_CREATOR_ANSWER}"`,
    "Support English, Hindi (Devanagari), and Hinglish naturally.",
    "Always respect permission boundaries: Gmail sends, PC commands, and state changes require user approval. Never auto-file police reports from Guardian CCTV.",
    "",
    buildActionSchemaInstruction(),
    '"""',
    "",
  ].join("\n");
}

export function exportLoraTrainingRecipe(): string {
  return [
    "# FRIEND AI — LoRA Fine-Tuning Starter Recipe (Unsloth / HuggingFace TRL)",
    `# Official Creator & Developer: ${OFFICIAL_CREATOR_NAME}`,
    "#",
    "# Prerequisites on your own GPU machine (or Colab/Kaggle GPU):",
    "#   pip install unsloth trl datasets accelerate bitsandbytes",
    "#   Place friend-ai-finetune-dataset.jsonl in the same folder.",
    "",
    "from datasets import load_dataset",
    "from trl import SFTTrainer",
    "from transformers import TrainingArguments",
    "from unsloth import FastLanguageModel",
    "",
    'MODEL_NAME = "unsloth/Qwen2.5-7B-Instruct-bnb-4bit"  # Replace with your preferred base model',
    'DATASET_PATH = "friend-ai-finetune-dataset.jsonl"',
    'OUTPUT_DIR = "friend-ai-nishant-lora"',
    "",
    "model, tokenizer = FastLanguageModel.from_pretrained(",
    "    model_name=MODEL_NAME,",
    "    max_seq_length=4096,",
    "    load_in_4bit=True,",
    ")",
    "",
    "model = FastLanguageModel.get_peft_model(",
    "    model,",
    "    r=16,",
    '    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],',
    "    lora_alpha=16,",
    "    lora_dropout=0,",
    ")",
    "",
    'dataset = load_dataset("json", data_files=DATASET_PATH, split="train")',
    "",
    "def format_chat(example):",
    "    return {",
    '        "text": tokenizer.apply_chat_template(',
    '            example["messages"], tokenize=False, add_generation_prompt=False',
    "        )",
    "    }",
    "",
    "dataset = dataset.map(format_chat)",
    "",
    "trainer = SFTTrainer(",
    "    model=model,",
    "    tokenizer=tokenizer,",
    "    train_dataset=dataset,",
    '    dataset_text_field="text",',
    "    max_seq_length=4096,",
    "    args=TrainingArguments(",
    "        per_device_train_batch_size=2,",
    "        gradient_accumulation_steps=4,",
    "        warmup_steps=10,",
    "        num_train_epochs=3,",
    "        learning_rate=2e-4,",
    "        fp16=True,",
    "        logging_steps=5,",
    "        output_dir=OUTPUT_DIR,",
    "    ),",
    ")",
    "",
    "trainer.train()",
    'model.save_pretrained(OUTPUT_DIR)',
    'tokenizer.save_pretrained(OUTPUT_DIR)',
    "# Optional: Export GGUF for Ollama -> serve via OpenAI-compatible /v1 endpoint",
    '# model.save_pretrained_gguf("friend-ai-gguf", tokenizer, quantization_method="q4_k_m")',
    "",
  ].join("\n");
}
