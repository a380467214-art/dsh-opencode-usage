/**
 * dsh-opencode-usage — host half. Queries the opencode gateway `GET /usage`
 * endpoint (curl via the subprocess service, because the web fetch seam cannot
 * send an Authorization header), reads the key from ~/.dsh/.credentials.yaml,
 * and serves /api/opencode-usage to the browser half. Loopback-only.
 */
import { promises as fs } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

/** Stable cordis plugin name. */
export const name = 'dsh-opencode-usage'

/** Services required before the route can mount. */
export const inject = ['webServer', 'subprocess']

/** opencode gateway usage endpoint. */
const USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'

/** Credential file path. */
const CRED_PATH = join(homedir(), '.dsh', '.credentials.yaml')

/** Read OPENCODE_API_KEY from ~/.dsh/.credentials.yaml (returns '' on any failure). */
async function readKey() {
  try {
    const text = await fs.readFile(CRED_PATH, 'utf8')
    const line = text.split('\n').find((l) => l.startsWith('OPENCODE_API_KEY:'))
    return line ? line.split(':').slice(1).join(':').trim() : ''
  } catch {
    return ''
  }
}

/** Loopback-only trust fence (key must never leave the machine). */
function isLoopbackRequest(request) {
  const address = request.socket && request.socket.remoteAddress
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const host = request.headers && request.headers.host
  if (typeof host !== 'string') return false
  let hostUrl
  try { hostUrl = new URL(`http://${host}`) } catch { return false }
  if (hostUrl.hostname !== '127.0.0.1' && hostUrl.hostname !== 'localhost' && hostUrl.hostname !== '[::1]') return false
  return true
}

/** One JSON response. */
function writeJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'referrer-policy': 'no-referrer' })
  res.end(payload)
}

/** Fetch opencode /usage through curl + subprocess. */
async function fetchUsage(ctx) {
  const sub = ctx.subprocess
  let exe
  try {
    exe = await sub.resolveExecutable('curl.exe')
  } catch (e) {
    return { ok: false, error: 'curl-unavailable', message: String((e && e.message) || e) }
  }
  const apiKey = await readKey()
  if (!apiKey) return { ok: false, error: 'no-key', message: '未配置 OPENCODE_API_KEY' }

  let handle
  try {
    handle = sub.spawn({
      argv: [
        exe, '-sS', '-m', '20', '--http1.1', '--retry', '3', '--retry-delay', '1', '--retry-all-errors',
        '-H', 'Authorization: Bearer ' + apiKey,
        '-H', 'Accept: application/json',
        '-w', '\n%{http_code}',
        USAGE_URL,
      ],
      cwd: tmpdir(),
      stdio: {
        stdin: 'ignore',
        stdout: { maxBytes: 16384, spill: { maxBytes: 262144 } },
        stderr: { maxBytes: 4096 },
      },
      graceMs: 5000,
    })
  } catch (e) {
    return { ok: false, error: 'spawn-failed', message: String((e && e.message) || e) }
  }

  let outcome
  try {
    outcome = await handle.done
  } catch (e) {
    return { ok: false, error: 'spawn-failed', message: String((e && e.message) || e) }
  }

  const out = handle.collected.stdout ? handle.collected.stdout.readFrom(0) : null
  const err = handle.collected.stderr ? handle.collected.stderr.readFrom(0) : null
  const body = (out && out.text) || ''
  const errText = (err && err.text) || ''

  if (outcome.exitCode !== 0) {
    return { ok: false, error: 'network', message: 'curl 退出码 ' + outcome.exitCode + (errText ? '：' + errText.slice(0, 300) : '') }
  }

  let statusCode = 0
  let jsonText = body
  const nl = body.lastIndexOf('\n')
  if (nl >= 0) {
    const tail = body.slice(nl + 1).trim()
    if (/^\d{3}$/.test(tail)) {
      statusCode = Number(tail)
      jsonText = body.slice(0, nl)
    }
  }

  let parsed = null
  try { parsed = JSON.parse(jsonText) } catch { parsed = null }

  if (statusCode >= 400) {
    return { ok: false, error: 'http', statusCode: statusCode || null, message: 'HTTP ' + (statusCode || '?') }
  }
  const usage = parsed && parsed.usage ? parsed.usage : {}
  const pick = (k) => (usage[k] && typeof usage[k].percent === 'number' ? usage[k].percent : undefined)
  return {
    ok: true,
    rolling: pick('rolling'),
    weekly: pick('weekly'),
    monthly: pick('monthly'),
    rollingReset: usage.rolling ? usage.rolling.resetsAt : undefined,
    weeklyReset: usage.weekly ? usage.weekly.resetsAt : undefined,
    monthlyReset: usage.monthly ? usage.monthly.resetsAt : undefined,
  }
}

/** Mount the /api/opencode-usage route. */
export function apply(ctx) {
  let pending = null
  ctx.effect(
    () => {
      const dispose = ctx.webServer.register({
        kind: 'exact',
        path: '/api/opencode-usage',
        handler: async (req, res) => {
          if (!isLoopbackRequest(req)) { writeJson(res, 403, { error: 'forbidden: loopback-only' }); return }
          if (req.method !== 'GET') { writeJson(res, 405, { error: 'method not allowed' }); return }
          if (pending) { writeJson(res, 200, await pending); return }
          pending = fetchUsage(ctx)
          try { writeJson(res, 200, await pending) } finally { pending = null }
        },
      })
      return () => dispose()
    },
    'dsh-opencode-usage: routes',
  )
}
