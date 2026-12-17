'use client'

import { useState } from 'react'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { Header } from '@/components/layout/header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { BudgetFormModal } from '@/components/budget/budget-form-modal'
import { BudgetSortSelect, useBudgetSort } from '@/components/budget/budget-sort-select'
import { DeleteConfirmModal } from '@/components/budget/delete-confirm-modal'
import { RecurrenceBadge, MonthlyEquivalent, BudgetTotalBreakdown, budgetTotalLabel } from '@/components/budget/recurrence-info'
import { SortableTableRow, SortableMobileCard } from '@/components/budget/sortable-budget-row'
import { formatKRW } from '@/lib/utils/format'
import { isDueInMonth, summarizeBudget } from '@/lib/utils/recurrence'
import { sortBudgetItems } from '@/lib/utils/sort'
import { PERSON_EMOJI } from '@/lib/utils/constants'
import { generateBudgetTransactions, checkDuplicateBudgetTransactions, updateBudgetItemOrder } from '@/lib/actions/budget'
import { Modal } from '@/components/ui/modal'
import { Plus, Pencil, Trash2, TrendingDown, Zap } from 'lucide-react'
import { toast } from 'sonner'
import type { BudgetItem, ExpenseCategory, PersonType } from '@/types'

const TABS: (PersonType | '전체')[] = ['전체', '공통', '효진', '호영', '정우']

