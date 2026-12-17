'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import {
  confirmCardImport,
  deleteCardImport,
  linkCardRow,
  removeMappingRule,
  saveMappingRule,
  setCardKeyword,
  toggleCardRowExclusion,
  updateCardRowsCategory,
} from '@/lib/actions/card-upload'
import { suggestKeyword } from '@/lib/utils/card-match'
import { findReviewReasons, groupByMerchant, type ReviewReason } from '@/lib/utils/card-review'
import { CARD_LABELS } from '@/lib/utils/constants'
import { cn } from '@/lib/utils/cn'
import { formatKRW } from '@/lib/utils/format'
import { CheckCircle, ChevronDown, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult, BudgetItem, CardStatementImport, CardStatementRow, ExpenseCategory } from '@/types'

const EXCLUDE_LABELS = {
  cancelled: '취소된 결제',
  duplicate: '이미 등록한 내역',
  partial: '일부 취소',
}

const REASON_LABELS: Partial<Record<ReviewReason, string>> = {
  large: '큰 금액이에요',
  twin: '같은 날 같은 금액이 또 있어요',
}

const SELECT_CLASS = 'h-9 max-w-full rounded-xl border-2 bg-surface px-2 text-sm'

interface RowHandlers {
  categories: ExpenseCategory[]
  budgetItems: BudgetItem[]
  onCategory: (rows: CardStatementRow[], categoryId: string) => void
  onLink: (row: CardStatementRow, budgetItemId: string | null) => void
  onExclude: (row: CardStatementRow, excluded: boolean) => void
}

