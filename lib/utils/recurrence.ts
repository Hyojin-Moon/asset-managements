import type { BudgetItem } from '@/types'

type Schedule = Pick<BudgetItem, 'recurrence' | 'effective_from' | 'effective_until'>

/** 해당 월(YYYY-MM)에 실제로 발생하는 항목인지 판정 */
export function isDueInMonth(item: Schedule, month: string): boolean {
  const from = item.effective_from.slice(0, 7)
  if (item.recurrence === 'one_time') return month === from

  const until = item.effective_until?.slice(0, 7)
  if (month < from || (until && month > until)) return false

  // 매년: 시작월과 같은 달에만 발생
  return item.recurrence !== 'yearly' || month.slice(5) === from.slice(5)
}

/** 월 평균 합계: 연간 항목은 12로 나눠 포함하고, 일회성은 제외 */
export function summarizeBudget(items: Pick<BudgetItem, 'recurrence' | 'amount'>[]) {
  const sums = { monthly: 0, yearly: 0, one_time: 0 }
  for (const item of items) sums[item.recurrence] += item.amount

  const yearlyPerMonth = Math.round(sums.yearly / 12)
  return {
    monthly: sums.monthly,
    yearly: sums.yearly,
    yearlyPerMonth,
    oneTime: sums.one_time,
    average: sums.monthly + yearlyPerMonth,
  }
}

export function recurrenceLabel(item: Pick<BudgetItem, 'recurrence' | 'effective_from'>): string {
  if (item.recurrence === 'yearly') return `매년 ${Number(item.effective_from.slice(5, 7))}월`
  return item.recurrence === 'one_time' ? '일회성' : '매월'
}
