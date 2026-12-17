import type { CardProvider } from '@/types'
import type { ParsedCardRow } from './card-parser'

interface ParsedSheet {
  rows: ParsedCardRow[]
  detectedProvider: CardProvider
}

/**
 * 시트별 결과를 합친다. 같은 카드사의 상세 시트는 모두 쓰고(일시불·할부가 나뉜 파일),
 * 형식을 모르는 파일은 요약 시트가 섞일 수 있어 가장 많이 읽힌 시트만 쓴다.
 * 해외 결제는 달러 금액이라 원화로 등록할 수 없으므로 건수만 센다.
 */
export function mergeSheets(sheets: ParsedSheet[]) {
  const overseas = sheets.flatMap((s) => s.rows).filter((r) => r.isOverseas && r.status !== 'cancelled')
  const domestic = sheets.map((s) => ({ ...s, rows: s.rows.filter((r) => !r.isOverseas) }))
  const main = domestic.reduce<ParsedSheet>(
    (best, s) => (s.rows.length > best.rows.length ? s : best),
    { rows: [], detectedProvider: 'other' }
  )

  const seen = new Set<string>()
  const parsedRows = (main.detectedProvider === 'other'
    ? [main]
    : [main, ...domestic.filter((s) => s !== main && s.detectedProvider === main.detectedProvider)]
  ).flatMap((s) => s.rows).filter((r) => {
    // 전체 시트와 할부 시트에 같은 승인이 겹쳐 나오면 한 번만 쓴다
    if (!r.approvalNo) return true
    const key = `${r.approvalNo}|${r.transactionDate}|${r.merchantName}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return { parsedRows, detectedProvider: main.detectedProvider, skippedOverseas: overseas.length }
}

/** 거래가 가장 많은 달 (YYYY-MM) */
export function mainMonth(rows: ParsedCardRow[]): string {
  const counts = new Map<string, number>()
  for (const r of rows) {
    const month = r.transactionDate.slice(0, 7)
    counts.set(month, (counts.get(month) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0][0]
}
