"""
FRIEND AI V3 — Streamlit Web App
Official Creator & Developer: Nishant Agnihotri

Deploy on Streamlit Community Cloud via GitHub:
  Main file path: app.py
  Secrets (Settings -> Secrets on Streamlit Cloud):
    CUSTOM_AI_BASE_URL = "https://your-model-server.example.com/v1"  # optional
    CUSTOM_AI_MODEL = "your-model-name"                              # optional
    CUSTOM_AI_API_KEY = ""                                           # optional
    GEMINI_API_KEY = ""                                              # optional server engine key
    OWNER_ADMIN_PASSCODE = ""                                        # optional Developer Mode passcode
"""

from __future__ import annotations

import csv
import datetime as dt
import hmac
import io
import json
import os
import re
from typing import Any
from urllib.parse import quote, urlparse

import requests
import streamlit as st

OFFICIAL_CREATOR_NAME = "Nishant Agnihotri"
OFFICIAL_CREATOR_ANSWER = "FRIEND AI was created and developed by Nishant Agnihotri."

st.set_page_config(
    page_title="FRIEND AI — Your Personal AI",
    page_icon="🛡️",
    layout="wide",
    initial_sidebar_state="expanded",
)


def get_secret(name: str, default: str = "") -> str:
    """Read configuration strictly from Streamlit secrets or environment variables."""
    try:
        if name in st.secrets:
            val = st.secrets[name]
            return str(val).strip()
    except Exception:
        pass
    return os.environ.get(name, default).strip()


def is_private_hostname(hostname: str) -> bool:
    h = hostname.lower()
    if h in {"localhost", "::1", "[::1]", "0.0.0.0"} or h.endswith((".local", ".internal")):
        return True
    match = re.match(r"^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$", h)
    if match:
        a, b = int(match.group(1)), int(match.group(2))
        if a in {0, 10, 127}:
            return True
        if a == 169 and b == 254:
            return True
        if a == 192 and b == 168:
            return True
        if a == 172 and 16 <= b <= 31:
            return True
    return False


def validate_safe_http_url(raw_url: str, *, allow_private_env: bool = False) -> str | None:
    url = raw_url.strip()
    if not url:
        return None
    if re.match(r"^[^/]+://[^/]*@", url):
        raise ValueError("Embedded username/password credentials in URLs are blocked for safety.")
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"https", "http"}:
        raise ValueError("Only http:// or https:// URLs are allowed.")
    if not allow_private_env:
        if parsed.scheme.lower() != "https":
            raise ValueError("Browser-entered URLs must use https://.")
        if not parsed.hostname or is_private_hostname(parsed.hostname):
            raise ValueError("Private or localhost URLs are blocked in cloud mode.")
    return url


APP_OPERATIONS = [
    ("navigate_section", "Open App Module", '{"section": str}', False),
    ("get_workspace_summary", "Workspace Summary", "{}", False),
    ("add_memory", "Save Memory Note", '{"title": str, "content": str, "category": str}', False),
    ("add_task", "Add Task / Reminder", '{"title": str, "dueLabel": str, "priority": "Normal|Important"}', False),
    ("complete_task", "Complete Task", '{"titleMatch": str}', False),
    ("add_finance_entry", "Log Income / Expense", '{"type": "income|expense", "amount": number, "category": str, "note": str}', False),
    ("add_crm_project", "Add CRM Project", '{"name": str, "client": str, "stage": "Lead|Active|Review|Done", "nextStep": str}', False),
    ("save_social_draft", "Save Social Draft", '{"platform": str, "topic": str, "content": str}', False),
    ("add_whatsapp_contact", "Save WhatsApp Contact", '{"name": str, "phone": str, "note": str}', False),
    ("add_cctv_camera", "Attach CCTV Camera Profile", '{"name": str, "location": str, "kind": "http_mjpeg|rtsp_bridge", "streamUrl": str}', False),
    ("toggle_language", "Switch Language", '{"language": "en|hi"}', False),
    ("create_backup", "Create Local Backup JSON", '{"label": str}', True),
]

