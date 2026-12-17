import type { CardStatementRow } from '@/types'

export type ReviewReason = 'unmatched' | 'large' | 'twin'

/** 이 금액부터는 분류되어 있어도 한 번 확인하게 한다 */
export const LARGE_AMOUNT = 1_000_000

/** 직접 봐야 하는 행과 그 이유. 제외된 행은 대상이 아니다 */
export function findReviewReasons(rows: CardStatementRow[]): Map<string, ReviewReason[]> {
  const active = rows.filter((r) => !r.is_excluded)
  const twinCount = new Map<string, number>()
  const twinKey = (r: CardStatementRow) => `${r.transaction_date}|${r.merchant_name}|${r.amount}`
  for (const r of active) twinCount.set(twinKey(r), (twinCount.get(twinKey(r)) ?? 0) + 1)

  const result = new Map<string, ReviewReason[]>()
  for (const r of active) {
    const reasons: ReviewReason[] = []
    if (!r.category_id && !r.budget_item_id) reasons.push('unmatched')
    if (r.amount >= LARGE_AMOUNT && !r.budget_item_id) reasons.push('large')
    if (twinCount.get(twinKey(r))! > 1) reasons.push('twin')
    if (reasons.length > 0) result.set(r.id, reasons)
  }
  return result
}

/** 같은 가게끼리 묶어 금액이 큰 순서로 */
export function groupByMerchant(rows: CardStatementRow[]): { merchant: string; rows: CardStatementRow[]; total: number }[] {
  const groups = new Map<string, CardStatementRow[]>()
  for (const r of rows) groups.set(r.merchant_name, [...(groups.get(r.merchant_name) ?? []), r])
  return [...groups]
    .map(([merchant, items]) => ({ merchant, rows: items, total: items.reduce((s, r) => s + r.amount, 0) }))
    .sort((a, b) => b.total - a.total)
}
