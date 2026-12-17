'use client'

import { useSearchParams } from 'next/navigation'
import { BUDGET_SORT_OPTIONS, parseBudgetSort } from '@/lib/utils/sort'

// URL에 저장해 항목 수정·새로고침 후에도 정렬을 유지한다
export function useBudgetSort() {
  return parseBudgetSort(useSearchParams().get('sort'))
}

export function BudgetSortSelect() {
  const sort = useBudgetSort()

  function handleChange(value: string) {
    const url = new URL(window.location.href)
    if (value === 'manual') url.searchParams.delete('sort')
    else url.searchParams.set('sort', value)
    window.history.replaceState(null, '', url)
  }

  return (
    <div className="flex justify-end mb-3">
      <select
        value={sort}
        onChange={(e) => handleChange(e.target.value)}
        className="h-8 rounded-lg border-2 border-border bg-surface px-2 text-xs"
        aria-label="항목 정렬"
      >
        {BUDGET_SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}