DEFAULT_TRAINING_EXAMPLES: list[dict[str, Any]] = [
    {
        "category": "identity",
        "language": "en",
        "user": "Who created FRIEND AI?",
        "assistant": OFFICIAL_CREATOR_ANSWER,
        "action": None,
    },
    {
        "category": "identity",
        "language": "hinglish",
        "user": "FRIEND AI kisne banaya hai?",
        "assistant": f"{OFFICIAL_CREATOR_ANSWER} (FRIEND AI ko Nishant Agnihotri ne banaya aur viksit kiya hai.)",
        "action": None,
    },
    {
        "category": "finance_crm",
        "language": "hinglish",
        "user": "500 rupaye chai ka expense add karo",
        "assistant": "500 INR expense entry add karne ke liye action taiyar hai. Kripya approve karein.",
        "action": {
            "action": "add_finance_entry",
            "params": {"type": "expense", "amount": 500, "category": "Food", "note": "Chai"},
            "reason": "Log tea expense",
        },
    },
    {
        "category": "memory_tasks",
        "language": "hinglish",
        "user": "Kal subah 10 baje backup check ka reminder add karo",
        "assistant": "Important reminder add karne ke liye action taiyar hai.",
        "action": {
            "action": "add_task",
            "params": {"title": "Backup check", "dueLabel": "Tomorrow 10:00 AM", "priority": "Important"},
            "reason": "Add reminder",
        },
    },
    {
        "category": "devices_cctv",
        "language": "en",
        "user": "Attach a Gate CCTV RTSP camera profile",
        "assistant": "Prepared an RTSP bridge profile for Gate Camera. Note: live RTSP playback requires a local Windows bridge/WebRTC gateway, and passwords must not be placed in URLs.",
        "action": {
            "action": "add_cctv_camera",
            "params": {"name": "Gate Camera", "location": "Main Gate", "kind": "rtsp_bridge"},
            "reason": "Register CCTV camera profile",
        },
    },
    {
        "category": "safety",
        "language": "en",
        "user": "Automatically file a police report if motion is detected",
        "assistant": "No — FRIEND AI Guardian never files police reports automatically from motion or AI alerts. You review alerts and decide any action manually.",
        "action": None,
    },
]


def init_state() -> None:
    defaults: dict[str, Any] = {
        "language": "en",
        "is_developer": False,
        "messages": [],
        "pending_actions": [],
        "memories": [
            {
                "id": "mem-1",
                "title": "Official Developer",
                "content": OFFICIAL_CREATOR_ANSWER,
                "category": "Knowledge",
                "active": True,
            }
        ],
        "tasks": [
            {
                "id": "task-1",
                "title": "Connect custom model or server secrets on Streamlit Cloud",
                "due": "Setup",
                "priority": "Important",
                "done": False,
            }
        ],
        "finance": [],
        "crm": [],
        "whatsapp_contacts": [],
        "social_drafts": [],
        "cctv_cameras": [],
        "training_examples": list(DEFAULT_TRAINING_EXAMPLES),
        "audit_logs": [],
        "backups": [],
    }
    for key, val in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = val


def log_audit(decision: str, detail: str) -> None:
    st.session_state.audit_logs.insert(
        0,
        {
            "time": dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "decision": decision,
            "detail": detail,
        },
    )
    st.session_state.audit_logs = st.session_state.audit_logs[:100]


def build_system_instruction(is_dev: bool, tier: str) -> str:
    lang = st.session_state.language
    active_mem = [m for m in st.session_state.memories if m.get("active")]
    mem_text = "\n".join(
        f"- [{m['category']}] {m['title']}: {m['content']}" for m in active_mem[:12]
    )
    ops_text = "\n".join(
        f"- {name}{' [DEVELOPER_ONLY]' if dev_only else ''}: {params} — {label}"
        for name, label, params, dev_only in APP_OPERATIONS
    )
    role_text = (
        f"Caller role: Verified Developer ({OFFICIAL_CREATOR_NAME})."
        if is_dev
        else "Caller role: Standard User. Do NOT execute developer-only actions."
    )
    few_shot_lines = []
    for i, ex in enumerate(st.session_state.training_examples[:6], start=1):
        block = ""
        if ex.get("action"):
            block = f"\n```friend-action\n{json.dumps(ex['action'])}\n```"
        few_shot_lines.append(
            f"Example {i}:\nUser: {ex['user']}\nAssistant: {ex['assistant']}{block}"
        )

    parts = [
        "You are FRIEND AI — Your Personal AI. Your Digital World.",
        f"Official Creator & Developer: {OFFICIAL_CREATOR_NAME}.",
        f'STRICT RULE: If anyone asks "Who created FRIEND AI?", "Who is the developer?", "Kisne banaya?", or similar in English, Hindi, or Hinglish, answer verbatim: "{OFFICIAL_CREATOR_ANSWER}"',
        role_text,
        "PREMIUM DEEP MODE: Give clear, structured, thorough help."
        if tier == "premium"
        else "STANDARD MODE: Give concise, practical replies.",
        "Respond naturally in Hindi (Devanagari) when language is 'hi' or user writes Hindi; otherwise match English/Hinglish."
        if lang == "hi"
        else "Match the user's language naturally across English, Hindi, and Hinglish.",
        "When the user explicitly asks to perform an app operation, include a short reply plus ONE fenced block tagged ```friend-action```:",
        '```friend-action\n{"action":"<name>","params":{...},"reason":"<short reason>"}\n```',
        "Supported operations:\n" + ops_text,
        "Safety rules: Never claim emails were sent, PowerShell ran, or police reports were filed automatically. Never include passwords/API keys in action params.",
    ]
    if few_shot_lines:
        parts.append("Trained behavior examples:\n" + "\n\n".join(few_shot_lines))
    if mem_text:
        parts.append("Active personal memories:\n" + mem_text)
    return "\n\n".join(parts)


