#!/usr/bin/env node
import dns from 'node:dns'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

dns.setDefaultResultOrder('ipv4first')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ENV_PATH = path.resolve(__dirname, '../.env')

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const raw = fs.readFileSync(filePath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx <= 0) continue
    const key = trimmed.slice(0, eqIdx).trim()
    let val = trimmed.slice(eqIdx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvFile(ENV_PATH)

const BASE_URL = (process.env.MAXPLUS_BASE_URL || 'https://api.maxplus-ai.cc').replace(/\/+$/, '')
const INFERENCE_BASE_URL = (process.env.MAXPLUS_INFERENCE_BASE_URL || `${BASE_URL}/v1`).replace(/\/+$/, '')
const MANAGEMENT_KEY = (process.env.MAXPLUS_MANAGEMENT_KEY || '').trim()
const API_KEY = (process.env.MAXPLUS_API_KEY || '').trim()

function maskSecret(str) {
  return String(str || '').replace(/\b(ccmk|ccsk)-[A-Za-z0-9_-]{6,}/g, (_, p) => `${p}-***`)
}

function parseArgs(argv) {
  const positional = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      const eq = key.indexOf('=')
      if (eq !== -1) {
        flags[key.slice(0, eq)] = key.slice(eq + 1)
      } else {
        const next = argv[i + 1]
        if (next && !next.startsWith('--')) {
          flags[key] = next
          i += 1
        } else {
          flags[key] = true
        }
      }
    } else {
      positional.push(arg)
    }
  }
  return { positional, flags }
}

function requireKey(kind) {
  if (kind === 'management') {
    if (!MANAGEMENT_KEY) {
      console.error(`Missing MAXPLUS_MANAGEMENT_KEY (ccmk-...) in ${ENV_PATH} or environment.`)
      process.exit(1)
    }
    return MANAGEMENT_KEY
  }
  if (!API_KEY) {
    console.error(
      `Missing MAXPLUS_API_KEY (ccsk-...) in ${ENV_PATH} or environment. Management keys (ccmk-...) cannot call inference/account endpoints.`
    )
    process.exit(1)
  }
  return API_KEY
}

function resolveProfile(flags) {
  const rawProfile = typeof flags.profile === 'string' ? flags.profile.trim() : ''
  if (!rawProfile) {
    return {
      profile: null,
      token: requireKey('api'),
      inferenceBaseUrl: INFERENCE_BASE_URL,
      defaultModel: (process.env.MAXPLUS_MODEL || '').trim(),
    }
  }
  const prefix = `MAXPLUS_${rawProfile.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`
  const token = (process.env[`${prefix}_API_KEY`] || '').trim()
  if (!token) {
    console.error(
      `Missing ${prefix}_API_KEY (ccsk-...) in ${ENV_PATH} or environment for --profile ${rawProfile}.`
    )
    process.exit(1)
  }
  const baseUrlRaw = (process.env[`${prefix}_BASE_URL`] || `${BASE_URL}/v1`).trim().replace(/\/+$/, '')
  const defaultModel = (process.env[`${prefix}_MODEL`] || '').trim()
  return {
    profile: rawProfile,
    token,
    inferenceBaseUrl: baseUrlRaw,
    defaultModel,
  }
}

async function apiRequest(
  endpointOrUrl,
  { token, authType = 'bearer', method = 'GET', body, timeoutMs = 25000 } = {}
) {
  const url = /^https?:\/\//i.test(endpointOrUrl) ? endpointOrUrl : `${BASE_URL}${endpointOrUrl}`
  const headers = {}
  if (token) {
    if (authType === 'x-goog-api-key') {
      headers['x-goog-api-key'] = token
    } else {
      headers.Authorization = `Bearer ${token}`
    }
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const t0 = Date.now()
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  })
  const elapsedMs = Date.now() - t0
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: res.status, ok: res.ok, elapsedMs, json, text }
}

function printHttpError(endpointPath, res) {
  const detail = res.json ? JSON.stringify(res.json, null, 2) : res.text.slice(0, 500)
  console.error(`HTTP ${res.status} on ${endpointPath} (${res.elapsedMs}ms):\n${maskSecret(detail)}`)
  process.exit(1)
}

async function fetchAllKeys(token) {
  const res = await apiRequest('/v1/api-keys?limit=100', { token })
  if (!res.ok) printHttpError('/v1/api-keys', res)
  return res.json?.data?.keys || []
}

async function resolveKeyId(idOrName, token) {
  if (/^[a-f0-9]{24}$/i.test(idOrName)) return idOrName
  const keys = await fetchAllKeys(token)
  const q = idOrName.toLowerCase()
  const exact = keys.find((k) => (k.name || '').toLowerCase() === q)
  if (exact) return exact.id
  const partial = keys.filter(
    (k) => (k.name || '').toLowerCase().includes(q) || (k.pool || '').toLowerCase().includes(q)
  )
  if (partial.length === 1) return partial[0].id
  if (partial.length > 1) {
    console.error(
      `Ambiguous key selector "${idOrName}". Matches: ${partial.map((k) => `${k.name} (${k.id})`).join(', ')}`
    )
    process.exit(1)
  }
  console.error(`No API key matched "${idOrName}". Run "keys" to list available keys.`)
  process.exit(1)
}

