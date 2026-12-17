import { Zap } from 'lucide-react'
import { formatKRW } from '@/lib/utils/format'
import { recurrenceLabel, type summarizeBudget } from '@/lib/utils/recurrence'
import type { BudgetItem } from '@/types'

type Summary = ReturnType<typeof summarizeBudget>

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

export function budgetTotalLabel(summary: Summary): string {
  return summary.yearly > 0 ? '월 평균 합계' : '월 합계'
}

export function BudgetTotalBreakdown({ summary }: { summary: Summary }) {
  if (summary.yearly === 0 && summary.oneTime === 0) return null
  return (
    <div className="text-xs font-normal text-muted-foreground mt-0.5">
      {summary.yearly > 0 && (
        <div>
          매월 {formatKRW(summary.monthly)} + 연간 {formatKRW(summary.yearlyPerMonth)} (연 {formatKRW(summary.yearly)} ÷ 12)
        </div>
      )}
      {summary.oneTime > 0 && <div>일회성 {formatKRW(summary.oneTime)} 별도</div>}
    </div>
  )
}
