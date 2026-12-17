import type { TransactionSort } from './sort'
import type { Transaction } from '@/types'

export type TransactionView = 'category' | 'merchant' | 'date'

export interface TransactionGroup {
  key: string
  label: string
  items: Transaction[]
  expense: number
  income: number
}

function compare(a: Transaction, b: Transaction, sort: TransactionSort): number {
  const newest = b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at)
  switch (sort) {
    case 'amount_desc': return b.amount - a.amount || newest
    case 'amount_asc': return a.amount - b.amount || newest
    case 'name': return a.description.localeCompare(b.description, 'ko') || newest
    case 'oldest': return -newest
    default: return newest
  }
}

export function sortTransactions(items: Transaction[], sort: TransactionSort): Transaction[] {
  return [...items].sort((a, b) => compare(a, b, sort))
}

/** 카테고리·가게별은 지출이 큰 묶음부터, 날짜별은 정렬 방향대로 묶는다. 수입만 있는 묶음은 맨 뒤 */
export function groupTransactions(
  items: Transaction[],
  view: TransactionView,
  sort: TransactionSort
): TransactionGroup[] {
  const groups = new Map<string, TransactionGroup>()
  for (const tx of sortTransactions(items, sort)) {
    let key = tx.transaction_date
    let label = tx.transaction_date
    if (view === 'merchant') {
      key = label = tx.description.trim()
    } else if (view === 'category') {
      key = tx.type === 'income' ? 'income' : tx.category_id ?? 'none'
      label = tx.type === 'income' ? '수입' : tx.category_name ?? '미분류'
    }
    const group = groups.get(key) ?? { key, label, items: [], expense: 0, income: 0 }
    group.items.push(tx)
    group[tx.type] += tx.amount
    groups.set(key, group)
  }
  const result = [...groups.values()]
  if (view === 'date') {
    const direction = sort === 'oldest' ? 1 : -1
    return result.sort((a, b) => direction * a.key.localeCompare(b.key))
  }
  return result.sort((a, b) => b.expense - a.expense || b.income - a.income)
}

/** 이름·메모·카테고리·금액에서 찾는다 */
export function matchesSearch(tx: Transaction, search: string): boolean {
  const query = search.trim().toLowerCase()
  if (!query) return true
  const digits = query.replace(/[,원\s]/g, '')
  return [tx.description, tx.memo, tx.category_name].some((text) => text?.toLowerCase().includes(query))
    || (/^\d+$/.test(digits) && String(tx.amount).includes(digits))
}