export function CardReviewClient({
  importData,
  rows: initialRows,
  categories,
  budgetItems,
}: {
  importData: CardStatementImport
  rows: CardStatementRow[]
  categories: ExpenseCategory[]
  budgetItems: BudgetItem[]
}) {
  const router = useRouter()
  const [rows, setRows] = useState(initialRows)
  // 처음 열었을 때 기준으로 고정해, 분류하는 순간 목록에서 사라지지 않게 한다
  const [reasons] = useState(() => findReviewReasons(initialRows))
  // 이번에 직접 고른 가게와 '다음에도 이렇게' 여부
  const [remembered, setRemembered] = useState<Record<string, boolean>>({})
  const [showAuto, setShowAuto] = useState(false)
  const [showExcluded, setShowExcluded] = useState(false)
  const [modal, setModal] = useState<'confirm' | 'delete' | null>(null)
  const [pending, setPending] = useState(false)

  const active = rows.filter((r) => !r.is_excluded)
  const excluded = rows.filter((r) => r.is_excluded)
  const groups = useMemo(
    () => groupByMerchant(rows.filter((r) => !r.is_excluded && reasons.has(r.id))),
    [rows, reasons]
  )
  const auto = active
    .filter((r) => !reasons.has(r.id))
    .sort((a, b) => Number(!!b.budget_item_id) - Number(!!a.budget_item_id) || b.amount - a.amount)
  const isUnmatched = (r: CardStatementRow) => !r.category_id && !r.budget_item_id
  const unmatched = active.filter(isUnmatched)
  const total = active.reduce((sum, r) => sum + r.amount, 0)

  function patch(ids: string[], change: Partial<CardStatementRow>) {
    setRows((prev) => prev.map((r) => (ids.includes(r.id) ? { ...r, ...change } : r)))
  }

  async function attempt(action: Promise<ActionResult>): Promise<boolean> {
    const result = await action
    if (!result.success) toast.error(result.error || '저장하지 못했습니다')
    return result.success
  }

  async function handleCategory(targets: CardStatementRow[], categoryId: string) {
    const merchant = targets[0].merchant_name
    const ids = targets.map((r) => r.id)
    if (!(await attempt(updateCardRowsCategory(ids, categoryId)))) return
    patch(ids, { category_id: categoryId, category_name: categories.find((c) => c.id === categoryId)?.name, is_matched: true })
    if (remembered[merchant]) {
      await attempt(saveMappingRule({ keyword: suggestKeyword(merchant), categoryId }))
    } else {
      setRemembered((prev) => ({ ...prev, [merchant]: false }))
    }
  }

  async function handleLink(row: CardStatementRow, budgetItemId: string | null) {
    // 기억해 둔 연결이 있으면 대상이 바뀌기 전에 되돌린다
    if (remembered[row.merchant_name]) await handleRemember(row, false)
    const item = budgetItems.find((i) => i.id === budgetItemId)
    if (!(await attempt(linkCardRow(row.id, budgetItemId, item?.category_id)))) return
    patch([row.id], {
      budget_item_id: budgetItemId,
      ...(item?.category_id && { category_id: item.category_id, category_name: item.category_name, is_matched: true }),
    })
    setRemembered((prev) => ({ ...prev, [row.merchant_name]: false }))
  }

  async function handleRemember(row: CardStatementRow, on: boolean) {
    const keyword = suggestKeyword(row.merchant_name)
    const action = row.budget_item_id
      ? setCardKeyword(row.budget_item_id, keyword, on)
      : row.category_id
        ? on ? saveMappingRule({ keyword, categoryId: row.category_id }) : removeMappingRule(keyword, row.category_id)
        : null
    if (action && (await attempt(action))) {
      setRemembered((prev) => ({ ...prev, [row.merchant_name]: on }))
    }
  }

  async function handleExclude(row: CardStatementRow, isExcluded: boolean) {
    if (await attempt(toggleCardRowExclusion(row.id, isExcluded))) patch([row.id], { is_excluded: isExcluded })
  }

  async function handleConfirm() {
    setPending(true)
    if (await attempt(confirmCardImport(importData.id))) {
      toast.success(`${active.length}건을 거래내역에 넣었습니다`)
      router.push(`/transactions?month=${importData.statement_month.slice(0, 7)}`)
    } else {
      setPending(false)
    }
  }

  async function handleDelete() {
    setPending(true)
    if (await attempt(deleteCardImport(importData.id))) router.push('/card-upload')
    else setPending(false)
  }

  const handlers: RowHandlers = {
    categories, budgetItems, onCategory: handleCategory, onLink: handleLink, onExclude: handleExclude,
  }
  const [year, month] = importData.statement_month.split('-').map(Number)

  return (
    <div className="max-w-3xl pb-28">
      <Header
        title={`${year}년 ${month}월 ${importData.person_type} 카드`}
        description={`${CARD_LABELS[importData.card_provider]} · ${importData.file_name}`}
        action={
          <button type="button" onClick={() => setModal('delete')} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-error">
            <Trash2 className="h-4 w-4" /> 올린 파일 지우기
          </button>
        }
      />

      <section className="mb-6">
        <h2 className="mb-2 px-1 text-base font-bold">
          확인해 주세요
          {unmatched.length > 0 && <span className="ml-2 text-sm font-medium text-warm-dark">분류할 것 {unmatched.length}건</span>}
        </h2>
        {groups.length === 0 ? (
          <Card className="flex items-center gap-3 p-5 text-sm">
            <CheckCircle className="h-5 w-5 text-accent-dark" /> 확인할 것이 없어요. 바로 거래내역에 넣으면 됩니다.
          </Card>
        ) : (
          <Card className="overflow-hidden p-0 divide-y divide-border/60">
            {groups.map((group) => (
              <MerchantGroup
                key={group.merchant}
                {...group}
                reasons={reasons}
                remembered={remembered[group.merchant]}
                onRemember={(on) => handleRemember(group.rows[0], on)}
                {...handlers}
              />
            ))}
          </Card>
        )}
      </section>

      <FoldedSection
        title="자동으로 분류했어요"
        count={auto.length}
        total={auto.reduce((sum, r) => sum + r.amount, 0)}
        open={showAuto}
        onToggle={() => setShowAuto(!showAuto)}
      >
        {auto.map((row) => (
          <ReviewRow
            key={row.id}
            row={row}
            showMerchant
            remembered={remembered[row.merchant_name]}
            onRemember={(on) => handleRemember(row, on)}
            {...handlers}
          />
        ))}
      </FoldedSection>

      <FoldedSection
        title="뺀 내역"
        count={excluded.length}
        open={showExcluded}
        onToggle={() => setShowExcluded(!showExcluded)}
      >
        {excluded.map((row) => (
          <div key={row.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate text-muted-foreground">{row.merchant_name}</p>
              <p className="text-xs text-muted-foreground">
                {shortDate(row)} · {row.exclude_reason ? EXCLUDE_LABELS[row.exclude_reason] : '직접 뺌'}
                {row.adjusts_row_id && (
                  <span className="text-warm-dark"> · 등록된 거래도 {row.exclude_reason === 'partial' ? `${formatKRW(row.amount)}으로 고쳐요` : '지워요'}</span>
                )}
              </p>
            </div>
            <span className="shrink-0 tabular-nums text-muted-foreground line-through">{formatKRW(row.amount)}</span>
            <button type="button" onClick={() => handleExclude(row, false)} className="shrink-0 text-xs font-medium text-primary-dark hover:underline">
              되살리기
            </button>
          </div>
        ))}
      </FoldedSection>

      <div className="fixed inset-x-3 bottom-20 lg:bottom-6 lg:left-64 z-40 mx-auto max-w-xl flex items-center gap-3 rounded-2xl border-2 border-primary-light bg-surface px-4 py-3 shadow-float">
        <div className="mr-auto tabular-nums">
          <p className="text-sm font-bold">{active.length}건 · {formatKRW(total)}</p>
          {unmatched.length > 0 && <p className="text-xs text-warm-dark">{unmatched.length}건은 아직 미분류</p>}
        </div>
        <Button
          onClick={() => (unmatched.length > 0 ? setModal('confirm') : handleConfirm())}
          disabled={pending || (active.length === 0 && !excluded.some((r) => r.adjusts_row_id))}
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          거래내역에 넣기
        </Button>
      </div>

      <Modal open={modal === 'confirm'} onClose={() => setModal(null)} title="이대로 넣을까요?">
        <p className="mb-6 text-sm text-muted-foreground">
          <strong className="text-foreground">{unmatched.length}건은 미분류</strong>로 들어갑니다. 나중에 거래내역에서 한꺼번에 바꿀 수 있어요.
        </p>
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1" onClick={() => setModal(null)}>마저 분류하기</Button>
          <Button className="flex-1" onClick={handleConfirm} disabled={pending}>{pending ? '넣는 중...' : '그냥 넣기'}</Button>
        </div>
      </Modal>

      <Modal open={modal === 'delete'} onClose={() => setModal(null)} title="올린 파일 지우기">
        <p className="mb-6 text-sm text-muted-foreground">
          아직 거래내역에 넣지 않은 {rows.length}건을 지웁니다. 파일을 다시 올리면 처음부터 할 수 있어요.
        </p>
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1" onClick={() => setModal(null)}>취소</Button>
          <Button variant="destructive" className="flex-1" onClick={handleDelete} disabled={pending}>{pending ? '지우는 중...' : '지우기'}</Button>
        </div>
      </Modal>
    </div>
  )
}

function shortDate(row: CardStatementRow): string {
  const [, month, day] = row.transaction_date.split('-').map(Number)
  return `${month}/${day}`
}

function FoldedSection({ title, count, total, open, onToggle, children }: {
  title: string
  count: number
  total?: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  if (count === 0) return null
  return (
    <Card className="mb-3 overflow-hidden p-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-3.5 text-left text-sm">
        <span className="font-semibold">{title}</span>
        <span className="text-muted-foreground tabular-nums">{count}건</span>
        {total !== undefined && <span className="ml-auto font-medium tabular-nums">{formatKRW(total)}</span>}
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', total === undefined && 'ml-auto', open && 'rotate-180')} />
      </button>
      {open && <div className="divide-y divide-border/40 border-t border-border/60">{children}</div>}
    </Card>
  )
}

function CategorySelect({ value, label, categories, onChange }: {
  value: string | null
  label: string
  categories: ExpenseCategory[]
  onChange: (categoryId: string) => void
}) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      aria-label={`${label} 카테고리`}
      className={cn(SELECT_CLASS, value ? 'border-border' : 'border-warm bg-warm-bg font-medium text-warm-dark')}
    >
      <option value="" disabled>카테고리 고르기</option>
      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )
}