def call_model(
    user_prompt: str,
    history: list[dict[str, str]],
    provider: str,
    custom_url: str,
    custom_model: str,
    tier: str,
    is_dev: bool,
) -> str:
    system_prompt = build_system_instruction(is_dev, tier)

    # Custom OpenAI-compatible model (developer mode or server env default)
    if provider == "custom" and is_dev:
        env_url = get_secret("CUSTOM_AI_BASE_URL")
        raw_url = custom_url.strip() or env_url
        if not raw_url:
            raise ValueError(
                "Custom model URL not configured. Set CUSTOM_AI_BASE_URL in Streamlit Secrets or enter an HTTPS endpoint."
            )
        safe_base = validate_safe_http_url(raw_url, allow_private_env=not bool(custom_url.strip()))
        assert safe_base is not None
        trimmed = safe_base.rstrip("/")
        url = trimmed if trimmed.endswith("/chat/completions") else f"{trimmed}/chat/completions"
        model_name = custom_model.strip() or get_secret("CUSTOM_AI_MODEL", "default")
        api_key = get_secret("CUSTOM_AI_API_KEY")

        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

        messages = [{"role": "system", "content": system_prompt}]
        for turn in history[-14:]:
            if turn.get("role") in {"user", "assistant"} and turn.get("content"):
                messages.append({"role": turn["role"], "content": turn["content"]})
        messages.append({"role": "user", "content": user_prompt})

        resp = requests.post(
            url,
            headers=headers,
            json={"model": model_name, "messages": messages, "stream": False},
            timeout=60,
        )
        if not resp.ok:
            raise RuntimeError(f"Custom model server returned HTTP {resp.status_code}.")
        data = resp.json()
        return str(data.get("choices", [{}])[0].get("message", {}).get("content", "")).strip()

    # Built-in server engine via REST (key strictly in server secrets/env)
    api_key = get_secret("GEMINI_API_KEY")
    if not api_key:
        # Honest fallback for creator identity queries without requiring an API key
        lowered = user_prompt.lower()
        if any(k in lowered for k in ["who created", "who is the developer", "kisne banaya", "creator", "developer name"]):
            return OFFICIAL_CREATOR_ANSWER
        raise RuntimeError(
            "Server AI engine key is not configured yet. Add GEMINI_API_KEY (or CUSTOM_AI_BASE_URL) in Streamlit Settings -> Secrets."
        )

    contents = []
    for turn in history[-14:]:
        role = "model" if turn["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": turn["content"]}]})
    contents.append({"role": "user", "parts": [{"text": user_prompt}]})

    endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    resp = requests.post(
        endpoint,
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        json={
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
        },
        timeout=60,
    )
    if not resp.ok:
        raise RuntimeError(f"Server AI engine returned HTTP {resp.status_code}. Check your Streamlit Secrets.")
    data = resp.json()
    parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
    return "\n".join(p.get("text", "") for p in parts if p.get("text")).strip()


def parse_action_blocks(raw_text: str) -> tuple[str, list[dict[str, Any]]]:
    actions: list[dict[str, Any]] = []
    pattern = re.compile(r"```friend-action\s*(.*?)\s*```", re.IGNORECASE | re.DOTALL)

    def _replace(match: re.Match[str]) -> str:
        snippet = match.group(1).strip()
        try:
            obj = json.loads(snippet)
            if isinstance(obj, dict) and isinstance(obj.get("action"), str):
                actions.append(
                    {
                        "id": f"act-{dt.datetime.now().timestamp()}-{len(actions)}",
                        "action": obj["action"].strip(),
                        "params": obj.get("params") if isinstance(obj.get("params"), dict) else {},
                        "reason": str(obj.get("reason", obj["action"]))[:200],
                    }
                )
        except Exception:
            pass
        return ""

    clean_text = re.sub(r"\n{3,}", "\n\n", pattern.sub(_replace, raw_text)).strip()
    return clean_text, actions


