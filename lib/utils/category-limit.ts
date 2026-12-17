import type { BudgetItem } from '@/types'

/** 그 달의 한도. 연단위 고정지출이 나가는 달에는 그 금액만큼 한도를 늘린다 */
export function monthlyLimit(
  category: { id: string; budget_limit: number },
  dueItems: Pick<BudgetItem, 'category_id' | 'recurrence' | 'amount'>[]
): number {
  if (category.budget_limit <= 0) return 0
  return dueItems
    .filter((item) => item.category_id === category.id && item.recurrence === 'yearly')
    .reduce((sum, item) => sum + item.amount, category.budget_limit)
}
