---
name: maxplus
description: Inspect MaxPlus AI (api.maxplus-ai.cc) API keys, credit balance, per-key usage history, available models, and test reasoning_effort behavior using the bundled .env and CLI script. Use when debugging MaxPlus requests, checking recent model/token usage, or testing reasoning_effort levels.
---

# MaxPlus AI Inspection & Testing

This global skill manages and inspects **MaxPlus AI** (`https://api.maxplus-ai.cc`) using credentials stored in its local `.env` file (`C:\Users\ADMIN\.gemini\config\skills\maxplus\.env`).

## Credential Boundary (Important)

MaxPlus uses **two separate key types**:

1. **Management Token (`MAXPLUS_MANAGEMENT_KEY=ccmk-...`)**
   - Allowed on `/v1/api-keys` and `/v1/api-keys/{id}/usage`.
   - Cannot call `/v1/models`, `/v1/me`, `/v1/usage`, or `/v1/chat/completions`.
2. **Inference API Key (`MAXPLUS_API_KEY=ccsk-...`)**
   - Allowed on `/v1/me`, `/v1/usage`, `/v1/models`, `/v1/chat/completions`, `/v1/responses`, `/v1/messages`.
   - Cannot manage keys via `/v1/api-keys`.

Never print or copy raw `ccmk-` or `ccsk-` secrets into repository source files or docs.

## Configuration

Edit `C:\Users\ADMIN\.gemini\config\skills\maxplus\.env`:

```dotenv
MAXPLUS_BASE_URL=https://api.maxplus-ai.cc
MAXPLUS_MANAGEMENT_KEY=ccmk-...
MAXPLUS_INFERENCE_BASE_URL=https://api.maxplus-ai.cc/gpt-emergency/v1
MAXPLUS_API_KEY=ccsk-...   # required for me / account-usage / models / test-effort

# Optional named profiles (selected with --profile <name>)
MAXPLUS_GEMINI_BASE_URL=https://api.maxplus-ai.cc/gemini-pro/v1
MAXPLUS_GEMINI_API_KEY=ccsk-...
MAXPLUS_GEMINI_MODEL=gemini-3.8-flash
```

## CLI Commands

Run with Node.js (zero external dependencies):

```powershell
# 1. List all API keys and pools (uses MAXPLUS_MANAGEMENT_KEY)
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs keys

# 2. Inspect recent usage entries for a key by name or 24-hex ID (uses MAXPLUS_MANAGEMENT_KEY)
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs usage GPT --limit 10
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs usage 99c837750b54cd39161bd076 --limit 20 --json

# 3. Check account credits & key quota (requires MAXPLUS_API_KEY=ccsk-... or --profile <name>)
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs me
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs me --profile gemini

# 4. Check aggregated account usage (requires MAXPLUS_API_KEY=ccsk-... or --profile <name>)
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs account-usage --period 7d

# 5. List models bound to the ccsk- key or channel (supports --profile <name>)
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs models
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs models --profile gemini

# 6. Test reasoning_effort / thinkingLevel across levels
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs test-effort gpt-6-luna --efforts low,medium,high,xhigh,max
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs test-effort gemini-3.8-flash --profile gemini --efforts low,medium,high
node C:\Users\ADMIN\.gemini\config\skills\maxplus\scripts\maxplus.mjs test-effort gemini-3.8-flash --profile gemini --api gemini-native --efforts low,medium,high
```

## Gemini Pro (`gemini-3.8-flash`) Usage & Effort Guide

The `gemini-pro` channel (`https://api.maxplus-ai.cc/gemini-pro`) supports both OpenAI-compatible and Gemini-native endpoints:

1. **OpenAI-compatible (`POST /gemini-pro/v1/chat/completions`)**
   - Header: `Authorization: Bearer $MAXPLUS_GEMINI_API_KEY`
   - Body: `{ "model": "gemini-3.8-flash", "messages": [...], "reasoning_effort": "low" | "medium" | "high" }`
   - Returns `choices[0].message.reasoning_content` and `usage.completion_tokens_details.reasoning_tokens`.
2. **Gemini Native (`POST /gemini-pro/v1beta/models/gemini-3.8-flash:generateContent`)**
   - Header: `x-goog-api-key: $MAXPLUS_GEMINI_API_KEY`
   - Body: `{ "contents": [...], "generationConfig": { "thinkingConfig": { "thinkingLevel": "LOW" | "MEDIUM" | "HIGH", "includeThoughts": true } } }`
   - Returns thought parts (`part.thought === true`) and `usageMetadata.thoughtsTokenCount`.

## How to Verify `reasoning_effort`

MaxPlus `/v1/api-keys/{id}/usage` intentionally omits raw request payloads (it records `model`, `input_tokens`, `output_tokens`, `cache_creation_tokens`, `cache_read_tokens`, `charged_cost`, `created_at`). To verify effort end-to-end:

1. **Client-side payload check**: Open Browser DevTools → Network → inspect `POST /api/ai-proxy/request` → check `body.reasoning_effort` matches the selected level (`low`..`max`, omitted when `auto`).
2. **Server-side effect check**: Send a reasoning-heavy prompt across `low` vs `high`/`max` and inspect `usage <key>` (or `test-effort` output) — higher effort produces significantly more `output_tokens` / `reasoning_tokens` and higher `charged_cost` when the prompt requires multi-step reasoning.
3. **API latency tip**: Avoid passing `--start` on high-volume keys in `usage` unless needed; fetching newest-first with `--limit N` responds in under 1 second.
