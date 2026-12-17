import type { BudgetItem } from '@/types'

export const BUDGET_SORT_OPTIONS = [
  { value: 'manual', label: '직접 정한 순서' },
  { value: 'amount_desc', label: '금액순 (높은순)' },
  { value: 'amount_asc', label: '금액순 (낮은순)' },
  { value: 'name', label: '이름순 (가나다순)' },
] as const
export type BudgetSort = (typeof BUDGET_SORT_OPTIONS)[number]['value']

export const TRANSACTION_SORT_OPTIONS = [
  { value: 'date', label: '날짜순 (최신순)' },
  { value: 'oldest', label: '날짜순 (오래된순)' },
  { value: 'amount_desc', label: '금액순 (높은순)' },
  { value: 'amount_asc', label: '금액순 (낮은순)' },
  { value: 'name', label: '이름순 (가나다순)' },
] as const
export type TransactionSort = (typeof TRANSACTION_SORT_OPTIONS)[number]['value']

export function parseBudgetSort(value?: string | null): BudgetSort {
  return BUDGET_SORT_OPTIONS.find((o) => o.value === value)?.value ?? 'manual'
}

export function parseTransactionSort(value?: string | null): TransactionSort {
  return TRANSACTION_SORT_OPTIONS.find((o) => o.value === value)?.value ?? 'date'
}

export function sortBudgetItems<T extends Pick<BudgetItem, 'name' | 'amount'>>(items: T[], sort: BudgetSort): T[] {
  if (sort === 'manual') return items
  return [...items].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'ko')
    if (sort === 'name') return byName
    return (sort === 'amount_asc' ? a.amount - b.amount : b.amount - a.amount) || byName
  })
}