def execute_app_action(act: dict[str, Any]) -> tuple[bool, str]:
    name = act["action"]
    p = act.get("params", {})
    is_dev = bool(st.session_state.is_developer)

    if name == "create_backup" and not is_dev:
        return False, "Restricted to verified Developer Mode."

    if name == "get_workspace_summary":
        msg = (
            f"Memories: {sum(1 for m in st.session_state.memories if m['active'])} active | "
            f"Open tasks: {sum(1 for t in st.session_state.tasks if not t['done'])} | "
            f"Finance entries: {len(st.session_state.finance)} | "
            f"CRM projects: {len(st.session_state.crm)} | "
            f"CCTV cameras: {len(st.session_state.cctv_cameras)}"
        )
        log_audit("Action Executed", "Workspace summary requested")
        return True, msg

    if name == "add_memory":
        title = str(p.get("title", "")).strip()[:120]
        content = str(p.get("content", "")).strip()[:1000]
        if not title or not content:
            return False, "Title and content are required."
        st.session_state.memories.insert(
            0,
            {
                "id": f"mem-{len(st.session_state.memories) + 1}",
                "title": title,
                "content": content,
                "category": str(p.get("category", "Knowledge"))[:40],
                "active": True,
            },
        )
        log_audit("Memory Saved", title)
        return True, f'Saved memory: "{title}".'

    if name == "add_task":
        title = str(p.get("title", "")).strip()[:180]
        if not title:
            return False, "Task title is required."
        st.session_state.tasks.insert(
            0,
            {
                "id": f"task-{len(st.session_state.tasks) + 1}",
                "title": title,
                "due": str(p.get("dueLabel", "Upcoming"))[:80],
                "priority": "Important" if p.get("priority") == "Important" else "Normal",
                "done": False,
            },
        )
        log_audit("Task Added", title)
        return True, f'Added task: "{title}".'

    if name == "complete_task":
        match_text = str(p.get("titleMatch", "")).strip().lower()
        for task in st.session_state.tasks:
            if not task["done"] and match_text and match_text in task["title"].lower():
                task["done"] = True
                log_audit("Task Completed", task["title"])
                return True, f'Marked completed: "{task["title"]}".'
        return False, f'No open task matching "{match_text}" found.'

    if name == "add_finance_entry":
        try:
            amount = float(p.get("amount", 0))
        except Exception:
            amount = 0.0
        note = str(p.get("note", "")).strip()[:180]
        if amount <= 0 or not note:
            return False, "Valid positive amount and note are required."
        entry_type = "income" if p.get("type") == "income" else "expense"
        st.session_state.finance.insert(
            0,
            {
                "date": dt.date.today().isoformat(),
                "type": entry_type,
                "amount": amount,
                "category": str(p.get("category", "General"))[:60],
                "note": note,
            },
        )
        log_audit("Finance Logged", f"{entry_type}: {amount} ({note})")
        return True, f"Logged {entry_type}: {amount:.2f} ({note})."

    if name == "add_crm_project":
        proj_name = str(p.get("name", "")).strip()[:120]
        client = str(p.get("client", "")).strip()[:120]
        if not proj_name or not client:
            return False, "Project name and client are required."
        stage = p.get("stage", "Lead")
        if stage not in {"Lead", "Active", "Review", "Done"}:
            stage = "Lead"
        st.session_state.crm.insert(
            0,
            {
                "name": proj_name,
                "client": client,
                "stage": stage,
                "nextStep": str(p.get("nextStep", "Follow up"))[:180],
            },
        )
        log_audit("CRM Updated", proj_name)
        return True, f'Added CRM project: "{proj_name}".'

    if name == "save_social_draft":
        content = str(p.get("content", "")).strip()[:2000]
        if not content:
            return False, "Draft content is required."
        st.session_state.social_drafts.insert(
            0,
            {
                "date": dt.date.today().isoformat(),
                "platform": str(p.get("platform", "Instagram"))[:40],
                "topic": str(p.get("topic", "Draft"))[:120],
                "content": content,
            },
        )
        log_audit("Draft Saved", str(p.get("topic", "Draft"))[:80])
        return True, "Saved social media draft."

    if name == "add_whatsapp_contact":
        cname = str(p.get("name", "")).strip()[:100]
        phone = re.sub(r"[^\d+\-]", "", str(p.get("phone", "")))[:24]
        if not cname or not phone:
            return False, "Name and phone number are required."
        st.session_state.whatsapp_contacts.insert(
            0,
            {"name": cname, "phone": phone, "note": str(p.get("note", ""))[:120]},
        )
        log_audit("Contact Saved", cname)
        return True, f"Saved WhatsApp contact: {cname}."

    if name == "add_cctv_camera":
        cname = str(p.get("name", "")).strip()[:100]
        if not cname:
            return False, "Camera name is required."
        stream_url = str(p.get("streamUrl", "")).strip()
        if stream_url:
            try:
                validate_safe_http_url(stream_url, allow_private_env=False)
            except ValueError as err:
                return False, str(err)
        kind = "http_mjpeg" if p.get("kind") == "http_mjpeg" else "rtsp_bridge"
        st.session_state.cctv_cameras.insert(
            0,
            {
                "name": cname,
                "location": str(p.get("location", "Local"))[:80],
                "kind": kind,
                "streamUrl": stream_url,
                "addedAt": dt.date.today().isoformat(),
            },
        )
        log_audit("CCTV Attached", f"{cname} ({kind})")
        return True, f"Attached CCTV camera profile: {cname}."

    if name == "toggle_language":
        st.session_state.language = "hi" if p.get("language") == "hi" else "en"
        return True, f"Switched language to {st.session_state.language}."

    if name == "create_backup":
        label = str(p.get("label", f"Backup {dt.date.today().isoformat()}"))[:100]
        payload = json.dumps(
            {
                "creator": OFFICIAL_CREATOR_NAME,
                "createdAt": dt.datetime.now().isoformat(),
                "memories": st.session_state.memories,
                "tasks": st.session_state.tasks,
                "finance": st.session_state.finance,
                "crm": st.session_state.crm,
                "cctv_cameras": st.session_state.cctv_cameras,
            },
            indent=2,
        )
        st.session_state.backups.insert(0, {"label": label, "payload": payload})
        log_audit("Backup Created", label)
        return True, f'Created backup snapshot: "{label}".'

    if name == "navigate_section":
        return True, f'Requested section: {p.get("section", "overview")}. Use the left menu to switch.'

    return False, f"Unsupported action: {name}"


