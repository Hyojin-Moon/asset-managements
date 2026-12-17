import { Zap } from 'lucide-react'
import { formatKRW } from '@/lib/utils/format'
import { recurrenceLabel } from '@/lib/utils/recurrence'
import type { BudgetItem } from '@/types'

export function RecurrenceBadge({ item }: { item: BudgetItem }) {
  // 매월 항목은 자동 등록일 때만 표시
  if (item.recurrence === 'monthly' && !item.auto_generate) return null
  const label = recurrenceLabel(item)

  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 bg-accent-bg text-accent-dark text-[10px] font-semibold shrink-0"
      title={item.auto_generate ? `${label} 자동 등록` : label}
    >
      {item.auto_generate && <Zap className="h-2.5 w-2.5" />}
      {label}
    </span>
  )
}

export function MonthlyEquivalent({ item }: { item: BudgetItem }) {
  if (item.recurrence !== 'yearly') return null
  return (
    <div className="text-xs font-normal text-muted-foreground">
      월 {formatKRW(Math.round(item.amount / 12))}
    </div>
  )
}
