'use client'

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { RecurrenceBadge, MonthlyEquivalent } from './recurrence-info'
import { SortableBudgetRow } from './sortable-budget-row'
import { cn } from '@/lib/utils/cn'
import { formatKRW } from '@/lib/utils/format'
import { averageMonthly } from '@/lib/utils/recurrence'
import { PERSON_EMOJI } from '@/lib/utils/constants'
import { Pencil, Trash2 } from 'lucide-react'
import type { BudgetItem, RecurrenceType } from '@/types'

const SECTIONS: { type: RecurrenceType; title: string; totalLabel: string }[] = [
  { type: 'monthly', title: '월 단위', totalLabel: '월 합계' },
  { type: 'yearly', title: '연 단위', totalLabel: '연 합계' },
  { type: 'one_time', title: '일회성', totalLabel: '일회성 합계' },
]

interface BudgetSectionsProps {
  items: BudgetItem[]
  amountClassName: string
  canDrag: boolean
  selected: Set<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[]) => void
  onReorder: (items: BudgetItem[]) => void
  onEdit: (item: BudgetItem) => void
  onDelete: (item: BudgetItem) => void
}

/** 월/연 단위 항목을 좌우로 나눠 보여주고, 아래에 통합 월 평균을 표시한다 */
export function BudgetSections({ items, amountClassName, ...listProps }: BudgetSectionsProps) {
  const sections = SECTIONS
    .map((s) => ({ ...s, items: items.filter((i) => i.recurrence === s.type) }))
    .filter((s) => s.items.length > 0)

  return (
    <div className="space-y-4">
      <div className={cn('grid gap-4 items-start', sections.length > 1 && 'lg:grid-cols-2')}>
        {sections.map((section) => (
          <BudgetList key={section.type} {...section} {...listProps} amountClassName={amountClassName} />
        ))}
      </div>

      {sections.length > 1 && (
        <Card className="flex items-center justify-between gap-3">
          <span className="font-semibold">월 평균 합계</span>
          <span className={cn('text-xl font-bold', amountClassName)}>{formatKRW(averageMonthly(items))}</span>
        </Card>
      )}
    </div>
  )
}

function BudgetList({
  type, title, totalLabel, items, amountClassName, canDrag, selected, onToggle, onToggleAll, onReorder, onEdit, onDelete,
}: BudgetSectionsProps & (typeof SECTIONS)[number]) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const ids = items.map((i) => i.id)
  const total = items.reduce((s, i) => s + i.amount, 0)

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!canDrag || !over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from !== -1 && to !== -1) onReorder(arrayMove(items, from, to))
  }

  return (
    <Card className="min-w-0 p-4">
      <label className="flex items-center gap-2 pb-3 border-b-2 border-border cursor-pointer">
        <input
          type="checkbox"
          checked={ids.every((id) => selected.has(id))}
          onChange={() => onToggleAll(ids)}
          className="h-4 w-4 rounded accent-primary"
          aria-label={`${title} 전체 선택`}
        />
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-muted-foreground">{items.length}건</span>
      </label>

      <DndContext
        id={`budget-dnd-${type}`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        modifiers={[restrictToVerticalAxis]}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="divide-y divide-border/50">
            {items.map((item) => (
              <SortableBudgetRow key={item.id} id={item.id} disabled={!canDrag} className="flex items-center gap-2 py-3">
                <input
                  type="checkbox"
                  checked={selected.has(item.id)}
                  onChange={() => onToggle(item.id)}
                  className="h-4 w-4 rounded accent-primary shrink-0"
                  aria-label={`${item.name} 선택`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm">{item.name}</span>
                    <RecurrenceBadge item={item} />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1 text-xs text-muted-foreground">
                    <Badge variant="person" className="text-[10px]">{PERSON_EMOJI[item.person_type]} {item.person_type}</Badge>
                    {item.category_name && <Badge className="text-[10px]">{item.category_name}</Badge>}
                    <span>{item.effective_from.slice(0, 7)} ~ {item.effective_until?.slice(0, 7)}</span>
                  </div>
                </div>
                <div className={cn('shrink-0 text-right text-sm font-semibold', amountClassName)}>
                  {formatKRW(item.amount)}
                  <MonthlyEquivalent item={item} />
                </div>
                <div className="flex shrink-0">
                  <button
                    onClick={() => onEdit(item)}
                    aria-label={`${item.name} 수정`}
                    className="h-8 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onDelete(item)}
                    aria-label={`${item.name} 삭제`}
                    className="h-8 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </SortableBudgetRow>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <div className="flex items-start justify-between gap-3 pt-3 border-t-2 border-border">
        <span className="font-semibold text-sm">{totalLabel}</span>
        <div className={cn('text-right font-bold', amountClassName)}>
          {formatKRW(total)}
          {type === 'yearly' && (
            <div className="text-xs font-normal text-muted-foreground">월 {formatKRW(Math.round(total / 12))}</div>
          )}
        </div>
      </div>
    </Card>
  )
}
