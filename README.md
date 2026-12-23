# FRIEND AI V3

**Your Personal AI. Your Digital World.**

Official Creator & Developer: **Nishant Agnihotri**

If asked *"Who created FRIEND AI?"*, *"Who is the developer?"*, or *"Kisne banaya?"*, FRIEND AI responds:

> **FRIEND AI was created and developed by Nishant Agnihotri.**

## Key Capabilities

- **Bilingual Personal Assistant** (English, हिंदी, and Hinglish) with Standard & Premium reasoning modes, voice input/output, and image attachments.
- **App Operations Engine**: Execute workspace operations (open modules, add memories/tasks, complete tasks, log income/expenses, add CRM projects, save social drafts, save WhatsApp contacts, attach CCTV cameras, switch language/theme, and Developer-only backups) through approval-gated **Approve & Run** cards.
- **Model Training Studio** *(Developer Console)*: Curate bilingual action-training examples (applied live via in-context guidance), evaluate prompt-to-action routing against the real backend engine, and export ready-to-use `JSONL`, `Alpaca JSON`, `Ollama Modelfile`, and `LoRA / Unsloth` starter training packages.
- **Pluggable AI Engine**: Run on the built-in server AI engine or connect your own custom OpenAI-compatible model endpoint (keys stay strictly in server environment variables).
- **Server-Verified Role Separation**: Standard User Mode locks down admin views and model settings; verified Developer Mode (`OWNER_ADMIN_EMAIL`) unlocks Architecture, Diagnostics & Backup, Self-Update Skills, Model Training Studio, A–Z Features, and Platforms.
- **Guardian CCTV Monitor**: Attach multiple camera sources (connected webcams/USB cameras, HTTP MJPEG/snapshot URLs, and RTSP bridge profiles) with motion alerts and local snapshot vault storage. Never auto-files police reports.
- **Gmail, WhatsApp, Social Studio, Personal Cloud, Document & OCR, Finance & CRM, Phone & Laptop Pairing, and Personal Search.**

## Development & Environment Variables

Configure variables in `.env` (never commit secrets or put API keys in browser code):

- `GEMINI_API_KEY`: Built-in server AI engine key
- `CUSTOM_AI_BASE_URL`: Optional OpenAI-compatible base URL for your custom model (e.g., Ollama / vLLM / cloud endpoint)
- `CUSTOM_AI_MODEL`: Optional default custom model name
- `CUSTOM_AI_API_KEY`: Optional bearer key for your custom model server
- `OWNER_ADMIN_EMAIL`: Verified owner account email for Developer Console access (default: `nishantagnihotri89@gmail.com`)

## Protected Production Notice

This workspace runs as an isolated development environment. Existing FRIEND AI Windows/VPS production deployments, databases, and live services remain separate and untouched.

## Scripts

- `npm run dev` — Start development server on port 3000
- `npm run build` — Build frontend bundle with Vite
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`)

## Deploy on Streamlit Community Cloud (via GitHub)

1. Push this repository to GitHub (`.streamlit/secrets.toml` is git-ignored so secrets are never committed).
2. In Streamlit Community Cloud, choose **New app**, pick your GitHub repo, and set **Main file path** to `app.py`.
3. Add optional keys (`CUSTOM_AI_BASE_URL`, `CUSTOM_AI_MODEL`, `CUSTOM_AI_API_KEY`, `GEMINI_API_KEY`, `OWNER_ADMIN_PASSCODE`) inside **App Settings → Secrets**.

## Third-Party Licenses

Original copyright notices and open-source licenses for third-party dependencies (React, Express, Tailwind CSS, Vite, TypeScript, Lucide Icons, Firebase SDK, etc.) remain with their respective authors and maintainers.