function RememberCheck({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-primary" />
      다음에도 이렇게
    </label>
  )
}

/** 같은 가게 묶음. 한 건이면 그대로, 여러 건이면 한 번에 고르거나 펼쳐서 따로 고른다 */
function MerchantGroup({ merchant, rows, total, reasons, remembered, onRemember, ...handlers }: RowHandlers & {
  merchant: string
  rows: CardStatementRow[]
  total: number
  reasons: Map<string, ReviewReason[]>
  remembered?: boolean
  onRemember: (on: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const notes = [...new Set(rows.flatMap((r) => reasons.get(r.id) ?? []))].flatMap((r) => REASON_LABELS[r] ?? [])

  if (rows.length === 1) {
    return <ReviewRow row={rows[0]} showMerchant notes={notes} remembered={remembered} onRemember={onRemember} {...handlers} />
  }

  const categoryIds = new Set(rows.map((r) => r.category_id ?? null))
  const shared = categoryIds.size === 1 ? [...categoryIds][0] : null
  const isMixed = categoryIds.size > 1 && !categoryIds.has(null)

  return (
    <div>
      <div className="px-4 py-3.5">
        <div className="flex items-baseline gap-2 text-sm">
          <span className="min-w-0 truncate font-semibold">{merchant}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{rows.length}건</span>
          <span className="ml-auto shrink-0 font-bold tabular-nums">{formatKRW(total)}</span>
        </div>
        {notes.length > 0 && <p className="mt-0.5 text-xs text-warm-dark">{notes.join(' · ')}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {isMixed
            ? <span className="text-xs text-muted-foreground">따로 분류함</span>
            : <CategorySelect value={shared} label={merchant} categories={handlers.categories} onChange={(id) => handlers.onCategory(rows, id)} />}
          {shared && remembered !== undefined && <RememberCheck checked={remembered} onChange={onRemember} />}
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            {open ? '접기' : '따로 고르기'}
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      {open && (
        <div className="divide-y divide-border/40 border-t border-border/40 bg-muted/30">
          {rows.map((row) => <ReviewRow key={row.id} row={row} {...handlers} />)}
        </div>
      )}
    </div>
  )
}

function ReviewRow({ row, showMerchant = false, notes = [], remembered, onRemember, categories, budgetItems, onCategory, onLink, onExclude }: RowHandlers & {
  row: CardStatementRow
  showMerchant?: boolean
  notes?: string[]
  remembered?: boolean
  onRemember?: (on: boolean) => void
}) {
  const [editingLink, setEditingLink] = useState(false)
  const linked = budgetItems.find((i) => i.id === row.budget_item_id)

  return (
    <div className="px-4 py-3">
      <div className="flex items-baseline gap-2 text-sm">
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{shortDate(row)}</span>
        {showMerchant && <span className="min-w-0 truncate font-medium">{row.merchant_name}</span>}
        <span className="ml-auto shrink-0 font-semibold tabular-nums">{formatKRW(row.amount)}</span>
      </div>
      {notes.length > 0 && <p className="mt-0.5 text-xs text-warm-dark">{notes.join(' · ')}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        {linked && !editingLink ? (
          <span className="text-xs text-secondary-dark">
            고정지출 <strong>{linked.name}</strong> {linked.amount === row.amount ? '예상 금액과 같아요' : `${formatKRW(linked.amount)} → ${formatKRW(row.amount)}`}
          </span>
        ) : !linked && (
          <CategorySelect value={row.category_id ?? null} label={row.merchant_name} categories={categories} onChange={(id) => onCategory([row], id)} />
        )}
        {editingLink && (
          <select
            value={row.budget_item_id ?? ''}
            onChange={(e) => { onLink(row, e.target.value || null); setEditingLink(false) }}
            aria-label={`${row.merchant_name} 고정지출`}
            className={cn(SELECT_CLASS, 'border-secondary-light')}
          >
            <option value="">고정지출 아님</option>
            {budgetItems.map((i) => <option key={i.id} value={i.id}>{i.name} · {i.person_type}</option>)}
          </select>
        )}
        {(row.category_id || linked) && remembered !== undefined && onRemember && (
          <RememberCheck checked={remembered} onChange={onRemember} />
        )}
        <span className="ml-auto flex gap-3 text-xs text-muted-foreground">
          <button type="button" onClick={() => setEditingLink(!editingLink)} className="hover:text-foreground">
            {editingLink ? '닫기' : linked ? '바꾸기' : '고정지출이에요'}
          </button>
          <button type="button" onClick={() => onExclude(row, true)} className="hover:text-error">빼기</button>
        </span>
      </div>
    </div>
  )
}