function formatNum(n, digits = 4) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '-'
  return Number(n).toFixed(digits)
}

async function cmdKeys(flags) {
  const token = requireKey('management')
  const keys = await fetchAllKeys(token)
  if (flags.json) {
    console.log(JSON.stringify(keys, null, 2))
    return
  }
  if (keys.length === 0) {
    console.log('No API keys found.')
    return
  }
  console.table(
    keys.map((k) => ({
      id: k.id,
      name: k.name,
      pool: k.pool,
      preview: k.key_preview,
      used_usd: Number((k.used_usd || 0).toFixed(4)),
      limit: k.limit_usd ?? 'unlimited',
      active: k.active,
    }))
  )
}

async function cmdUsage(target, flags) {
  if (!target) {
    console.error('Usage: maxplus.mjs usage <key-id-or-name> [--limit N] [--start ISO] [--end ISO] [--json]')
    process.exit(1)
  }
  const token = requireKey('management')
  const keyId = await resolveKeyId(target, token)
  const params = new URLSearchParams()
  const limit = Math.min(100, Math.max(1, Number(flags.limit || 20)))
  params.set('limit', String(limit))
  if (typeof flags.start === 'string' && flags.start) params.set('start', flags.start)
  if (typeof flags.end === 'string' && flags.end) params.set('end', flags.end)

  const endpoint = `/v1/api-keys/${keyId}/usage?${params.toString()}`
  const res = await apiRequest(endpoint, { token, timeoutMs: 30000 })
  if (!res.ok) printHttpError(endpoint, res)
  const data = res.json?.data
  if (flags.json) {
    console.log(JSON.stringify(data, null, 2))
    return
  }

  const k = data?.key || {}
  const totals = data?.retained_totals || {}
  console.log(
    `Key: ${k.name || '-'} (${k.id}) | pool=${k.pool || '-'} | preview=${k.key_preview || '-'} | lifetime_cost=$${formatNum(data?.lifetime_charged_cost)}`
  )
  console.log(
    `Retained Totals: requests=${totals.request_count ?? '-'} | input=${totals.input_tokens ?? '-'} | output=${totals.output_tokens ?? '-'} | cache_read=${totals.cache_read_tokens ?? '-'}`
  )
  const entries = data?.entries || []
  if (entries.length === 0) {
    console.log('No retained usage entries found.')
    return
  }
  console.table(
    entries.map((e) => ({
      time: e.created_at,
      model: e.model,
      input: e.input_tokens,
      output: e.output_tokens,
      cache_write: e.cache_creation_tokens,
      cache_read: e.cache_read_tokens,
      cost_usd: Number((e.charged_cost || 0).toFixed(6)),
    }))
  )
}

async function cmdMe(flags) {
  const { token } = resolveProfile(flags)
  const res = await apiRequest('/v1/me', { token })
  if (!res.ok) printHttpError('/v1/me', res)
  if (flags.json) {
    console.log(JSON.stringify(res.json, null, 2))
    return
  }
  console.log(JSON.stringify(res.json, null, 2))
}

async function cmdAccountUsage(flags) {
  const { token } = resolveProfile(flags)
  const period = typeof flags.period === 'string' ? flags.period : '7d'
  const endpoint = `/v1/usage?period=${encodeURIComponent(period)}`
  const res = await apiRequest(endpoint, { token })
  if (!res.ok) printHttpError(endpoint, res)
  console.log(JSON.stringify(res.json, null, 2))
}

async function cmdModels(flags) {
  const { token, inferenceBaseUrl } = resolveProfile(flags)
  const channel = typeof flags.channel === 'string' ? flags.channel.replace(/^\/+|\/+$/g, '') : ''
  const targetUrl = channel ? `${BASE_URL}/${channel}/v1/models` : `${inferenceBaseUrl}/models`
  const res = await apiRequest(targetUrl, { token })
  if (!res.ok) printHttpError(targetUrl, res)
  if (flags.json) {
    console.log(JSON.stringify(res.json, null, 2))
    return
  }
  const list = res.json?.data || []
  console.table(
    list.map((m) => ({
      id: m.id,
      display_name: m.display_name || m.name || '',
      type: m.type || m.object || '',
    }))
  )
}