export function ExpensesClient({ items: initialItems, categories }: { items: BudgetItem[]; categories: ExpenseCategory[] }) {
  const [items, setItems] = useState(initialItems)
  const [activeTab, setActiveTab] = useState<PersonType | '전체'>('전체')
  const [formOpen, setFormOpen] = useState(false)
  const [editItem, setEditItem] = useState<BudgetItem | null>(null)
  const [deleteItem, setDeleteItem] = useState<{ id: string; name: string } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [generating, setGenerating] = useState(false)
  const [dupConfirm, setDupConfirm] = useState<{
    duplicateNames: string[]
    newIds: string[]
  } | null>(null)

  const currentMonth = new Date().toISOString().slice(0, 7)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const sort = useBudgetSort()
  const canDrag = sort === 'manual'
  const filtered = sortBudgetItems(
    activeTab === '전체' ? items : items.filter((i) => i.person_type === activeTab),
    sort
  )

  const summary = summarizeBudget(filtered)
  const selectedInView = filtered.filter((i) => selected.has(i.id))

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    const allFilteredIds = filtered.map((i) => i.id)
    const allSelected = allFilteredIds.every((id) => selected.has(id))
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        allFilteredIds.forEach((id) => next.delete(id))
      } else {
        allFilteredIds.forEach((id) => next.add(id))
      }
      return next
    })
  }

  async function handleGenerate() {
    if (selectedInView.length === 0) {
      toast.error('거래를 생성할 항목을 선택해주세요')
      return
    }
    // 매년/일회성 등 이번 달에 발생하지 않는 항목은 제외
    const ids = selectedInView.filter((i) => isDueInMonth(i, currentMonth)).map((i) => i.id)
    const notDueCount = selectedInView.length - ids.length
    if (ids.length === 0) {
      toast.info('선택한 항목은 이번 달에 해당하지 않습니다')
      return
    }
    if (notDueCount > 0) {
      toast.info(`이번 달에 해당하지 않는 ${notDueCount}건은 제외했습니다`)
    }
    setGenerating(true)

    // 중복 체크
    const { duplicateIds, newIds } = await checkDuplicateBudgetTransactions(currentMonth, ids)

    if (duplicateIds.length > 0) {
      if (newIds.length === 0) {
        toast.info('선택한 항목은 이미 모두 생성되었습니다')
        setGenerating(false)
        return
      }
      // 중복 항목명 조회
      const duplicateNames = items
        .filter((i) => duplicateIds.includes(i.id))
        .map((i) => i.name)
      setDupConfirm({ duplicateNames, newIds })
      setGenerating(false)
      return
    }

    // 중복 없으면 바로 생성
    await executeGenerate(ids)
  }

  async function executeGenerate(ids: string[]) {
    setGenerating(true)
    const result = await generateBudgetTransactions(currentMonth, ids)
    if (result.success) {
      toast.success(`${result.created}건의 거래가 생성되었습니다`)
      // 생성 완료된 항목 체크 해제
      setSelected((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
    } else {
      toast.error(result.error || '거래 생성에 실패했습니다')
    }
    setGenerating(false)
  }

  async function handleDupConfirm() {
    if (!dupConfirm) return
    setDupConfirm(null)
    await executeGenerate(dupConfirm.newIds)
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!canDrag || !over || active.id === over.id) return

    const oldIndex = filtered.findIndex((i) => i.id === active.id)
    const newIndex = filtered.findIndex((i) => i.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reordered = arrayMove(filtered, oldIndex, newIndex)

    // 낙관적 업데이트: 전체 items 배열에서도 순서 반영
    const orderMap = new Map(reordered.map((item, idx) => [item.id, idx]))
    setItems((prev) =>
      prev.map((item) => orderMap.has(item.id) ? { ...item, sort_order: orderMap.get(item.id)! } : item)
        .sort((a, b) => a.sort_order - b.sort_order)
    )

    const updates = reordered.map((item, idx) => ({ id: item.id, sort_order: idx }))
    const result = await updateBudgetItemOrder(updates)
    if (!result.success) {
      toast.error('순서 저장에 실패했습니다')
      setItems(initialItems)
    }
  }

  return (
    <div>
      <Header
        title="지출 관리"
        description="고정 지출 항목을 관리합니다"
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleGenerate}
              disabled={generating || selectedInView.length === 0}
            >
              <Zap className="h-4 w-4" />
              {generating ? '생성 중...' : `거래 생성 (${selectedInView.length})`}
            </Button>
            <Button onClick={() => { setEditItem(null); setFormOpen(true) }}>
              <Plus className="h-4 w-4" /> 추가
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap border-2 ${
              activeTab === tab
                ? 'bg-primary-bg border-primary-light text-primary-dark'
                : 'bg-surface border-border text-muted-foreground hover:border-border-hover'
            }`}
          >
            {tab !== '전체' && PERSON_EMOJI[tab]} {tab}
          </button>
        ))}
      </div>

      {filtered.length > 0 && <BudgetSortSelect />}

      {/* Content */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<TrendingDown className="h-12 w-12" />}
            title="지출 항목이 없어요"
            description="첫 지출 항목을 등록해보세요"
            action={
              <Button size="sm" onClick={() => { setEditItem(null); setFormOpen(true) }}>
                <Plus className="h-4 w-4" /> 추가하기
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          {/* Desktop table */}
          <div className="hidden sm:block overflow-x-auto">
            <DndContext
              id="expenses-dnd-desktop"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              modifiers={[restrictToVerticalAxis]}
            >
              <SortableContext items={filtered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-border text-muted-foreground">
                      <th className="w-8" />
                      <th className="py-3 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={filtered.length > 0 && filtered.every((i) => selected.has(i.id))}
                          onChange={toggleAll}
                          className="h-4 w-4 rounded accent-primary"
                        />
                      </th>
                      <th className="text-left py-3 px-3 font-medium">인물</th>
                      <th className="text-left py-3 px-3 font-medium">카테고리</th>
                      <th className="text-left py-3 px-3 font-medium">항목명</th>
                      <th className="text-right py-3 px-3 font-medium">금액</th>
                      <th className="text-left py-3 px-3 font-medium">시작월</th>
                      <th className="text-left py-3 px-3 font-medium">종료월</th>
                      <th className="text-right py-3 px-3 font-medium">관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <SortableTableRow key={item.id} id={item.id} disabled={!canDrag}>
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={selected.has(item.id)}
                            onChange={() => toggleSelect(item.id)}
                            className="h-4 w-4 rounded accent-primary"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant="person">
                            {PERSON_EMOJI[item.person_type]} {item.person_type}
                          </Badge>
                        </td>
                        <td className="py-3 px-3">
                          {item.category_name ? (
                            <Badge>{item.category_name}</Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium">
                          <div className="flex items-center gap-2">
                            <span>{item.name}</span>
                            <RecurrenceBadge item={item} />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-primary-dark">
                          {formatKRW(item.amount)}
                          <MonthlyEquivalent item={item} />
                        </td>
                        <td className="py-3 px-3 text-muted-foreground">{item.effective_from.slice(0, 7)}</td>
                        <td className="py-3 px-3 text-muted-foreground">{item.effective_until?.slice(0, 7) || '-'}</td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex gap-1 justify-end">
                            <button
                              onClick={() => { setEditItem(item); setFormOpen(true) }}
                              className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteItem({ id: item.id, name: item.name })}
                              className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </SortableTableRow>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border">
                      <td colSpan={2} />
                      <td colSpan={3} className="py-3 px-3 font-semibold align-top">{budgetTotalLabel(summary)}</td>
                      <td colSpan={4} className="py-3 px-3 font-bold text-primary-dark">
                        {formatKRW(summary.average)}
                        <BudgetTotalBreakdown summary={summary} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </SortableContext>
            </DndContext>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-3">
            <DndContext
              id="expenses-dnd-mobile"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              modifiers={[restrictToVerticalAxis]}
            >
              <SortableContext items={filtered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                {filtered.map((item) => (
                  <SortableMobileCard key={item.id} id={item.id} disabled={!canDrag} className="flex items-center gap-2 p-3 rounded-xl bg-muted/50">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      className="h-4 w-4 rounded accent-primary shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="person" className="text-[10px]">
                          {PERSON_EMOJI[item.person_type]} {item.person_type}
                        </Badge>
                        {item.category_name && (
                          <Badge className="text-[10px]">{item.category_name}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{item.name}</span>
                        <RecurrenceBadge item={item} />
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {item.effective_from.slice(0, 7)} ~ {item.effective_until?.slice(0, 7) || '무기한'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="font-semibold text-sm text-right text-primary-dark">
                        {formatKRW(item.amount)}
                        <MonthlyEquivalent item={item} />
                      </div>
                      <button
                        onClick={() => { setEditItem(item); setFormOpen(true) }}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </SortableMobileCard>
                ))}
              </SortableContext>
            </DndContext>
            <div className="flex justify-between items-start gap-3 pt-3 border-t-2 border-border px-3">
              <span className="font-semibold text-sm shrink-0">{budgetTotalLabel(summary)}</span>
              <div className="font-bold text-right text-primary-dark">
                {formatKRW(summary.average)}
                <BudgetTotalBreakdown summary={summary} />
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Modals */}
      {formOpen && (
        <BudgetFormModal
          open
          onClose={() => { setFormOpen(false); setEditItem(null) }}
          type="expense"
          editItem={editItem}
          categories={categories}
        />
      )}

      {deleteItem && (
        <DeleteConfirmModal
          open={!!deleteItem}
          onClose={() => setDeleteItem(null)}
          itemId={deleteItem.id}
          itemName={deleteItem.name}
        />
      )}

      {dupConfirm && (
        <Modal
          open={!!dupConfirm}
          onClose={() => setDupConfirm(null)}
          title="중복 항목 확인"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              다음 항목은 이미 이번 달 거래가 생성되어 있습니다:
            </p>
            <div className="flex flex-wrap gap-2">
              {dupConfirm.duplicateNames.map((name) => (
                <span
                  key={name}
                  className="px-3 py-1.5 rounded-lg bg-primary-bg text-primary-dark text-sm font-medium"
                >
                  {name}
                </span>
              ))}
            </div>
            <p className="text-sm">
              중복 항목을 제외하고 <strong className="text-accent-dark">{dupConfirm.newIds.length}건</strong>을 추가하시겠습니까?
            </p>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setDupConfirm(null)}
              >
                취소
              </Button>
              <Button
                className="flex-1"
                onClick={handleDupConfirm}
                disabled={generating}
              >
                {generating ? '생성 중...' : '추가'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
