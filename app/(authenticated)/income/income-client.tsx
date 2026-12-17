'use client'

import { useState } from 'react'
import { Header } from '@/components/layout/header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { BudgetFormModal } from '@/components/budget/budget-form-modal'
import { BudgetSortSelect, useBudgetSort } from '@/components/budget/budget-sort-select'
import { BudgetSections } from '@/components/budget/budget-sections'
import { DeleteConfirmModal } from '@/components/budget/delete-confirm-modal'
import { Modal } from '@/components/ui/modal'
import { isDueInMonth } from '@/lib/utils/recurrence'
import { sortBudgetItems } from '@/lib/utils/sort'
import { PERSON_EMOJI } from '@/lib/utils/constants'
import { generateBudgetTransactions, checkDuplicateBudgetTransactions, updateBudgetItemOrder } from '@/lib/actions/budget'
import { Plus, TrendingUp, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { OtherIncomeSection } from './other-income-section'
import type { BudgetItem, PersonType, Transaction } from '@/types'

const TABS: (PersonType | '전체')[] = ['전체', '공통', '효진', '호영']

export function IncomeClient({ items: initialItems, otherIncomes }: { items: BudgetItem[]; otherIncomes: Transaction[] }) {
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

  const sort = useBudgetSort()
  const filtered = sortBudgetItems(
    activeTab === '전체' ? items : items.filter((i) => i.person_type === activeTab),
    sort
  )

  const selectedInView = filtered.filter((i) => selected.has(i.id))

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll(ids: string[]) {
    const allSelected = ids.every((id) => selected.has(id))
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        ids.forEach((id) => next.delete(id))
      } else {
        ids.forEach((id) => next.add(id))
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
      const duplicateNames = items
        .filter((i) => duplicateIds.includes(i.id))
        .map((i) => i.name)
      setDupConfirm({ duplicateNames, newIds })
      setGenerating(false)
      return
    }

    await executeGenerate(ids)
  }

  async function executeGenerate(ids: string[]) {
    setGenerating(true)
    const result = await generateBudgetTransactions(currentMonth, ids)
    if (result.success) {
      toast.success(`${result.created}건의 거래가 생성되었습니다`)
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

  async function handleReorder(reordered: BudgetItem[]) {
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
        title="수입 관리"
        description="매달 들어오는 고정 수입과 그 외에 들어온 돈을 관리합니다"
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
              <Plus className="h-4 w-4" /> 고정 수입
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

      <h2 className="mb-3 text-base font-bold">고정 수입</h2>
      {filtered.length > 0 && <BudgetSortSelect />}

      {/* Content */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<TrendingUp className="h-12 w-12" />}
            title="수입 항목이 없어요"
            description="첫 수입 항목을 등록해보세요"
            action={
              <Button size="sm" onClick={() => { setEditItem(null); setFormOpen(true) }}>
                <Plus className="h-4 w-4" /> 추가하기
              </Button>
            }
          />
        </Card>
      ) : (
        <BudgetSections
          items={filtered}
          amountClassName="text-accent-dark"
          canDrag={sort === 'manual'}
          selected={selected}
          onToggle={toggleSelect}
          onToggleAll={toggleAll}
          onReorder={handleReorder}
          onEdit={(item) => { setEditItem(item); setFormOpen(true) }}
          onDelete={(item) => setDeleteItem({ id: item.id, name: item.name })}
        />
      )}

      <OtherIncomeSection
        incomes={activeTab === '전체' ? otherIncomes : otherIncomes.filter((i) => i.person_type === activeTab)}
      />

      {/* Modals */}
      {formOpen && (
        <BudgetFormModal
          open
          onClose={() => { setFormOpen(false); setEditItem(null) }}
          type="income"
          editItem={editItem}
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
                  className="px-3 py-1.5 rounded-lg bg-accent-bg text-accent-dark text-sm font-medium"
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
