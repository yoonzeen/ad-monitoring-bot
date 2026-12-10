import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseJsonSyncUntilMs } from './json-sync-until.js'

/** 예전 리포트에는 없는 성능 필드 — 숫자로 있는 것만 옮긴다 */
function pickFiniteFields(source, keys) {
  const out = {}
  for (const key of keys) {
    const n = Number(source?.[key])
    if (source?.[key] != null && Number.isFinite(n)) out[key] = n
  }
  return out
}

function getEnv(name, { defaultValue = '' } = {}) {
  const v = process.env[name]
  if (v == null || v === '') return defaultValue
  return v
}

function toInt(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** 히스토리 비대화 방지: 스니펫 텍스트는 짧게만 남긴다. */
function pickSourceSnippet(raw) {
  if (!raw || typeof raw !== 'object') return undefined
  const text = typeof raw.text === 'string' ? raw.text : ''
  if (!text) return undefined
  const maxLen = 800
  const clipped = text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text
  /** @type {{ text: string, focusLine?: number, startLine?: number, endLine?: number, truncated?: boolean }} */
  const out = { text: clipped }
  if (Number.isFinite(Number(raw.focusLine))) out.focusLine = Number(raw.focusLine)
  if (Number.isFinite(Number(raw.startLine))) out.startLine = Number(raw.startLine)
  if (Number.isFinite(Number(raw.endLine))) out.endLine = Number(raw.endLine)
  if (raw.truncated || text.length > maxLen) out.truncated = true
  return out
}

function mapConsoleSample(m, fallbackType = 'log') {
  const sourceSnippet = pickSourceSnippet(m?.sourceSnippet)
  return {
    type: m?.type ?? fallbackType,
    text: String(m?.text ?? ''),
    url: typeof m?.url === 'string' && m.url ? m.url : undefined,
    sourceUrl: typeof m?.sourceUrl === 'string' && m.sourceUrl ? m.sourceUrl : undefined,
    line: Number.isFinite(Number(m?.line)) ? Number(m.line) : undefined,
    column: Number.isFinite(Number(m?.column)) ? Number(m.column) : undefined,
    ...(sourceSnippet ? { sourceSnippet } : {}),
  }
}

async function readJsonFile(filePath) {
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

async function fetchJsonArray(url) {
  if (!url) return []
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

async function ensureParentDir(filePath) {
  const dir = path.dirname(filePath)
  if (dir && dir !== '.') await mkdir(dir, { recursive: true })
}

function inferTargetScopeFromReportPath(filePath) {
  const normalized = filePath.replaceAll('\\', '/').toLowerCase()
  if (normalized.includes('/news/pc/home/monitor-report.json')) return 'news-pc-home'
  if (normalized.includes('/news/pc/view/monitor-report.json')) return 'news-pc'
  if (normalized.includes('/news/home/monitor-report.json')) return 'news-home'
  if (normalized.includes('/news/view/monitor-report.json')) return 'news'
  if (normalized.includes('/pann/pc/home/monitor-report.json')) return 'pann-pc-home'
  if (normalized.includes('/pann/pc/view/monitor-report.json')) return 'pann-pc'
  if (normalized.includes('/pann/home/monitor-report.json')) return 'pann-home'
  if (normalized.includes('/pann/view/monitor-report.json')) return 'pann'
  return ''
}

function summarize(report) {
  const consoleMessages = report?.diagnostics?.consoleMessages ?? []
  const pageErrors = report?.diagnostics?.pageErrors ?? []
  const requestFailures = report?.diagnostics?.requestFailures ?? []
  const errorMessages = consoleMessages.filter((m) => m?.type === 'error')
  const pageScriptErrors = errorMessages.filter((m) => m?.source !== 'devtools')
  const warningMessages = consoleMessages.filter((m) => m?.type === 'warning')
  const logLikeMessages = consoleMessages.filter((m) => m?.type === 'log' || m?.type === 'info')
  // 페이지 스크립트 콘솔 오류만 (헤드리스 네트워크 줄은 devToolsConsoleSample·별도 집계)
  const consoleErrors = pageScriptErrors.length
  const consoleWarnings = warningMessages.length
  const consoleLogs = logLikeMessages.length
  const consoleErrorSample = pageScriptErrors.map((m) => mapConsoleSample(m, 'error'))
  const consoleWarningSample = warningMessages.map((m) => mapConsoleSample(m, 'log'))
  const consoleLogSample = logLikeMessages.map((m) => mapConsoleSample(m, 'log'))
  const devToolsConsoleSample = errorMessages
    .filter((m) => m?.source === 'devtools')
    .map((m) => ({
      type: 'error',
      text: String(m?.text ?? ''),
      url: typeof m?.url === 'string' && m.url ? m.url : undefined,
      sourceUrl: typeof m?.sourceUrl === 'string' && m.sourceUrl ? m.sourceUrl : undefined,
      line: Number.isFinite(Number(m?.line)) ? Number(m.line) : undefined,
      column: Number.isFinite(Number(m?.column)) ? Number(m.column) : undefined,
      source: 'devtools',
    }))
  const requestFailureSample = requestFailures.map((item) => ({
    url: String(item?.url ?? ''),
    method: String(item?.method ?? ''),
    resourceType: String(item?.resourceType ?? ''),
    errorText: String(item?.errorText ?? ''),
  }))
  const rawPm = report?.diagnostics?.performanceMetrics
  const performanceMetrics =
    rawPm && typeof rawPm === 'object'
      ? {
          approxTbtMs: Number(rawPm.approxTbtMs) || 0,
          longTaskCount: Number(rawPm.longTaskCount) || 0,
          avgAdScriptResourceDurationMs: Number(rawPm.avgAdScriptResourceDurationMs) || 0,
          adScriptResourceCount: Number(rawPm.adScriptResourceCount) || 0,
          ...pickFiniteFields(rawPm, [
            'cls',
            'layoutShiftCount',
            'scriptRequestCount',
            'scriptTransferBytes',
            'scriptDecodedBytes',
            'adScriptTransferBytes',
          ]),
        }
      : undefined
  const pageErrorSample = pageErrors.map((item) => {
    const sourceSnippet = pickSourceSnippet(item?.sourceSnippet)
    return {
      message: String(item?.message ?? ''),
      sourceUrl: typeof item?.sourceUrl === 'string' && item.sourceUrl ? item.sourceUrl : undefined,
      line: Number.isFinite(Number(item?.line)) ? Number(item.line) : undefined,
      column: Number.isFinite(Number(item?.column)) ? Number(item.column) : undefined,
      ...(sourceSnippet ? { sourceSnippet } : {}),
    }
  })

  /**
   * 광고칸 노출 여부는 태그·판정만 남긴다(좌표·소재 정보는 최신 리포트에만).
   * 팀룸 알림이 「연속 N회 미노출」을 따지려면 실행마다 남아 있어야 한다.
   */
  const rawSlots = report?.diagnostics?.adSlots
  const adSlots = Array.isArray(rawSlots)
    ? rawSlots
        .filter((s) => s && typeof s.adTag === 'string' && s.adTag)
        .map((s) => {
          const parent = typeof s.parentAdTag === 'string' && s.parentAdTag ? { parentAdTag: s.parentAdTag } : {}
          if (!s.measurable) return { adTag: s.adTag, ...parent, measurable: false }
          // 안 나온 칸은 닫혔는지(collapsed)를 늘 적는다 — 이 값이 없는 기록은 닫힘을 구분하기 전 기록이다
          return s.rendered
            ? { adTag: s.adTag, ...parent, measurable: true, rendered: true }
            : { adTag: s.adTag, ...parent, measurable: true, rendered: false, collapsed: Boolean(s.collapsed) }
        })
    : []

  /** 페이지 백화는 감지된 실행에만 남긴다(팀룸 알림이 회차별 횟수를 센다) */
  const rawBlank = report?.diagnostics?.blankPage
  const firstWipe = rawBlank?.wipes?.[0]
  const blankPage = rawBlank?.detected
    ? {
        blank: Boolean(rawBlank.blank),
        recovered: Boolean(rawBlank.recovered),
        peakElements: Number(rawBlank.peakElements) || 0,
        lowestElements: Number(rawBlank.blank ? rawBlank.currentElements : rawBlank.lowest?.elements) || 0,
        ...(firstWipe
          ? {
              wipe: {
                method: String(firstWipe.method),
                ...(firstWipe.sourceUrl ? { sourceUrl: String(firstWipe.sourceUrl), line: Number(firstWipe.line) || undefined } : {}),
              },
            }
          : {}),
      }
    : undefined

  /** 화면 전체 캡쳐는 파일 경로 메타만 옮긴다(이미지는 screenshots/ 에, 보존 기간이 지나면 링크가 끊긴다). */
  const rawShot = report?.screenshot
  const screenshot =
    rawShot && Array.isArray(rawShot.files) && rawShot.files.length
      ? {
          capturedAt: String(rawShot.capturedAt ?? report?.checkedAt ?? ''),
          files: rawShot.files.map((f) => String(f)),
          width: Number(rawShot.width) || 0,
          totalHeight: Number(rawShot.totalHeight) || 0,
          ...(rawShot.viewport ? { viewport: rawShot.viewport } : {}),
          ...(rawShot.emulation ? { emulation: String(rawShot.emulation) } : {}),
          ...(rawShot.truncated ? { truncated: true } : {}),
        }
      : undefined

  return {
    checkedAt: String(report?.checkedAt ?? ''),
    ok: Boolean(report?.ok),
    url: String(report?.url ?? ''),
    status: Number(report?.status ?? 0),
    durationMs: Number(report?.durationMs ?? 0),
    failures: Array.isArray(report?.failures) ? report.failures.slice(0, 50) : [],
    counts: {
      pageErrors: pageErrors.length,
      consoleErrors,
      consoleWarnings,
      consoleLogs,
      requestFailures: requestFailures.length,
    },
    pageErrorSample,
    consoleErrorSample,
    consoleWarningSample,
    consoleLogSample,
    devToolsConsoleSample,
    requestFailureSample,
    meta: {
      runId: getEnv('GITHUB_RUN_ID', { defaultValue: '' }),
      runUrl: getEnv('GITHUB_RUN_URL', { defaultValue: '' }),
      sha: getEnv('GITHUB_SHA', { defaultValue: '' }),
    },
    ...(screenshot ? { screenshot } : {}),
    ...(performanceMetrics ? { performanceMetrics } : {}),
    ...(report?.diagnostics?.domainInsights ? { domainInsights: report.diagnostics.domainInsights } : {}),
    ...(Array.isArray(report?.diagnostics?.scriptIssueTop10) && report.diagnostics.scriptIssueTop10.length
      ? { scriptIssueTop10: report.diagnostics.scriptIssueTop10 }
      : {}),
    ...(adSlots.length ? { adSlots } : {}),
    ...(blankPage ? { blankPage } : {}),
  }
}

function buildFallbackReport(targetScope) {
  return {
    checkedAt: new Date().toISOString(),
    ok: false,
    url: '',
    status: 0,
    durationMs: 0,
    failures: [`${targetScope || 'unknown'} monitor-report.json could not be read while updating history`],
    diagnostics: {
      pageErrors: [],
      consoleMessages: [],
      requestFailures: [],
    },
  }
}

function filterByUntil(items, untilMs) {
  if (!untilMs) return items
  return items.filter((item) => {
    const checkedAt = Date.parse(String(item?.checkedAt ?? ''))
    return Number.isFinite(checkedAt) && checkedAt <= untilMs
  })
}

function dedupeAndTrim(items, max) {
  const seen = new Set()
  /** @type {any[]} */
  const out = []
  for (const it of items) {
    const key =
      (it && it.meta && typeof it.meta.runId === 'string' && it.meta.runId) ||
      (it && typeof it.checkedAt === 'string' && it.checkedAt) ||
      JSON.stringify(it)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(it)
    if (out.length >= max) break
  }
  return out
}

async function main() {
  // Defaults are for local dev (Vite serves from public/).
  // CI can override to write directly into dist/ for GitHub Pages.
  const reportPathFromEnv = getEnv('REPORT_PATH', { defaultValue: '' })
  const targetScope = getEnv('MONITOR_TARGET_SCOPE', {
    defaultValue: inferTargetScopeFromReportPath(reportPathFromEnv),
  })
  const reportPath = reportPathFromEnv || path.join('public', targetScope || 'news', 'monitor-report.json')
  const historyPath = getEnv('HISTORY_PATH', {
    defaultValue: path.join('public', targetScope || 'news', 'history.json'),
  })
  const historySourceUrl = getEnv('HISTORY_SOURCE_URL', { defaultValue: '' })
  // 기본 ~약 3년치(시간당 1회 기준). 오래된 항목은 오래될수록 잘림 — 더 늘리려면 HISTORY_MAX 환경 변수 사용.
  const historyMax = toInt(getEnv('HISTORY_MAX', { defaultValue: '26280' }), 26280)
  const untilMs = parseJsonSyncUntilMs()

  const report = (await readJsonFile(reportPath)) ?? buildFallbackReport(targetScope)

  /** 원격 URL이 있으면 그 배열 + 항상 로컬 history.json — 둘 다 합쳐 이전 데이터를 지우지 않음(중복은 dedupe) */
  const remote = filterByUntil(historySourceUrl ? await fetchJsonArray(historySourceUrl) : [], untilMs)
  const localFile = await readJsonFile(historyPath)
  const local = filterByUntil(Array.isArray(localFile) ? localFile : [], untilMs)
  const previous = [...remote, ...local]

  const entry = summarize(report)

  // 새 항목을 맨 앞에 두고, 동일 runId/checkedAt 키는 첫 항목만 유지(새 실행이 우선).
  const merged = dedupeAndTrim([entry, ...previous], historyMax)
  await ensureParentDir(historyPath)
  await writeFile(historyPath, JSON.stringify(merged, null, 2), 'utf8')
  console.log(`Wrote history: ${historyPath} (items=${merged.length})`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : String(err))
  process.exitCode = 1
})