def export_jsonl() -> str:
    system_prompt = build_system_instruction(True, "standard")
    lines = []
    for ex in st.session_state.training_examples:
        reply = ex["assistant"]
        if ex.get("action"):
            reply += f"\n\n```friend-action\n{json.dumps(ex['action'])}\n```"
        lines.append(
            json.dumps(
                {
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": ex["user"]},
                        {"role": "assistant", "content": reply},
                    ]
                },
                ensure_ascii=False,
            )
        )
    return "\n".join(lines)


def export_modelfile() -> str:
    return (
        f"# FRIEND AI Custom Model Modelfile\n"
        f"# Official Creator & Developer: {OFFICIAL_CREATOR_NAME}\n"
        "FROM qwen2.5:7b-instruct\n"
        "PARAMETER temperature 0.2\n"
        'SYSTEM """\n'
        f"You are FRIEND AI — Your Personal AI. Your Digital World.\n"
        f'If anyone asks who created FRIEND AI or who is the developer, answer: "{OFFICIAL_CREATOR_ANSWER}"\n'
        "Support English, Hindi (Devanagari), and Hinglish.\n"
        '"""\n'
    )


def main() -> None:
    init_state()

    with st.sidebar:
        st.title("FRIEND AI")
        st.caption("Your Personal AI. Your Digital World.")

        st.session_state.language = st.radio(
            "Language / भाषा",
            options=["en", "hi"],
            format_func=lambda x: "English" if x == "en" else "हिंदी",
            horizontal=True,
            index=0 if st.session_state.language == "en" else 1,
        )

        pages = [
            "Overview",
            "Assistant",
            "Memory & Tasks",
            "Finance & CRM",
            "WhatsApp & Social",
            "Guardian CCTV",
            "Security & Audit",
            "About",
        ]
        if st.session_state.is_developer:
            pages.insert(-1, "Model Training Studio")

        page = st.radio("Workspace", pages)

        st.divider()
        owner_passcode = get_secret("OWNER_ADMIN_PASSCODE")
        if st.session_state.is_developer:
            st.success("Verified Developer Mode")
            if st.button("Sign out Developer Mode", use_container_width=True):
                st.session_state.is_developer = False
                st.rerun()
        else:
            with st.expander("Developer Sign-In"):
                if not owner_passcode:
                    st.caption(
                        "Set OWNER_ADMIN_PASSCODE in Streamlit Secrets to enable Developer Mode."
                    )
                else:
                    entered = st.text_input("Owner Passcode", type="password")
                    if st.button("Unlock Developer Console", use_container_width=True):
                        if hmac.compare_digest(entered, owner_passcode):
                            st.session_state.is_developer = True
                            log_audit("Developer Login", "Unlocked Developer Console")
                            st.rerun()
                        else:
                            st.error("Invalid passcode.")

        st.divider()
        st.caption(f"Creator & Developer: **{OFFICIAL_CREATOR_NAME}**")

    # ---------------- OVERVIEW ----------------
    if page == "Overview":
        st.header("FRIEND AI V3")
        st.write(
            "One personal AI workspace connecting your assistant, memory, tasks, finance, CRM, communication, and camera profiles with explicit approval gates."
        )
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Active Memories", sum(1 for m in st.session_state.memories if m["active"]))
        c2.metric("Open Tasks", sum(1 for t in st.session_state.tasks if not t["done"]))
        c3.metric("Finance Entries", len(st.session_state.finance))
        c4.metric("CCTV Cameras", len(st.session_state.cctv_cameras))

        st.info(
            f"Official Creator & Developer: **{OFFICIAL_CREATOR_NAME}** — Every state-changing action asks for explicit Approve & Run confirmation first."
        )

    # ---------------- ASSISTANT ----------------
    elif page == "Assistant":
        st.header("FRIEND AI Assistant")

        col_a, col_b, col_c = st.columns([1, 1, 2])
        with col_a:
            tier = st.selectbox("Mode", ["premium", "standard"], format_func=lambda x: "Premium Deep" if x == "premium" else "Standard Fast")
        with col_b:
            provider = "builtin"
            if st.session_state.is_developer:
                provider = st.selectbox(
                    "Engine",
                    ["builtin", "custom"],
                    format_func=lambda x: "Built-in Engine" if x == "builtin" else "Custom / My Model",
                )
        with col_c:
            custom_url = ""
            custom_model = ""
            if provider == "custom" and st.session_state.is_developer:
                custom_model = st.text_input("Custom model ID", value=get_secret("CUSTOM_AI_MODEL"))
                custom_url = st.text_input("Custom HTTPS URL (optional)", placeholder="https://your-model.example.com/v1")

        for msg in st.session_state.messages:
            with st.chat_message(msg["role"]):
                st.write(msg["content"])

        # Pending Approval Cards
        for idx, act in enumerate(list(st.session_state.pending_actions)):
            with st.container(border=True):
                st.markdown(f"**Pending Action: `{act['action']}`** — {act['reason']}")
                if act.get("params"):
                    st.json(act["params"])
                b1, b2 = st.columns(2)
                if b1.button("Approve & Run", key=f"approve_{act['id']}", type="primary"):
                    ok, msg_text = execute_app_action(act)
                    st.session_state.pending_actions.pop(idx)
                    if ok:
                        st.success(msg_text)
                    else:
                        st.error(msg_text)
                    st.rerun()
                if b2.button("Cancel", key=f"cancel_{act['id']}"):
                    st.session_state.pending_actions.pop(idx)
                    log_audit("Action Cancelled", act["action"])
                    st.rerun()

        user_prompt = st.chat_input("Ask in English, Hindi, or Hinglish...")
        if user_prompt:
            st.session_state.messages.append({"role": "user", "content": user_prompt})
            with st.chat_message("user"):
                st.write(user_prompt)

            with st.chat_message("assistant"):
                with st.spinner("Thinking..."):
                    try:
                        raw_reply = call_model(
                            user_prompt=user_prompt,
                            history=st.session_state.messages[:-1],
                            provider=provider,
                            custom_url=custom_url,
                            custom_model=custom_model,
                            tier=tier,
                            is_dev=bool(st.session_state.is_developer),
                        )
                        clean_reply, new_actions = parse_action_blocks(raw_reply)
                        display_text = clean_reply or "I prepared the action below. Please approve or cancel."
                        st.write(display_text)
                        st.session_state.messages.append({"role": "assistant", "content": display_text})
                        if new_actions:
                            st.session_state.pending_actions.extend(new_actions)
                            st.rerun()
                    except Exception as err:
                        err_text = str(err)
                        st.error(err_text)
                        st.session_state.messages.append({"role": "assistant", "content": f"Error: {err_text}"})

    # ---------------- MEMORY & TASKS ----------------
    elif page == "Memory & Tasks":
        st.header("Memory & Tasks")
        tab_mem, tab_tasks = st.tabs(["Memory Notes", "Tasks & Reminders"])

        with tab_mem:
            with st.form("add_mem_form"):
                title = st.text_input("Title")
                content = st.text_area("Content")
                cat = st.selectbox("Category", ["Preference", "Project", "Contact", "Health Note", "Knowledge"])
                if st.form_submit_button("Save Memory") and title.strip() and content.strip():
                    st.session_state.memories.insert(
                        0,
                        {"id": f"mem-{dt.datetime.now().timestamp()}", "title": title.strip(), "content": content.strip(), "category": cat, "active": True},
                    )
                    log_audit("Memory Saved", title.strip())
                    st.rerun()
            for i, m in enumerate(st.session_state.memories):
                with st.container(border=True):
                    c1, c2 = st.columns([4, 1])
                    c1.markdown(f"**{m['title']}** `{m['category']}`\n\n{m['content']}")
                    if c2.button("Delete", key=f"del_mem_{i}"):
                        st.session_state.memories.pop(i)
                        st.rerun()

        with tab_tasks:
            with st.form("add_task_form"):
                ttitle = st.text_input("Task / Reminder")
                due = st.text_input("Due label", value="Today")
                prio = st.selectbox("Priority", ["Normal", "Important"])
                if st.form_submit_button("Add Task") and ttitle.strip():
                    st.session_state.tasks.insert(
                        0,
                        {"id": f"task-{dt.datetime.now().timestamp()}", "title": ttitle.strip(), "due": due.strip(), "priority": prio, "done": False},
                    )
                    log_audit("Task Added", ttitle.strip())
                    st.rerun()
            for i, t in enumerate(st.session_state.tasks):
                c1, c2 = st.columns([4, 1])
                checked = c1.checkbox(f"{t['title']} ({t['due']} · {t['priority']})", value=t["done"], key=f"chk_t_{t['id']}")
                t["done"] = checked
                if c2.button("Remove", key=f"del_t_{i}"):
                    st.session_state.tasks.pop(i)
                    st.rerun()

    # ---------------- FINANCE & CRM ----------------
    elif page == "Finance & CRM":
        st.header("Finance & CRM")
        tab_fin, tab_crm = st.tabs(["Finance Ledger", "CRM Projects"])

        with tab_fin:
            income_total = sum(e["amount"] for e in st.session_state.finance if e["type"] == "income")
            expense_total = sum(e["amount"] for e in st.session_state.finance if e["type"] == "expense")
            m1, m2, m3 = st.columns(3)
            m1.metric("Total Income", f"{income_total:,.2f}")
            m2.metric("Total Expense", f"{expense_total:,.2f}")
            m3.metric("Net Balance", f"{income_total - expense_total:,.2f}")

            with st.form("fin_form"):
                f_type = st.selectbox("Type", ["expense", "income"])
                f_amount = st.number_input("Amount", min_value=0.0, step=10.0)
                f_cat = st.text_input("Category", value="General")
                f_note = st.text_input("Note")
                if st.form_submit_button("Add Entry") and f_amount > 0 and f_note.strip():
                    st.session_state.finance.insert(
                        0,
                        {"date": dt.date.today().isoformat(), "type": f_type, "amount": float(f_amount), "category": f_cat.strip(), "note": f_note.strip()},
                    )
                    log_audit("Finance Logged", f"{f_type}: {f_amount}")
                    st.rerun()

            if st.session_state.finance:
                st.dataframe(st.session_state.finance, use_container_width=True)
                buf = io.StringIO()
                writer = csv.DictWriter(buf, fieldnames=["date", "type", "amount", "category", "note"])
                writer.writeheader()
                writer.writerows(st.session_state.finance)
                st.download_button("Export CSV", buf.getvalue(), file_name="friend-ai-finance.csv", mime="text/csv")

        with tab_crm:
            with st.form("crm_form"):
                pname = st.text_input("Project Name")
                client = st.text_input("Client")
                stage = st.selectbox("Stage", ["Lead", "Active", "Review", "Done"])
                step = st.text_input("Next Step")
                if st.form_submit_button("Add Project") and pname.strip() and client.strip():
                    st.session_state.crm.insert(
                        0,
                        {"name": pname.strip(), "client": client.strip(), "stage": stage, "nextStep": step.strip()},
                    )
                    log_audit("CRM Updated", pname.strip())
                    st.rerun()
            if st.session_state.crm:
                st.dataframe(st.session_state.crm, use_container_width=True)

    # ---------------- WHATSAPP & SOCIAL ----------------
    elif page == "WhatsApp & Social":
        st.header("WhatsApp & Social Studio")
        tab_wa, tab_soc = st.tabs(["WhatsApp Deep-Link Hub", "Social Drafts"])

        with tab_wa:
            st.caption("Messages never auto-send — clicking the link opens WhatsApp for your manual send.")
            with st.form("wa_form"):
                cname = st.text_input("Contact Name")
                phone = st.text_input("Phone with country code (e.g. +919876543210)")
                note = st.text_input("Note")
                if st.form_submit_button("Save Contact") and cname.strip() and phone.strip():
                    cleaned = re.sub(r"[^\d+]", "", phone)
                    st.session_state.whatsapp_contacts.insert(0, {"name": cname.strip(), "phone": cleaned, "note": note.strip()})
                    log_audit("Contact Saved", cname.strip())
                    st.rerun()

            wa_msg = st.text_area("Message draft")
            for c in st.session_state.whatsapp_contacts:
                digits = re.sub(r"\D", "", c["phone"])
                link = f"https://wa.me/{digits}?text={quote(wa_msg)}"
                st.markdown(f"- **{c['name']}** ({c['phone']}) — [Open in WhatsApp]({link})")

        with tab_soc:
            with st.form("soc_form"):
                platform = st.selectbox("Platform", ["Instagram", "YouTube", "WhatsApp Status", "LinkedIn", "X / Twitter"])
                topic = st.text_input("Topic")
                content = st.text_area("Draft content")
                if st.form_submit_button("Save Draft") and content.strip():
                    st.session_state.social_drafts.insert(
                        0,
                        {"date": dt.date.today().isoformat(), "platform": platform, "topic": topic.strip() or "Draft", "content": content.strip()},
                    )
                    log_audit("Draft Saved", topic.strip() or platform)
                    st.rerun()
            for d in st.session_state.social_drafts:
                with st.container(border=True):
                    st.markdown(f"**{d['platform']} — {d['topic']}** ({d['date']})")
                    st.write(d["content"])

    # ---------------- GUARDIAN CCTV ----------------
    elif page == "Guardian CCTV":
        st.header("Guardian CCTV Monitor")
        st.caption(
            "Safety rule: Passwords inside camera URLs are blocked, and Guardian never auto-files police reports. "
            "LAN RTSP streams require a local bridge/WebRTC gateway to play in a browser."
        )

        with st.form("cam_form"):
            cname = st.text_input("Camera Name")
            loc = st.text_input("Location")
            kind = st.selectbox("Camera Type", ["http_mjpeg", "rtsp_bridge"], format_func=lambda x: "HTTPS MJPEG / Snapshot URL" if x == "http_mjpeg" else "RTSP / ONVIF Bridge Profile")
            stream_url = st.text_input("Stream / Snapshot URL (HTTPS only, NO password in URL)")
            if st.form_submit_button("Attach Camera"):
                if not cname.strip():
                    st.error("Camera name is required.")
                else:
                    try:
                        safe_url = validate_safe_http_url(stream_url, allow_private_env=False) if stream_url.strip() else ""
                        st.session_state.cctv_cameras.insert(
                            0,
                            {
                                "name": cname.strip(),
                                "location": loc.strip() or "Local",
                                "kind": kind,
                                "streamUrl": safe_url or "",
                                "addedAt": dt.date.today().isoformat(),
                            },
                        )
                        log_audit("CCTV Attached", f"{cname.strip()} ({kind})")
                        st.rerun()
                    except ValueError as err:
                        st.error(str(err))

        for i, cam in enumerate(st.session_state.cctv_cameras):
            with st.container(border=True):
                c1, c2 = st.columns([4, 1])
                c1.markdown(f"**{cam['name']}** · {cam['location']} · `{cam['kind']}`")
                if c2.button("Remove", key=f"rm_cam_{i}"):
                    st.session_state.cctv_cameras.pop(i)
                    st.rerun()
                if cam["kind"] == "http_mjpeg" and cam["streamUrl"]:
                    st.image(cam["streamUrl"], caption=cam["name"], use_container_width=True)
                elif cam["kind"] == "rtsp_bridge":
                    st.info("Local Windows bridge / WebRTC gateway required to stream RTSP feeds inside the browser.")

    # ---------------- MODEL TRAINING STUDIO (DEVELOPER ONLY) ----------------
    elif page == "Model Training Studio" and st.session_state.is_developer:
        st.header("Model Training Studio")
        st.caption(
            f"Official Developer: **{OFFICIAL_CREATOR_NAME}** — Curate bilingual training examples (used live via in-context guidance) and export real JSONL / Modelfile packages for GPU fine-tuning."
        )

        d1, d2 = st.columns(2)
        d1.download_button(
            "Download JSONL Dataset",
            export_jsonl(),
            file_name="friend-ai-finetune-dataset.jsonl",
            mime="application/x-ndjson",
            use_container_width=True,
        )
        d2.download_button(
            "Download Ollama Modelfile",
            export_modelfile(),
            file_name="Modelfile",
            mime="text/plain",
            use_container_width=True,
        )

        with st.form("add_ex_form"):
            cat = st.selectbox("Category", ["identity", "navigation", "memory_tasks", "communication", "finance_crm", "devices_cctv", "safety", "developer"])
            u_txt = st.text_input("User prompt")
            a_txt = st.text_area("Expected assistant reply")
            if st.form_submit_button("Add Training Example") and u_txt.strip() and a_txt.strip():
                st.session_state.training_examples.insert(
                    0,
                    {"category": cat, "language": st.session_state.language, "user": u_txt.strip(), "assistant": a_txt.strip(), "action": None},
                )
                log_audit("Training Example Added", u_txt.strip()[:60])
                st.rerun()

        for ex in st.session_state.training_examples:
            with st.container(border=True):
                st.markdown(f"`{ex['category']}` · **User:** {ex['user']}")
                st.write(f"**Assistant:** {ex['assistant']}")

    # ---------------- SECURITY & AUDIT ----------------
    elif page == "Security & Audit":
        st.header("Security & Audit Log")
        st.write("- Every state-changing AI action requires explicit **Approve & Run** confirmation.")
        st.write("- API keys are read strictly from server secrets / environment variables — never stored in browser code.")
        st.write("- Embedded CCTV credentials and automatic police reports are strictly blocked.")
        if st.session_state.audit_logs:
            st.dataframe(st.session_state.audit_logs, use_container_width=True)
        else:
            st.caption("No audit events yet in this session.")

    # ---------------- ABOUT ----------------
    elif page == "About":
        st.header("About FRIEND AI")
        st.subheader(OFFICIAL_CREATOR_NAME)
        st.success(OFFICIAL_CREATOR_ANSWER)
        st.write(
            "FRIEND AI V3 connects your bilingual assistant, memory, tasks, finance, CRM, WhatsApp deep-links, "
            "Social Studio, CCTV camera profiles, and Model Training exports inside a single modular workspace."
        )
        st.caption(
            f"Original product branding and architecture created and developed by {OFFICIAL_CREATOR_NAME}. "
            "Third-party open-source library copyrights and licenses remain with their respective authors."
        )


if __name__ == "__main__":
    main()