async function cmdTestEffort(modelArg, flags) {
  const { token, inferenceBaseUrl, defaultModel } = resolveProfile(flags)
  const model = modelArg || defaultModel
  if (!model) {
    console.error(
      'Usage: maxplus.mjs test-effort <model> [--profile name] [--api openai|gemini-native] [--efforts auto,low,medium,high,xhigh,max] [--prompt "..."] [--channel prefix]'
    )
    process.exit(1)
  }
  const apiMode = typeof flags.api === 'string' ? flags.api.trim().toLowerCase() : 'openai'
  if (apiMode !== 'openai' && apiMode !== 'gemini-native') {
    console.error(`Unsupported --api "${flags.api}". Use "openai" or "gemini-native".`)
    process.exit(1)
  }
  const efforts = String(flags.efforts || 'low,medium,high,xhigh,max')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const prompt =
    typeof flags.prompt === 'string'
      ? flags.prompt
      : 'Solve carefully: how many integers between 100 and 999 have digits summing to 14? Reply briefly with the final number.'
  const channel = typeof flags.channel === 'string' ? flags.channel.replace(/^\/+|\/+$/g, '') : ''
  const effectiveV1Base = channel ? `${BASE_URL}/${channel}/v1` : inferenceBaseUrl
  const v1betaBase = effectiveV1Base.endsWith('/v1')
    ? `${effectiveV1Base.slice(0, -3)}/v1beta`
    : `${effectiveV1Base.replace(/\/v1beta$/, '')}/v1beta`
  const targetUrl =
    apiMode === 'gemini-native'
      ? `${v1betaBase}/models/${encodeURIComponent(model)}:generateContent`
      : `${effectiveV1Base}/chat/completions`

  const rows = []
  for (const effort of efforts) {
    if (apiMode === 'gemini-native') {
      const payload = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }
      if (effort !== 'auto') {
        payload.generationConfig = {
          thinkingConfig: {
            thinkingLevel: effort.toUpperCase(),
            includeThoughts: true,
          },
        }
      }
      const res = await apiRequest(targetUrl, {
        token,
        authType: 'x-goog-api-key',
        method: 'POST',
        body: payload,
        timeoutMs: 120000,
      })
      const parts = res.json?.candidates?.[0]?.content?.parts || []
      const usage = res.json?.usageMetadata || {}
      const thoughts = parts
        .filter((p) => p.thought)
        .map((p) => p.text || '')
        .join('')
      const answer = parts
        .filter((p) => !p.thought)
        .map((p) => p.text || '')
        .join('')
      const candTok = usage.candidatesTokenCount ?? null
      const thoughtTok = usage.thoughtsTokenCount ?? null
      const compTok =
        typeof candTok === 'number' || typeof thoughtTok === 'number'
          ? (candTok || 0) + (thoughtTok || 0)
          : '-'
      rows.push({
        model,
        effort,
        status: res.status,
        ms: res.elapsedMs,
        prompt_tok: usage.promptTokenCount ?? '-',
        comp_tok: compTok,
        reason_tok: thoughtTok ?? '-',
        has_reasoning: Boolean(thoughts),
        preview: (res.ok ? answer : maskSecret(res.text)).slice(0, 80).replace(/\s+/g, ' '),
      })
    } else {
      const payload = {
        model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
      }
      if (effort !== 'auto') {
        payload.reasoning_effort = effort
      }
      const res = await apiRequest(targetUrl, {
        token,
        method: 'POST',
        body: payload,
        timeoutMs: 120000,
      })
      const choice = res.json?.choices?.[0]?.message || {}
      const usage = res.json?.usage || {}
      const reasoningTokens =
        usage?.completion_tokens_details?.reasoning_tokens ?? usage?.reasoning_tokens ?? null
      const reasoningText = choice.reasoning_content || choice.reasoning || ''
      rows.push({
        model,
        effort,
        status: res.status,
        ms: res.elapsedMs,
        prompt_tok: usage.prompt_tokens ?? '-',
        comp_tok: usage.completion_tokens ?? '-',
        reason_tok: reasoningTokens ?? '-',
        has_reasoning: Boolean(reasoningText),
        preview: (res.ok ? choice.content || '' : maskSecret(res.text)).slice(0, 80).replace(/\s+/g, ' '),
      })
    }
  }
  console.table(rows)
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2))
  const cmd = positional[0]
  switch (cmd) {
    case 'keys':
      await cmdKeys(flags)
      break
    case 'usage':
      await cmdUsage(positional[1], flags)
      break
    case 'me':
      await cmdMe(flags)
      break
    case 'account-usage':
      await cmdAccountUsage(flags)
      break
    case 'models':
      await cmdModels(flags)
      break
    case 'test-effort':
      await cmdTestEffort(positional[1], flags)
      break
    default:
      console.log(`MaxPlus AI Helper CLI (base: ${BASE_URL})
Commands:
  keys                                                  List API keys (uses MAXPLUS_MANAGEMENT_KEY)
  usage <id-or-name> [--limit N] [--json]               Inspect per-key usage history (uses MAXPLUS_MANAGEMENT_KEY)
  me [--profile <name>] [--json]                        Show credit & key info (uses MAXPLUS_API_KEY)
  account-usage [--profile <name>] [--period 1d|7d]     Show account usage totals (uses MAXPLUS_API_KEY)
  models [--profile <name>] [--channel <prefix>]        List models for key/channel (uses MAXPLUS_API_KEY)
  test-effort [model] [--profile <name>] [--api openai|gemini-native] [--efforts low,medium,high] [--prompt "..."]
                                                        Test reasoning_effort / thinkingLevel on inference endpoint`)
      if (cmd && cmd !== 'help' && cmd !== '--help') process.exit(1)
  }
}

main().catch((err) => {
  console.error(maskSecret(err instanceof Error ? err.message : String(err)))
  process.exit(1)
})
