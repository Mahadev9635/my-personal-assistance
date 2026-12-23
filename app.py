"""
FRIEND AI V3 — Streamlit Personal AI Operating Ecosystem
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

import base64
import csv
import datetime as dt
import hmac
import html
import io
import json
import os
import re
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import requests
import streamlit as st

OFFICIAL_CREATOR_NAME = "Nishant Agnihotri"
OFFICIAL_CREATOR_ANSWER = "FRIEND AI was created and developed by Nishant Agnihotri."

BASE_DIR = Path(__file__).resolve().parent
HERO_IMG_PATH = BASE_DIR / "src" / "assets" / "images" / "friend_ai_workspace_hero_1798037154433.jpg"
DEVICES_IMG_PATH = BASE_DIR / "src" / "assets" / "images" / "friend_ai_devices_overview_1798037153096.jpg"
ICON_SVG_PATH = BASE_DIR / "public" / "icon.svg"

st.set_page_config(
    page_title="FRIEND AI — Your Personal AI. Your Digital World.",
    page_icon=str(ICON_SVG_PATH) if ICON_SVG_PATH.exists() else "🛡️",
    layout="wide",
    initial_sidebar_state="expanded",
)


def esc(val: Any) -> str:
    """Safely HTML-escape any dynamic text rendered inside custom markup."""
    return html.escape(str(val or ""), quote=True)


def image_to_data_uri(path: Path) -> str | None:
    try:
        if path.exists():
            mime = "image/jpeg" if path.suffix.lower() in {".jpg", ".jpeg"} else "image/png"
            b64 = base64.b64encode(path.read_bytes()).decode("ascii")
            return f"data:{mime};base64,{b64}"
    except Exception:
        pass
    return None


def get_secret(name: str, default: str = "") -> str:
    try:
        if name in st.secrets:
            return str(st.secrets[name]).strip()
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

NAV_LABELS: dict[str, dict[str, str]] = {
    "overview": {"en": "Overview", "hi": "ओवरव्यू"},
    "assistant": {"en": "Assistant", "hi": "असिस्टेंट"},
    "messenger": {"en": "FRIEND Messenger", "hi": "फ़्रेंड मैसेंजर"},
    "whatsapp": {"en": "WhatsApp & Social", "hi": "WhatsApp और सोशल"},
    "memory": {"en": "Memory & Tasks", "hi": "मेमोरी और कार्य"},
    "business": {"en": "Finance & CRM", "hi": "वित्त और CRM"},
    "cctv": {"en": "Guardian CCTV", "hi": "गार्जियन CCTV"},
    "security": {"en": "Security & Audit", "hi": "ट्रस्ट और सुरक्षा"},
    "training": {"en": "Model Studio", "hi": "मॉडल स्टूडियो"},
    "about": {"en": "About", "hi": "परिचय"},
}


def init_state() -> None:
    defaults: dict[str, Any] = {
        "page": "overview",
        "language": "en",
        "dark_mode": False,
        "is_developer": False,
        "signed_in_user": "",
        "api_session_token": "",
        "messenger_room": "community",
        "messages": [],
        "pending_actions": [],
        "pending_starter": "",
        "memories": [
            {
                "id": "mem-1",
                "title": "Official Developer",
                "content": OFFICIAL_CREATOR_ANSWER,
                "category": "Knowledge",
                "active": True,
            },
            {
                "id": "mem-2",
                "title": "Safety Boundary",
                "content": "Every Gmail send, record change, and PC action requires explicit user confirmation first.",
                "category": "Preference",
                "active": True,
            },
        ],
        "tasks": [
            {
                "id": "task-1",
                "title": "Add model secrets in Streamlit App Settings -> Secrets",
                "due": "Setup",
                "priority": "Important",
                "done": False,
            },
            {
                "id": "task-2",
                "title": "Review Guardian CCTV camera profile rules",
                "due": "Today",
                "priority": "Normal",
                "done": False,
            },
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


def inject_theme_css(dark: bool) -> None:
    if dark:
        bg = "#0B0F17"
        sidebar_bg = "#0F172A"
        card_bg = "#111827"
        subtle_bg = "#1E293B"
        border = "#1E293B"
        text = "#F8FAFC"
        body = "#CBD5E1"
        muted = "#94A3B8"
        primary = "#2563EB"
        primary_hover = "#3B82F6"
        active_bg = "#1E293B"
        active_text = "#60A5FA"
        input_bg = "#0B0F17"
    else:
        bg = "#F8F9FB"
        sidebar_bg = "#FFFFFF"
        card_bg = "#FFFFFF"
        subtle_bg = "#F1F5F9"
        border = "#E2E8F0"
        text = "#0F172A"
        body = "#475569"
        muted = "#64748B"
        primary = "#1E40AF"
        primary_hover = "#1D4ED8"
        active_bg = "#EFF6FF"
        active_text = "#1E40AF"
        input_bg = "#F8F9FB"

    css = f"""
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=JetBrains+Mono:wght@400;500&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

      :root {{
        --fai-bg: {bg};
        --fai-sidebar: {sidebar_bg};
        --fai-card: {card_bg};
        --fai-subtle: {subtle_bg};
        --fai-border: {border};
        --fai-text: {text};
        --fai-body: {body};
        --fai-muted: {muted};
        --fai-primary: {primary};
        --fai-primary-hover: {primary_hover};
        --fai-active-bg: {active_bg};
        --fai-active-text: {active_text};
        --fai-input-bg: {input_bg};
      }}

      html, body, .stApp {{
        background-color: var(--fai-bg) !important;
        color: var(--fai-text) !important;
        font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', -apple-system, BlinkMacSystemFont, sans-serif !important;
      }}

      header[data-testid="stHeader"] {{
        background: transparent !important;
        height: 2.2rem !important;
      }}
      #MainMenu, footer, div[data-testid="stToolbarActions"] {{
        visibility: hidden !important;
      }}

      .block-container {{
        max-width: 1240px !important;
        padding: 1rem 2rem 3rem 2rem !important;
      }}

      /* Sidebar styling */
      section[data-testid="stSidebar"] {{
        background-color: var(--fai-sidebar) !important;
        border-right: 1px solid var(--fai-border) !important;
        width: 260px !important;
      }}
      section[data-testid="stSidebar"] > div {{
        padding-top: 1rem !important;
      }}
      section[data-testid="stSidebar"] .stButton > button {{
        width: 100% !important;
        justify-content: flex-start !important;
        text-align: left !important;
        background: transparent !important;
        color: var(--fai-body) !important;
        border: 1px solid transparent !important;
        border-radius: 9px !important;
        padding: 0.48rem 0.75rem !important;
        font-size: 0.875rem !important;
        font-weight: 500 !important;
        box-shadow: none !important;
        transition: all 0.15s ease !important;
      }}
      section[data-testid="stSidebar"] .stButton > button:hover {{
        background-color: var(--fai-subtle) !important;
        color: var(--fai-text) !important;
      }}
      section[data-testid="stSidebar"] .stButton > button[kind="primary"] {{
        background-color: var(--fai-active-bg) !important;
        color: var(--fai-active-text) !important;
        font-weight: 600 !important;
        border-color: transparent !important;
      }}

      /* Main area buttons */
      .stButton > button[kind="primary"] {{
        background-color: var(--fai-primary) !important;
        color: #FFFFFF !important;
        border: 1px solid var(--fai-primary) !important;
        border-radius: 9px !important;
        font-weight: 600 !important;
        font-size: 0.84rem !important;
        padding: 0.5rem 1.05rem !important;
      }}
      .stButton > button[kind="primary"]:hover {{
        background-color: var(--fai-primary-hover) !important;
        border-color: var(--fai-primary-hover) !important;
      }}
      .stButton > button[kind="secondary"] {{
        background-color: var(--fai-card) !important;
        color: var(--fai-text) !important;
        border: 1px solid var(--fai-border) !important;
        border-radius: 9px !important;
        font-weight: 500 !important;
        font-size: 0.84rem !important;
        padding: 0.5rem 1rem !important;
      }}
      .stButton > button[kind="secondary"]:hover {{
        background-color: var(--fai-subtle) !important;
      }}

      /* Inputs & Containers */
      div[data-testid="stVerticalBlockBorderWrapper"] {{
        background-color: var(--fai-card) !important;
        border: 1px solid var(--fai-border) !important;
        border-radius: 14px !important;
        box-shadow: none !important;
      }}
      input, textarea, select, div[data-baseweb="select"] > div {{
        background-color: var(--fai-input-bg) !important;
        color: var(--fai-text) !important;
        border-color: var(--fai-border) !important;
        border-radius: 9px !important;
      }}
      div[data-testid="stChatMessage"] {{
        background-color: var(--fai-card) !important;
        border: 1px solid var(--fai-border) !important;
        border-radius: 12px !important;
        padding: 0.85rem 1.1rem !important;
        margin-bottom: 0.65rem !important;
      }}
      div[data-testid="stExpander"] {{
        background-color: var(--fai-card) !important;
        border: 1px solid var(--fai-border) !important;
        border-radius: 10px !important;
      }}

      /* Custom Design System Components */
      .fai-brand {{
        display: flex;
        align-items: center;
        gap: 0.6rem;
        padding: 0.25rem 0.4rem 0.9rem 0.4rem;
        border-bottom: 1px solid var(--fai-border);
        margin-bottom: 0.85rem;
      }}
      .fai-brand-badge {{
        width: 30px;
        height: 30px;
        border-radius: 8px;
        background: linear-gradient(135deg, #1E40AF 0%, #0F172A 100%);
        color: #FFFFFF;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-family: 'Bricolage Grotesque', sans-serif;
        font-weight: 700;
        font-size: 0.95rem;
        flex-shrink: 0;
      }}
      .fai-brand-name {{
        font-family: 'Bricolage Grotesque', sans-serif;
        font-size: 1.12rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--fai-text);
        line-height: 1.1;
      }}
      .fai-nav-group {{
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: var(--fai-muted);
        padding: 0.7rem 0.65rem 0.22rem 0.65rem;
        margin: 0;
      }}
      .fai-topbar {{
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 0.9rem;
        margin-bottom: 1.4rem;
        border-bottom: 1px solid var(--fai-border);
      }}
      .fai-breadcrumb {{
        font-size: 0.875rem;
        color: var(--fai-muted);
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }}
      .fai-breadcrumb strong {{
        color: var(--fai-text);
        font-weight: 600;
      }}
      .fai-mode-badge {{
        font-size: 0.74rem;
        font-weight: 600;
        padding: 0.34rem 0.75rem;
        border-radius: 8px;
        background: var(--fai-subtle);
        color: var(--fai-body);
        border: 1px solid var(--fai-border);
      }}
      .fai-mode-badge.dev {{
        background: #1E40AF;
        color: #FFFFFF;
        border-color: #1E40AF;
      }}
      .fai-eyebrow {{
        font-size: 0.76rem;
        font-weight: 500;
        color: var(--fai-muted);
        margin-bottom: 0.55rem;
      }}
      .fai-hero-title {{
        font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif;
        font-size: clamp(2rem, 3.3vw, 2.95rem);
        font-weight: 700;
        line-height: 1.08;
        letter-spacing: -0.025em;
        color: var(--fai-text);
        margin: 0 0 0.85rem 0;
      }}
      .fai-hero-sub {{
        font-size: 0.98rem;
        line-height: 1.62;
        color: var(--fai-body);
        max-width: 56ch;
        margin: 0 0 1.25rem 0;
      }}
      .fai-disclaimer {{
        font-size: 0.76rem;
        color: var(--fai-muted);
        margin-top: 0.65rem;
        line-height: 1.5;
      }}
      .fai-hero-img-wrap {{
        border: 1px solid var(--fai-border);
        border-radius: 14px;
        overflow: hidden;
        background: var(--fai-subtle);
        height: 290px;
      }}
      .fai-hero-img-wrap img {{
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }}
      .fai-kpi-strip {{
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        background: var(--fai-card);
        border: 1px solid var(--fai-border);
        border-radius: 14px;
        overflow: hidden;
        margin: 1.4rem 0 1.8rem 0;
      }}
      .fai-kpi-cell {{
        padding: 1.2rem 1.35rem;
        border-right: 1px solid var(--fai-border);
      }}
      .fai-kpi-cell:last-child {{
        border-right: none;
      }}
      .fai-kpi-label {{
        font-size: 0.76rem;
        font-weight: 500;
        color: var(--fai-muted);
        margin: 0;
      }}
      .fai-kpi-val {{
        font-family: 'Bricolage Grotesque', monospace;
        font-size: 1.65rem;
        font-weight: 700;
        margin: 0.35rem 0 0.2rem 0;
        color: var(--fai-text);
        font-variant-numeric: tabular-nums;
      }}
      .fai-kpi-val.green {{ color: #15803D; }}
      .fai-kpi-val.amber {{ color: #B45309; }}
      .fai-kpi-sub {{
        font-size: 0.73rem;
        color: var(--fai-muted);
        margin: 0;
      }}
      .fai-card {{
        background: var(--fai-card);
        border: 1px solid var(--fai-border);
        border-radius: 14px;
        padding: 1.35rem 1.45rem;
        height: 100%;
        margin-bottom: 0.9rem;
      }}
      .fai-card-meta {{
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.73rem;
        margin-bottom: 0.55rem;
      }}
      .fai-mono {{
        font-family: 'JetBrains Mono', monospace;
        color: var(--fai-muted);
      }}
      .fai-status-green {{ color: #15803D; font-weight: 600; }}
      .fai-status-blue {{ color: #1D4ED8; font-weight: 600; }}
      .fai-status-amber {{ color: #B45309; font-weight: 600; }}
      .fai-card h3 {{
        font-size: 1.06rem;
        font-weight: 600;
        color: var(--fai-text);
        margin: 0 0 0.5rem 0;
      }}
      .fai-card p, .fai-card li {{
        font-size: 0.855rem;
        color: var(--fai-body);
        line-height: 1.55;
      }}
      .fai-card ul {{
        margin: 0.25rem 0 0.7rem 0;
        padding-left: 1.1rem;
      }}
      .fai-card-foot {{
        margin-top: 0.75rem;
        padding-top: 0.65rem;
        border-top: 1px solid var(--fai-border);
        font-size: 0.75rem;
        color: var(--fai-muted);
      }}
      .fai-section-head {{
        margin: 0.4rem 0 0.9rem 0;
      }}
      .fai-section-head h1 {{
        font-family: 'Bricolage Grotesque', sans-serif;
        font-size: 1.7rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--fai-text);
        margin: 0 0 0.25rem 0;
      }}
      .fai-section-head h2 {{
        font-size: 1.25rem;
        font-weight: 600;
        color: var(--fai-text);
        margin: 0 0 0.2rem 0;
      }}
      .fai-section-head p {{
        font-size: 0.88rem;
        color: var(--fai-muted);
        margin: 0;
      }}
      .fai-about-grid {{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
        margin-top: 1.1rem;
        padding-top: 1.1rem;
        border-top: 1px solid var(--fai-border);
      }}
      .fai-about-k {{
        font-size: 0.75rem;
        color: var(--fai-muted);
        margin: 0;
      }}
      .fai-about-v {{
        font-size: 0.86rem;
        font-weight: 600;
        color: var(--fai-text);
        margin: 0.15rem 0 0 0;
      }}
      .fai-footer {{
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        margin-top: 2rem;
        padding-top: 1rem;
        border-top: 1px solid var(--fai-border);
        font-size: 0.76rem;
        color: var(--fai-muted);
      }}
      .fai-footer strong {{
        color: var(--fai-text);
      }}
      @media (max-width: 900px) {{
        .fai-kpi-strip {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
        .fai-kpi-cell:nth-child(2) {{ border-right: none; }}
        .fai-kpi-cell:nth-child(1), .fai-kpi-cell:nth-child(2) {{ border-bottom: 1px solid var(--fai-border); }}
        .fai-about-grid {{ grid-template-columns: 1fr; }}
        .block-container {{ padding: 0.8rem 1rem 2rem 1rem !important; }}
      }}
    </style>
    """
    st.markdown(css, unsafe_allow_html=True)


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
    mem_text = "\n".join(f"- [{m['category']}] {m['title']}: {m['content']}" for m in active_mem[:12])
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
        block = f"\n```friend-action\n{json.dumps(ex['action'])}\n```" if ex.get("action") else ""
        few_shot_lines.append(f"Example {i}:\nUser: {ex['user']}\nAssistant: {ex['assistant']}{block}")

    parts = [
        "You are FRIEND AI — Your Personal AI. Your Digital World.",
        f"Official Creator & Developer: {OFFICIAL_CREATOR_NAME}.",
        f'STRICT RULE: If anyone asks "Who created FRIEND AI?", "Who is the developer?", "Kisne banaya?", or similar in English, Hindi, or Hinglish, answer verbatim: "{OFFICIAL_CREATOR_ANSWER}"',
        role_text,
        "PREMIUM DEEP MODE: Give clear, structured, thorough help." if tier == "premium" else "STANDARD MODE: Give concise, practical replies.",
        "Respond naturally in Hindi (Devanagari) when language is 'hi' or user writes Hindi; otherwise match English/Hinglish."
        if lang == "hi"
        else "Match the user's language naturally across English, Hindi, and Hinglish.",
        'When the user explicitly asks to perform an app operation, include a short reply plus ONE fenced block tagged ```friend-action```:\n```friend-action\n{"action":"<name>","params":{...},"reason":"<short reason>"}\n```',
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

    api_key = get_secret("GEMINI_API_KEY")
    if not api_key:
        lowered = user_prompt.lower()
        if any(k in lowered for k in ["who created", "who is the developer", "kisne banaya", "creator", "developer name"]):
            return OFFICIAL_CREATOR_ANSWER
        raise RuntimeError(
            "Server AI engine key is not configured yet. Add GEMINI_API_KEY (or CUSTOM_AI_BASE_URL) in Streamlit App Settings -> Secrets."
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
            {"id": f"mem-{dt.datetime.now().timestamp()}", "title": title, "content": content, "category": str(p.get("category", "Knowledge"))[:40], "active": True},
        )
        log_audit("Memory Saved", title)
        return True, f'Saved memory: "{title}".'

    if name == "add_task":
        title = str(p.get("title", "")).strip()[:180]
        if not title:
            return False, "Task title is required."
        st.session_state.tasks.insert(
            0,
            {"id": f"task-{dt.datetime.now().timestamp()}", "title": title, "due": str(p.get("dueLabel", "Upcoming"))[:80], "priority": "Important" if p.get("priority") == "Important" else "Normal", "done": False},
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
            {"date": dt.date.today().isoformat(), "type": entry_type, "amount": amount, "category": str(p.get("category", "General"))[:60], "note": note},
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
            {"name": proj_name, "client": client, "stage": stage, "nextStep": str(p.get("nextStep", "Follow up"))[:180]},
        )
        log_audit("CRM Updated", proj_name)
        return True, f'Added CRM project: "{proj_name}".'

    if name == "save_social_draft":
        content = str(p.get("content", "")).strip()[:2000]
        if not content:
            return False, "Draft content is required."
        st.session_state.social_drafts.insert(
            0,
            {"date": dt.date.today().isoformat(), "platform": str(p.get("platform", "Instagram"))[:40], "topic": str(p.get("topic", "Draft"))[:120], "content": content},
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
            {"name": cname, "location": str(p.get("location", "Local"))[:80], "kind": kind, "streamUrl": stream_url, "addedAt": dt.date.today().isoformat()},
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
        target = str(p.get("section", "overview"))
        if target in NAV_LABELS and (target != "training" or is_dev):
            st.session_state.page = target
            return True, f"Opened {NAV_LABELS[target][st.session_state.language]}."
        return False, f"Cannot open section: {target}"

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


def render_footer() -> None:
    st.markdown(
        f"""
        <div class="fai-footer">
          <span>FRIEND AI — {"आपका पर्सनल AI. आपकी डिजिटल दुनिया." if st.session_state.language == "hi" else "Your Personal AI. Your Digital World."}</span>
          <span>Creator &amp; Developer: <strong>{esc(OFFICIAL_CREATOR_NAME)}</strong></span>
        </div>
        """,
        unsafe_allow_html=True,
    )


def main() -> None:
    init_state()
    inject_theme_css(bool(st.session_state.dark_mode))
    lang = st.session_state.language
    is_dev = bool(st.session_state.is_developer)
    hero_uri = image_to_data_uri(HERO_IMG_PATH)
    devices_uri = image_to_data_uri(DEVICES_IMG_PATH)

    # Guard developer-only page
    if st.session_state.page == "training" and not is_dev:
        st.session_state.page = "overview"

    # ==================== SIDEBAR ====================
    with st.sidebar:
        st.markdown(
            """
            <div class="fai-brand">
              <span class="fai-brand-badge">F</span>
              <div>
                <div class="fai-brand-name">FRIEND AI</div>
              </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

        nav_groups: list[tuple[str, str, list[str]]] = [
            ("Personal AI", "पर्सनल AI", ["overview", "assistant"]),
            ("Communication", "संचार", ["messenger", "whatsapp"]),
            ("Devices & Life", "डिवाइस और जीवन", ["memory", "business", "cctv", "security", "about"]),
        ]
        if is_dev:
            nav_groups.append(("Admin Console", "ओनर कंट्रोल", ["training"]))

        for title_en, title_hi, items in nav_groups:
            st.markdown(
                f'<p class="fai-nav-group">{esc(title_hi if lang == "hi" else title_en)}</p>',
                unsafe_allow_html=True,
            )
            for item_id in items:
                label = NAV_LABELS[item_id][lang]
                is_active = st.session_state.page == item_id
                if st.button(
                    label,
                    key=f"nav_{item_id}",
                    type="primary" if is_active else "secondary",
                    use_container_width=True,
                ):
                    st.session_state.page = item_id
                    st.rerun()

        st.markdown("<div style='height: 1.25rem'></div>", unsafe_allow_html=True)
        lc1, lc2 = st.columns(2)
        if lc1.button("English", key="lang_en", type="primary" if lang == "en" else "secondary", use_container_width=True):
            st.session_state.language = "en"
            st.rerun()
        if lc2.button("हिंदी", key="lang_hi", type="primary" if lang == "hi" else "secondary", use_container_width=True):
            st.session_state.language = "hi"
            st.rerun()

        theme_label = ("लाइट मोड" if lang == "hi" else "Light Mode") if st.session_state.dark_mode else ("डार्क मोड" if lang == "hi" else "Dark Mode")
        if st.button(theme_label, key="toggle_dark", use_container_width=True):
            st.session_state.dark_mode = not st.session_state.dark_mode
            st.rerun()

        st.markdown("<div style='height: 0.45rem'></div>", unsafe_allow_html=True)
        owner_passcode = get_secret("OWNER_ADMIN_PASSCODE")
        raw_user_codes = get_secret("USER_ACCESS_CODES")
        api_base = get_secret("FRIEND_API_BASE_URL").rstrip("/")
        signed_in_name = st.session_state.get("signed_in_user", "")
        if signed_in_name or is_dev:
            st.markdown(
                f'<div style="text-align:center;font-size:0.75rem;color:var(--fai-text);font-weight:600;padding:0.25rem 0;">{esc(signed_in_name or "Signed in")}</div>',
                unsafe_allow_html=True,
            )
            if st.button("Sign out" if lang == "en" else "साइन आउट", key="user_signout", use_container_width=True):
                st.session_state.is_developer = False
                st.session_state.signed_in_user = ""
                st.session_state.api_session_token = ""
                st.rerun()
        else:
            with st.expander("User Sign-In" if lang == "en" else "यूज़र साइन-इन"):
                st.caption(
                    "Enter the private access code assigned to you."
                    if lang == "en"
                    else "आपको दिया गया निजी एक्सेस कोड दर्ज करें।"
                )
                entered = st.text_input("Access Code", type="password", key="user_code_input", placeholder="FAI-XXXX-XXXX-XXXX")
                if st.button("Sign in", key="user_signin_btn", type="primary", use_container_width=True):
                    code_val = entered.strip()
                    if not code_val:
                        st.error("Please enter your access code.")
                    elif owner_passcode and hmac.compare_digest(code_val, owner_passcode):
                        st.session_state.is_developer = True
                        st.session_state.signed_in_user = OFFICIAL_CREATOR_NAME
                        log_audit("User Sign-In", "Owner session authenticated")
                        st.rerun()
                    elif api_base:
                        try:
                            resp = requests.post(
                                f"{api_base}/api/access/signin-code",
                                json={"accessCode": code_val},
                                timeout=15,
                            )
                            payload = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
                            if resp.ok and payload.get("sessionToken"):
                                st.session_state.api_session_token = str(payload["sessionToken"])
                                st.session_state.signed_in_user = str(payload.get("displayName", "Member"))
                                log_audit("User Sign-In", "Approved member signed in")
                                st.rerun()
                            else:
                                st.error(str(payload.get("error", "Invalid or unapproved access code.")))
                        except Exception:
                            st.error("Could not verify access code with backend server.")
                    elif raw_user_codes:
                        allowed_codes = [c.strip() for c in raw_user_codes.split(",") if c.strip()]
                        matched = any(hmac.compare_digest(code_val, valid) for valid in allowed_codes)
                        if matched:
                            st.session_state.signed_in_user = "Approved Member"
                            log_audit("User Sign-In", "Access code verified")
                            st.rerun()
                        else:
                            st.error("Invalid or unapproved access code.")
                    else:
                        st.info("Configure FRIEND_API_BASE_URL or USER_ACCESS_CODES in Streamlit Secrets to enable sign-in.")

        st.markdown(
            f'<div style="text-align:center;font-size:0.72rem;color:var(--fai-muted);padding-top:0.85rem;">Creator &amp; Developer: <strong style="color:var(--fai-text);">{esc(OFFICIAL_CREATOR_NAME)}</strong></div>',
            unsafe_allow_html=True,
        )

    # ==================== TOP BAR ====================
    current_page = st.session_state.page
    badge_cls = "fai-mode-badge dev" if is_dev else "fai-mode-badge"
    badge_txt = (
        ("एडमिन" if lang == "hi" else "Admin")
        if is_dev
        else (signed_in_name if signed_in_name else ("सामान्य" if lang == "hi" else "Guest"))
    )
    st.markdown(
        f"""
        <div class="fai-topbar">
          <div class="fai-breadcrumb">
            <span>FRIEND AI</span>
            <span>/</span>
            <strong>{esc(NAV_LABELS[current_page][lang])}</strong>
          </div>
          <span class="{badge_cls}">{esc(badge_txt)}</span>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # ==================== PAGE: OVERVIEW ====================
    if current_page == "overview":
        col_l, col_r = st.columns([7, 5], gap="large")
        with col_l:
            st.markdown(
                f"""
                <p class="fai-eyebrow">{"पर्सनल AI प्लेटफ़ॉर्म · हिंदी और English" if lang == "hi" else "Personal AI Platform · Hindi &amp; English"}</p>
                <h1 class="fai-hero-title">{"आपका पर्सनल AI. आपकी डिजिटल दुनिया." if lang == "hi" else "Your Personal AI. Your Digital World."}</h1>
                <p class="fai-hero-sub">{"एक मॉड्यूलर पर्सनल AI ऑपरेटिंग इकोसिस्टम जो डिवाइस, जानकारी, संचार और अनुमति-आधारित कार्यों को जोड़ता है।" if lang == "hi" else "One modular Personal AI Operating Ecosystem connecting devices, knowledge, communication, and approval-gated actions."}</p>
                """,
                unsafe_allow_html=True,
            )
            cta1, cta2, _ = st.columns([1.1, 1.15, 1.2])
            if cta1.button("असिस्टेंट खोलें" if lang == "hi" else "Open Assistant", type="primary", use_container_width=True):
                st.session_state.page = "assistant"
                st.rerun()
            if cta2.button("मेमोरी और कार्य" if lang == "hi" else "Memory & Tasks", type="secondary", use_container_width=True):
                st.session_state.page = "memory"
                st.rerun()
            st.markdown(
                f'<p class="fai-disclaimer">{"आइसोलेटेड डेवलपमेंट वर्कस्पेस — प्रोडक्शन Windows/VPS सिस्टम सुरक्षित हैं और हर एक्शन अनुमति के बाद चलता है।" if lang == "hi" else "Isolated V3 workspace — production Windows/VPS systems remain untouched and every action waits for explicit approval."}</p>',
                unsafe_allow_html=True,
            )

        with col_r:
            if hero_uri:
                st.markdown(
                    f'<div class="fai-hero-img-wrap"><img src="{hero_uri}" alt="FRIEND AI connected personal workspace" /></div>',
                    unsafe_allow_html=True,
                )
            else:
                st.markdown(
                    '<div class="fai-hero-img-wrap" style="display:flex;align-items:center;justify-content:center;color:var(--fai-muted);font-weight:600;">FRIEND AI Workspace</div>',
                    unsafe_allow_html=True,
                )

        # KPI Strip
        active_mems = sum(1 for m in st.session_state.memories if m["active"])
        open_tasks = sum(1 for t in st.session_state.tasks if not t["done"])
        st.markdown(
            f"""
            <div class="fai-kpi-strip">
              <div class="fai-kpi-cell">
                <p class="fai-kpi-label">{"कुल ऐप ऑपरेशन" if lang == "hi" else "App operations"}</p>
                <p class="fai-kpi-val">{len(APP_OPERATIONS)}</p>
                <p class="fai-kpi-sub">{"अनुमति-आधारित टूल" if lang == "hi" else "Approval-gated tools"}</p>
              </div>
              <div class="fai-kpi-cell">
                <p class="fai-kpi-label">{"सक्रिय मेमोरी नोट्स" if lang == "hi" else "Active memories"}</p>
                <p class="fai-kpi-val green">{active_mems}</p>
                <p class="fai-kpi-sub">{"लाइव असिस्टेंट संदर्भ" if lang == "hi" else "Live assistant context"}</p>
              </div>
              <div class="fai-kpi-cell">
                <p class="fai-kpi-label">{"बाकी कार्य व रिमाइंडर" if lang == "hi" else "Open tasks"}</p>
                <p class="fai-kpi-val amber">{open_tasks}</p>
                <p class="fai-kpi-sub">{"इस सेशन में ट्रैक" if lang == "hi" else "Tracked in workspace"}</p>
              </div>
              <div class="fai-kpi-cell">
                <p class="fai-kpi-label">{"CCTV कैमरे" if lang == "hi" else "CCTV cameras"}</p>
                <p class="fai-kpi-val">{len(st.session_state.cctv_cameras)}</p>
                <p class="fai-kpi-sub">{"कोई ऑटो पुलिस रिपोर्ट नहीं" if lang == "hi" else "No auto police reports"}</p>
              </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

        # Core Pillars 2x2 Grid
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h2>{"मुख्य क्षमताएँ और सुरक्षा सिद्धांत" if lang == "hi" else "Core pillars &amp; guardrails"}</h2>
              <p>{"हर मॉड्यूल की वास्तविक स्थिति, अनुमति नियम और त्वरित असिस्टेंट शॉर्टकट।" if lang == "hi" else "Clear status, explicit permission boundaries, and quick Assistant workflows."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

        pillars = [
            (
                "A · Intelligence",
                "Recorded pass",
                "fai-status-green",
                "AI Assistant & Conversation",
                ["English, Hindi & Hinglish conversation", "Standard & Premium deep mode", "Live app operations via Approve & Run cards"],
                "Official creator: Nishant Agnihotri",
                "Who created FRIEND AI?",
            ),
            (
                "D · Security",
                "Approval-gated",
                "fai-status-blue",
                "Desktop & Action Safety",
                ["Every record edit waits for confirmation", "PowerShell never runs automatically in browser", "Full session audit trail logged"],
                "User approval is mandatory before every action.",
                "Kal subah 10 baje backup check ka reminder add karo",
            ),
            (
                "N · Vision",
                "Configured",
                "fai-status-amber",
                "Guardian CCTV Monitor",
                ["Attach HTTPS MJPEG/snapshot camera URLs", "RTSP/ONVIF profiles marked bridge-required", "Passwords inside camera URLs strictly blocked"],
                "Never auto-files police reports from motion alerts.",
                "Attach a Gate CCTV RTSP camera profile",
            ),
            (
                "T · Finance & CRM",
                "Active",
                "fai-status-green",
                "Business Ledger & Contacts",
                ["Income & expense tracking with CSV export", "Client CRM pipeline (Lead to Done)", "WhatsApp safe deep-link drafts"],
                "Log entries directly via Assistant or forms.",
                "500 rupaye chai ka expense add karo",
            ),
        ]

        r1c1, r1c2 = st.columns(2, gap="medium")
        r2c1, r2c2 = st.columns(2, gap="medium")
        for col, (tag, status, st_cls, title, bullets, foot, starter) in zip([r1c1, r1c2, r2c1, r2c2], pillars):
            with col:
                li_html = "".join(f"<li>{esc(b)}</li>" for b in bullets)
                st.markdown(
                    f"""
                    <div class="fai-card">
                      <div class="fai-card-meta">
                        <span class="fai-mono">{esc(tag)}</span>
                        <span class="{st_cls}">{esc(status)}</span>
                      </div>
                      <h3>{esc(title)}</h3>
                      <ul>{li_html}</ul>
                      <div class="fai-card-foot">{esc(foot)}</div>
                    </div>
                    """,
                    unsafe_allow_html=True,
                )
                if st.button("असिस्टेंट में आज़माएँ →" if lang == "hi" else "Try with Assistant →", key=f"try_{tag}", type="secondary"):
                    st.session_state.pending_starter = starter
                    st.session_state.page = "assistant"
                    st.rerun()

        # Ecosystem & Devices Split
        st.markdown("<div style='height:1.1rem'></div>", unsafe_allow_html=True)
        ec1, ec2 = st.columns([7, 5], gap="medium")
        with ec1:
            img_block = f'<img src="{devices_uri}" alt="FRIEND AI device ecosystem" style="width:100%;height:185px;object-fit:cover;border-radius:10px;margin-bottom:0.9rem;border:1px solid var(--fai-border);" />' if devices_uri else ""
            st.markdown(
                f"""
                <div class="fai-card">
                  {img_block}
                  <h3>{"7 लक्षित प्लेटफ़ॉर्म कवरेज" if lang == "hi" else "Cross-platform ecosystem"}</h3>
                  <p>Windows Desktop · Android Play Store · Apple iOS App Store · Responsive Web App · Streamlit Cloud · macOS · Linux</p>
                  <div class="fai-card-foot">Pluggable AI engine: Built-in or your own custom OpenAI-compatible model (Ollama, vLLM, or fine-tuned LoRA).</div>
                </div>
                """,
                unsafe_allow_html=True,
            )
        with ec2:
            st.markdown(
                f"""
                <div class="fai-card">
                  <h3>{"आपका लोकल वर्कस्पेस" if lang == "hi" else "Workspace snapshot"}</h3>
                  <p>{"आपके मेमोरी नोट्स, कार्य, वित्त और ऑडिट लॉग सुरक्षित रूप से इस सेशन में चलते हैं।" if lang == "hi" else "Memory notes, reminders, finance logs, and audit choices stay cleanly separated per session."}</p>
                  <div class="fai-about-grid" style="grid-template-columns:1fr;gap:0.55rem;">
                    <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
                      <span style="color:var(--fai-muted);">Finance entries</span>
                      <strong class="fai-mono">{len(st.session_state.finance)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
                      <span style="color:var(--fai-muted);">CRM projects</span>
                      <strong class="fai-mono">{len(st.session_state.crm)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
                      <span style="color:var(--fai-muted);">Training examples</span>
                      <strong class="fai-mono">{len(st.session_state.training_examples)}</strong>
                    </div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )

        render_footer()

    # ==================== PAGE: ASSISTANT ====================
    elif current_page == "assistant":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"FRIEND AI असिस्टेंट" if lang == "hi" else "FRIEND AI Assistant"}</h1>
              <p>{"हिंदी, English या Hinglish में बात करें — हर बदलाव वाले कार्य से पहले Approve & Run कार्ड मिलेगा।" if lang == "hi" else "Chat in English, Hindi, or Hinglish with Standard or Premium mode and approval-gated app actions."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

        with st.container(border=True):
            c1, c2, c3 = st.columns([1.2, 1.2, 2.2])
            with c1:
                tier = st.selectbox("Mode", ["premium", "standard"], format_func=lambda x: "Premium Mode" if x == "premium" else "Standard Mode")
            with c2:
                provider = "builtin"
                if is_dev:
                    provider = st.selectbox("Engine", ["builtin", "custom"], format_func=lambda x: "Built-in Engine" if x == "builtin" else "Custom / My Model")
                else:
                    st.caption(f"Memory active: {sum(1 for m in st.session_state.memories if m['active'])}")
            with c3:
                custom_url = ""
                custom_model = ""
                if provider == "custom" and is_dev:
                    sub1, sub2 = st.columns(2)
                    custom_model = sub1.text_input("Model ID", value=get_secret("CUSTOM_AI_MODEL"), placeholder="qwen2.5 / my-model")
                    custom_url = sub2.text_input("HTTPS Endpoint", placeholder="https://.../v1")

        # Pending Action Cards
        for idx, act in enumerate(list(st.session_state.pending_actions)):
            with st.container(border=True):
                st.markdown(f"**Approval required · `{act['action']}`** — {act['reason']}")
                if act.get("params"):
                    st.json(act["params"])
                b1, b2, _ = st.columns([1, 1, 3])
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

        # Quick Starters when empty
        if not st.session_state.messages:
            st.markdown(
                f"""
                <div class="fai-card" style="margin-top:0.8rem;">
                  <h3>{"नमस्ते, मैं आपका पर्सनल FRIEND AI हूँ।" if lang == "hi" else "Hello, I am your personal FRIEND AI."}</h3>
                  <p>{"नीचे दिए गए किसी प्रॉम्प्ट से शुरू करें या सीधे संदेश लिखें।" if lang == "hi" else "Pick a starter below or ask anything in English, Hindi, or Hinglish."}</p>
                </div>
                """,
                unsafe_allow_html=True,
            )
            sc1, sc2 = st.columns(2)
            starters = [
                ("Who created FRIEND AI?", "Who created FRIEND AI?"),
                ("500 rupaye chai ka expense add karo", "Log an expense via Approve & Run"),
                ("Kal subah 10 baje backup check ka reminder add karo", "Add a reminder task"),
                ("Mere workspace ka summary batao", "Check workspace summary"),
            ]
            for i, (prompt_txt, caption) in enumerate(starters):
                col = sc1 if i % 2 == 0 else sc2
                if col.button(f"{prompt_txt}", key=f"starter_{i}", use_container_width=True, help=caption):
                    st.session_state.pending_starter = prompt_txt
                    st.rerun()

        for msg in st.session_state.messages:
            with st.chat_message(msg["role"]):
                st.write(msg["content"])

        typed = st.chat_input("Ask in English, Hindi, or Hinglish...")
        user_prompt = st.session_state.pending_starter or typed
        if user_prompt:
            st.session_state.pending_starter = ""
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
                            is_dev=is_dev,
                        )
                        clean_reply, new_actions = parse_action_blocks(raw_reply)
                        display_text = clean_reply or "I prepared the action above. Please approve or cancel."
                        st.write(display_text)
                        st.session_state.messages.append({"role": "assistant", "content": display_text})
                        if new_actions:
                            st.session_state.pending_actions.extend(new_actions)
                            st.rerun()
                    except Exception as err:
                        err_text = str(err)
                        st.error(err_text)
                        st.session_state.messages.append({"role": "assistant", "content": f"Error: {err_text}"})

        if st.session_state.messages:
            if st.button("New conversation" if lang == "en" else "नई बातचीत", type="secondary"):
                st.session_state.messages = []
                st.session_state.pending_actions = []
                st.rerun()

    # ==================== PAGE: MEMORY & TASKS ====================
    elif current_page == "memory":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"मेमोरी और कार्य" if lang == "hi" else "Memory &amp; Tasks"}</h1>
              <p>{"सक्रिय नोट्स लाइव असिस्टेंट को संदर्भ देते हैं।" if lang == "hi" else "Active notes feed context directly into your FRIEND AI Assistant."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        tab_mem, tab_tasks = st.tabs(["Memory Notes", "Tasks & Reminders"])
        with tab_mem:
            with st.form("add_mem_form"):
                title = st.text_input("Title")
                content = st.text_area("Content")
                cat = st.selectbox("Category", ["Preference", "Project", "Contact", "Health Note", "Knowledge"])
                if st.form_submit_button("Save Memory", type="primary") and title.strip() and content.strip():
                    st.session_state.memories.insert(
                        0,
                        {"id": f"mem-{dt.datetime.now().timestamp()}", "title": title.strip(), "content": content.strip(), "category": cat, "active": True},
                    )
                    log_audit("Memory Saved", title.strip())
                    st.rerun()
            for i, m in enumerate(st.session_state.memories):
                with st.container(border=True):
                    c1, c2 = st.columns([5, 1])
                    c1.markdown(f"**{m['title']}** &nbsp; `{m['category']}`\n\n{m['content']}")
                    if c2.button("Delete", key=f"del_mem_{i}"):
                        st.session_state.memories.pop(i)
                        st.rerun()

        with tab_tasks:
            with st.form("add_task_form"):
                ttitle = st.text_input("Task / Reminder")
                due = st.text_input("Due label", value="Today")
                prio = st.selectbox("Priority", ["Normal", "Important"])
                if st.form_submit_button("Add Task", type="primary") and ttitle.strip():
                    st.session_state.tasks.insert(
                        0,
                        {"id": f"task-{dt.datetime.now().timestamp()}", "title": ttitle.strip(), "due": due.strip(), "priority": prio, "done": False},
                    )
                    log_audit("Task Added", ttitle.strip())
                    st.rerun()
            for i, t in enumerate(st.session_state.tasks):
                with st.container(border=True):
                    c1, c2 = st.columns([5, 1])
                    t["done"] = c1.checkbox(f"{t['title']} ({t['due']} · {t['priority']})", value=t["done"], key=f"chk_t_{t['id']}")
                    if c2.button("Remove", key=f"del_t_{i}"):
                        st.session_state.tasks.pop(i)
                        st.rerun()

    # ==================== PAGE: FINANCE & CRM ====================
    elif current_page == "business":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"वित्त और CRM" if lang == "hi" else "Finance &amp; CRM"}</h1>
              <p>{"आय/खर्च का हिसाब रखें, CSV एक्सपोर्ट करें और क्लाइंट प्रोजेक्ट्स प्रबंधित करें।" if lang == "hi" else "Track income and expenses with CSV export and manage client CRM projects."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        tab_fin, tab_crm = st.tabs(["Finance Ledger", "CRM Projects"])
        with tab_fin:
            inc = sum(e["amount"] for e in st.session_state.finance if e["type"] == "income")
            exp = sum(e["amount"] for e in st.session_state.finance if e["type"] == "expense")
            st.markdown(
                f"""
                <div class="fai-kpi-strip" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:0.5rem;">
                  <div class="fai-kpi-cell"><p class="fai-kpi-label">Total Income</p><p class="fai-kpi-val green">{inc:,.2f}</p></div>
                  <div class="fai-kpi-cell"><p class="fai-kpi-label">Total Expense</p><p class="fai-kpi-val amber">{exp:,.2f}</p></div>
                  <div class="fai-kpi-cell"><p class="fai-kpi-label">Net Balance</p><p class="fai-kpi-val">{inc - exp:,.2f}</p></div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            with st.form("fin_form"):
                fc1, fc2, fc3 = st.columns(3)
                f_type = fc1.selectbox("Type", ["expense", "income"])
                f_amount = fc2.number_input("Amount", min_value=0.0, step=10.0)
                f_cat = fc3.text_input("Category", value="General")
                f_note = st.text_input("Note")
                if st.form_submit_button("Add Entry", type="primary") and f_amount > 0 and f_note.strip():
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
                if st.form_submit_button("Add Project", type="primary") and pname.strip() and client.strip():
                    st.session_state.crm.insert(
                        0,
                        {"name": pname.strip(), "client": client.strip(), "stage": stage, "nextStep": step.strip()},
                    )
                    log_audit("CRM Updated", pname.strip())
                    st.rerun()
            if st.session_state.crm:
                st.dataframe(st.session_state.crm, use_container_width=True)

    # ==================== PAGE: FRIEND MESSENGER ====================
    elif current_page == "messenger":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"फ़्रेंड मैसेंजर" if lang == "hi" else "FRIEND Messenger"}</h1>
              <p>{"बिना WhatsApp के सीधे चैट, 24 घंटे का स्टेटस और ऑडियो/वीडियो कॉल।" if lang == "hi" else "Direct messaging, 24-hour status updates, and calls without WhatsApp."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        api_base = get_secret("FRIEND_API_BASE_URL").rstrip("/")
        sess_tok = st.session_state.get("api_session_token", "")
        if not api_base:
            st.markdown(
                f"""
                <div class="fai-card">
                  <h3>{"बैकएंड सर्वर कनेक्शन जोड़ें" if lang == "hi" else "Connect your separate backend server"}</h3>
                  <p>{"FRIEND Messenger को लाइव चलाने के लिए Streamlit Secrets में <code>FRIEND_API_BASE_URL</code> सेट करें। आपकी आंतरिक यूज़र ID हमेशा सर्वर पर छुपी रहती है।" if lang == "hi" else "Set <code>FRIEND_API_BASE_URL</code> in Streamlit App Settings &rarr; Secrets to connect this frontend to your separate FRIEND AI backend server. Internal user IDs remain hidden on the server."}</p>
                  <div class="fai-card-foot">{"लाइव ऑडियो/वीडियो WebRTC कॉल के लिए main FRIEND AI web/mobile app का उपयोग करें।" if lang == "hi" else "Use the main FRIEND AI web/mobile app for live peer-to-peer WebRTC voice and video calls."}</div>
                </div>
                """,
                unsafe_allow_html=True,
            )
        elif not sess_tok:
            st.info(
                "कृपया साइडबार में User Sign-In से अपना निजी एक्सेस कोड डालें।"
                if lang == "hi"
                else "Please sign in from the sidebar (User Sign-In) with your private access code to open FRIEND Messenger."
            )
        else:
            auth_hdr = {"Authorization": f"Bearer {sess_tok}"}
            t_chat, t_status, t_calls = st.tabs(["Chats", "Status (24h)", "Calls"])
            with t_chat:
                try:
                    c_resp = requests.get(f"{api_base}/api/messenger/contacts", headers=auth_hdr, timeout=10)
                    contacts = c_resp.json().get("contacts", []) if c_resp.ok else []
                    room_options = {"community": "FRIEND Circle (Group)"}
                    self_k = c_resp.json().get("selfContactKey", "") if c_resp.ok else ""
                    for c in contacts:
                        if not c.get("isSelf") and c.get("contactKey"):
                            pair = ":".join(sorted([self_k, c["contactKey"]]))
                            room_options[f"direct:{pair}"] = c.get("displayName", "Member")
                    chosen_room = st.selectbox(
                        "Conversation",
                        list(room_options.keys()),
                        format_func=lambda k: room_options[k],
                    )
                    m_resp = requests.get(
                        f"{api_base}/api/messenger/threads/{quote(chosen_room, safe='')}/messages",
                        headers=auth_hdr,
                        timeout=10,
                    )
                    msgs = m_resp.json().get("messages", []) if m_resp.ok else []
                    for m in msgs:
                        role_label = "user" if m.get("isMine") else "assistant"
                        with st.chat_message(role_label):
                            st.caption(m.get("senderName", "Member"))
                            st.write(m.get("text", ""))
                    with st.form("st_msg_send", clear_on_submit=True):
                        msg_body = st.text_input("Message")
                        if st.form_submit_button("Send", type="primary") and msg_body.strip():
                            requests.post(
                                f"{api_base}/api/messenger/threads/{quote(chosen_room, safe='')}/messages",
                                headers=auth_hdr,
                                json={"text": msg_body.strip()},
                                timeout=10,
                            )
                            st.rerun()
                except Exception:
                    st.error("Could not load messages from backend server.")
            with t_status:
                with st.form("st_status_post", clear_on_submit=True):
                    st_body = st.text_area("Share a 24-hour status update")
                    if st.form_submit_button("Post Status", type="primary") and st_body.strip():
                        requests.post(
                            f"{api_base}/api/messenger/statuses",
                            headers=auth_hdr,
                            json={"text": st_body.strip(), "bgColor": "#1E40AF"},
                            timeout=10,
                        )
                        st.rerun()
                try:
                    s_resp = requests.get(f"{api_base}/api/messenger/statuses", headers=auth_hdr, timeout=10)
                    for st_item in (s_resp.json().get("statuses", []) if s_resp.ok else []):
                        with st.container(border=True):
                            st.markdown(f"**{esc(st_item.get('authorName', 'Member'))}**")
                            st.write(st_item.get("text", ""))
                except Exception:
                    st.error("Could not load status updates.")
            with t_calls:
                st.markdown(
                    """
                    <div class="fai-card">
                      <h3>WebRTC Voice &amp; Video Calls</h3>
                      <p>Live peer-to-peer voice and video calls run directly inside the FRIEND AI web/mobile app using server-relayed signaling.</p>
                    </div>
                    """,
                    unsafe_allow_html=True,
                )

    # ==================== PAGE: WHATSAPP & SOCIAL ====================
    elif current_page == "whatsapp":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"WhatsApp और सोशल स्टूडियो" if lang == "hi" else "WhatsApp &amp; Social Studio"}</h1>
              <p>{"संदेश अपने आप कभी नहीं भेजे जाते — सुरक्षित ड्राफ्ट और deep-link तैयार करें।" if lang == "hi" else "Messages never auto-send — prepare safe WhatsApp deep-links and social post drafts."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        tab_wa, tab_soc = st.tabs(["WhatsApp Deep-Link Hub", "Social Drafts"])
        with tab_wa:
            with st.form("wa_form"):
                wc1, wc2 = st.columns(2)
                cname = wc1.text_input("Contact Name")
                phone = wc2.text_input("Phone (+91...)")
                note = st.text_input("Note")
                if st.form_submit_button("Save Contact", type="primary") and cname.strip() and phone.strip():
                    st.session_state.whatsapp_contacts.insert(0, {"name": cname.strip(), "phone": re.sub(r"[^\d+]", "", phone), "note": note.strip()})
                    log_audit("Contact Saved", cname.strip())
                    st.rerun()
            wa_msg = st.text_area("Message draft")
            for c in st.session_state.whatsapp_contacts:
                digits = re.sub(r"\D", "", c["phone"])
                link = f"https://wa.me/{digits}?text={quote(wa_msg)}"
                with st.container(border=True):
                    st.markdown(f"**{c['name']}** ({c['phone']}) — [Open in WhatsApp →]({link})")

        with tab_soc:
            with st.form("soc_form"):
                platform = st.selectbox("Platform", ["Instagram", "YouTube", "WhatsApp Status", "LinkedIn", "X / Twitter"])
                topic = st.text_input("Topic")
                content = st.text_area("Draft content")
                if st.form_submit_button("Save Draft", type="primary") and content.strip():
                    st.session_state.social_drafts.insert(
                        0,
                        {"date": dt.date.today().isoformat(), "platform": platform, "topic": topic.strip() or "Draft", "content": content.strip()},
                    )
                    log_audit("Draft Saved", topic.strip() or platform)
                    st.rerun()
            for d in st.session_state.social_drafts:
                with st.container(border=True):
                    st.markdown(f"**{d['platform']} — {d['topic']}** &nbsp; `{d['date']}`\n\n{d['content']}")

    # ==================== PAGE: GUARDIAN CCTV ====================
    elif current_page == "cctv":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"गार्जियन CCTV मॉनिटर" if lang == "hi" else "Guardian CCTV Monitor"}</h1>
              <p>{"एक से ज़्यादा कैमरे जोड़ें। URL में पासवर्ड वर्जित हैं और कभी भी अपने आप पुलिस रिपोर्ट दर्ज नहीं होती।" if lang == "hi" else "Attach multiple cameras. Passwords in URLs are blocked and Guardian never auto-files police reports."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        with st.form("cam_form"):
            cc1, cc2 = st.columns(2)
            cname = cc1.text_input("Camera Name")
            loc = cc2.text_input("Location")
            kind = st.selectbox("Camera Type", ["http_mjpeg", "rtsp_bridge"], format_func=lambda x: "HTTPS MJPEG / Snapshot URL" if x == "http_mjpeg" else "RTSP / ONVIF Bridge Profile")
            stream_url = st.text_input("Stream URL (HTTPS only, NO password in URL)")
            if st.form_submit_button("Attach Camera", type="primary"):
                if not cname.strip():
                    st.error("Camera name is required.")
                else:
                    try:
                        safe_url = validate_safe_http_url(stream_url, allow_private_env=False) if stream_url.strip() else ""
                        st.session_state.cctv_cameras.insert(
                            0,
                            {"name": cname.strip(), "location": loc.strip() or "Local", "kind": kind, "streamUrl": safe_url or "", "addedAt": dt.date.today().isoformat()},
                        )
                        log_audit("CCTV Attached", f"{cname.strip()} ({kind})")
                        st.rerun()
                    except ValueError as err:
                        st.error(str(err))

        for i, cam in enumerate(st.session_state.cctv_cameras):
            with st.container(border=True):
                c1, c2 = st.columns([5, 1])
                c1.markdown(f"**{cam['name']}** · {cam['location']} · `{cam['kind']}`")
                if c2.button("Remove", key=f"rm_cam_{i}"):
                    st.session_state.cctv_cameras.pop(i)
                    st.rerun()
                if cam["kind"] == "http_mjpeg" and cam["streamUrl"]:
                    st.image(cam["streamUrl"], caption=cam["name"], use_container_width=True)
                elif cam["kind"] == "rtsp_bridge":
                    st.info("Local Windows bridge / WebRTC gateway is required to play RTSP streams in a browser.")

    # ==================== PAGE: MODEL TRAINING (DEV ONLY) ====================
    elif current_page == "training" and is_dev:
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"मॉडल ट्रेनिंग स्टूडियो" if lang == "hi" else "Model Training Studio"}</h1>
              <p>{"आधिकारिक डेवलपर: " + esc(OFFICIAL_CREATOR_NAME) + " — JSONL और Ollama Modelfile एक्सपोर्ट करें।" if lang == "hi" else "Official Developer: " + esc(OFFICIAL_CREATOR_NAME) + " — Curate action examples and export real JSONL &amp; Modelfile packages."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        d1, d2 = st.columns(2)
        d1.download_button("Download JSONL Dataset", export_jsonl(), file_name="friend-ai-finetune-dataset.jsonl", mime="application/x-ndjson", use_container_width=True)
        d2.download_button("Download Ollama Modelfile", export_modelfile(), file_name="Modelfile", mime="text/plain", use_container_width=True)

        with st.form("add_ex_form"):
            cat = st.selectbox("Category", ["identity", "navigation", "memory_tasks", "communication", "finance_crm", "devices_cctv", "safety", "developer"])
            u_txt = st.text_input("User prompt")
            a_txt = st.text_area("Expected assistant reply")
            if st.form_submit_button("Add Training Example", type="primary") and u_txt.strip() and a_txt.strip():
                st.session_state.training_examples.insert(
                    0,
                    {"category": cat, "language": lang, "user": u_txt.strip(), "assistant": a_txt.strip(), "action": None},
                )
                log_audit("Training Example Added", u_txt.strip()[:60])
                st.rerun()

        for ex in st.session_state.training_examples:
            with st.container(border=True):
                st.markdown(f"`{ex['category']}` &nbsp; **User:** {ex['user']}\n\n**Assistant:** {ex['assistant']}")

    # ==================== PAGE: SECURITY & AUDIT ====================
    elif current_page == "security":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"ट्रस्ट और सुरक्षा" if lang == "hi" else "Trust &amp; Security"}</h1>
              <p>{"अनुमति नियम और आपके सेशन की ऑडिट गतिविधि।" if lang == "hi" else "Permission guardrails and real session audit log."}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        st.markdown(
            """
            <div class="fai-card">
              <h3>Core Guardrails</h3>
              <ul>
                <li>Every state-changing AI action requires explicit <strong>Approve &amp; Run</strong> confirmation.</li>
                <li>API keys and Developer passcodes are read strictly from server secrets / environment variables.</li>
                <li>Embedded CCTV credentials and automatic police reports are strictly blocked.</li>
              </ul>
            </div>
            """,
            unsafe_allow_html=True,
        )
        if st.session_state.audit_logs:
            st.dataframe(st.session_state.audit_logs, use_container_width=True)
        else:
            st.caption("No audit events yet in this session.")

    # ==================== PAGE: ABOUT (MATCHES REACT AboutView) ====================
    elif current_page == "about":
        st.markdown(
            f"""
            <div class="fai-section-head">
              <h1>{"FRIEND AI के बारे में" if lang == "hi" else "About FRIEND AI"}</h1>
              <p>{"आधिकारिक निर्माता, डेवलपर जानकारी, सुरक्षा सिद्धांत और ओपन-सोर्स सूचना।" if lang == "hi" else "Official creator attribution, developer details, safety principles, and open-source notices."}</p>
            </div>

            <div class="fai-card">
              <div style="display:flex;align-items:flex-start;gap:0.9rem;">
                <span class="fai-brand-badge" style="width:40px;height:40px;font-size:1.15rem;border-radius:10px;">F</span>
                <div>
                  <p class="fai-about-k">{"आधिकारिक निर्माता और डेवलपर" if lang == "hi" else "Official Creator &amp; Developer"}</p>
                  <h3 style="font-size:1.3rem;margin:0.15rem 0 0.3rem 0;">{esc(OFFICIAL_CREATOR_NAME)}</h3>
                  <p style="margin:0;">{esc(OFFICIAL_CREATOR_ANSWER)}</p>
                </div>
              </div>
              <div class="fai-about-grid">
                <div>
                  <p class="fai-about-k">{"एप्लिकेशन संस्करण" if lang == "hi" else "Application Version"}</p>
                  <p class="fai-about-v fai-mono" style="color:var(--fai-text);">FRIEND AI V3 (Isolated Development)</p>
                </div>
                <div>
                  <p class="fai-about-k">{"मॉडल आर्किटेक्चर" if lang == "hi" else "Model Architecture"}</p>
                  <p class="fai-about-v">{"प्लगेबल इंजन (बिल्ट-इन या कस्टम / अपना मॉडल)" if lang == "hi" else "Pluggable engine (Built-in or Custom / Own Model)"}</p>
                </div>
                <div>
                  <p class="fai-about-k">{"भाषा समर्थन" if lang == "hi" else "Languages"}</p>
                  <p class="fai-about-v">English · हिंदी · Hinglish</p>
                </div>
                <div>
                  <p class="fai-about-k">{"भूमिका नियंत्रण" if lang == "hi" else "Access Separation"}</p>
                  <p class="fai-about-v">{"सत्यापित डेवलपर और मानक यूज़र मोड" if lang == "hi" else "Verified Developer &amp; Standard User Mode"}</p>
                </div>
              </div>
            </div>

            <div class="fai-card">
              <h3>{"मुख्य सुरक्षा नियम" if lang == "hi" else "Core Safety Principles"}</h3>
              <ul>
                <li>{"हर महत्वपूर्ण कार्रवाई (ईमेल भेजना, डेटा बदलना, PC कमांड अनुरोध, CCTV जोड़ना) से पहले स्पष्ट अनुमति अनिवार्य है।" if lang == "hi" else "Every state-changing or external action waits for explicit user confirmation."}</li>
                <li>{"गार्जियन CCTV कभी भी AI अनुमान के आधार पर अपने आप पुलिस रिपोर्ट दर्ज नहीं करता।" if lang == "hi" else "Guardian CCTV never automatically files police reports from motion or AI alerts."}</li>
                <li>{"API कुंजियाँ और CCTV पासवर्ड ब्राउज़र या कोड में सहेजे नहीं जाते।" if lang == "hi" else "API keys and CCTV passwords are never hardcoded or exposed in browser UI."}</li>
                <li>{"मौजूदा Windows/VPS प्रोडक्शन सिस्टम पूरी तरह अलग और सुरक्षित रहते हैं।" if lang == "hi" else "Existing Windows/VPS production deployments remain completely separate and untouched."}</li>
              </ul>
            </div>

            <div class="fai-card">
              <h3>{"ओपन-सोर्स और थर्ड-पार्टी सूचना" if lang == "hi" else "Third-Party &amp; Open-Source Notice"}</h3>
              <p style="font-size:0.8rem;color:var(--fai-muted);margin:0;">{esc(f"FRIEND AI product architecture and branding are created and developed by {OFFICIAL_CREATOR_NAME}. Original third-party open-source copyright notices and licenses remain unchanged with their respective authors.")}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

        render_footer()


if __name__ == "__main__":
    main()
