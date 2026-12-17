'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Header } from '@/components/layout/header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Modal } from '@/components/ui/modal'
import { EmptyState } from '@/components/ui/empty-state'
import { MonthPicker } from '@/components/ui/month-picker'
import { TransactionForm } from '@/components/transactions/transaction-form'
import {
  deleteTransactions, deleteTransactionsByMonth, updateTransactionsCategory,
} from '@/lib/actions/transactions'
import { cn } from '@/lib/utils/cn'
import { formatKRW } from '@/lib/utils/format'
import { formatDate, addMonths, subMonths } from '@/lib/utils/date'
import { TRANSACTION_SORT_OPTIONS, parseTransactionSort, type TransactionSort } from '@/lib/utils/sort'
import {
  groupTransactions, matchesSearch, sortTransactions,
  type TransactionGroup, type TransactionView,
} from '@/lib/utils/transaction-groups'
import { PERSON_TYPES, PERSON_EMOJI } from '@/lib/utils/constants'
import { Plus, Receipt, Trash2, Search, AlertTriangle, ChevronDown, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult, Transaction, TransactionType, PersonType, ExpenseCategory } from '@/types'

interface Props {
  transactions: Transaction[]
  categories: ExpenseCategory[]
  totalCount: number
  currentMonth: string
  /** 카테고리 id별 그 달 한도 (0이면 한도 없음) */
  limits: Record<string, number>
}

const VIEWS: { value: TransactionView; label: string }[] = [
  { value: 'category', label: '카테고리별' },
  { value: 'merchant', label: '가게별' },
  { value: 'date', label: '날짜별' },
]

const SELECT_CLASS = 'h-9 rounded-xl border-2 border-border bg-surface px-2 text-sm'

export function TransactionsClient({ transactions, categories, totalCount, currentMonth, limits }: Props) {
  const router = useRouter()
  const [view, setView] = useState<TransactionView>('category')
  const [sort, setSort] = useState<TransactionSort>('date')
  const [type, setType] = useState<TransactionType | ''>('')
  const [person, setPerson] = useState<PersonType | ''>('')
  const [categoryId, setCategoryId] = useState('')
  const [search, setSearch] = useState('')
  const [toggled, setToggled] = useState<Set<string>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [editItem, setEditItem] = useState<Transaction | null>(null)
  const [confirming, setConfirming] = useState<'selected' | 'month' | null>(null)
  const [isPending, startTransition] = useTransition()

  const [y, m] = currentMonth.split('-').map(Number)
  const currentDate = new Date(y, m - 1, 1)

  const filtered = useMemo(() => transactions.filter((tx) =>
    (!type || tx.type === type)
    && (!person || tx.person_type === person)
    && (!categoryId || (tx.type === 'expense' && (tx.category_id ?? 'none') === categoryId))
    && matchesSearch(tx, search)
  ), [transactions, type, person, categoryId, search])

  // 날짜별 보기에서 금액·이름순을 고르면 날짜로 묶지 않고 한 줄로 늘어놓는다
  const isFlat = view === 'date' && sort !== 'date' && sort !== 'oldest'
  const groups = useMemo(
    () => (isFlat ? [] : groupTransactions(filtered, view, sort)),
    [filtered, view, sort, isFlat]
  )
  const expense = filtered.reduce((sum, tx) => sum + (tx.type === 'expense' ? tx.amount : 0), 0)
  const income = filtered.reduce((sum, tx) => sum + (tx.type === 'income' ? tx.amount : 0), 0)

  // 화면에 보이는 것만 선택으로 친다. 걸러진 항목이 모르는 새 지워지지 않게 한다
  const selected = filtered.filter((tx) => selectedIds.has(tx.id))
  const isFiltered = !!(type || person || categoryId || search)

  // 검색 중이거나 날짜별이면 펼친 상태가 기본
  const openByDefault = view === 'date' || search.trim() !== ''
  const groupKey = (key: string) => `${view}|${openByDefault}|${key}`
  const isOpen = (key: string) => openByDefault !== toggled.has(groupKey(key))
  const allOpen = groups.every((g) => isOpen(g.key))

  function toggleGroup(key: string) {
    setToggled((prev) => {
      const next = new Set(prev)
      if (!next.delete(groupKey(key))) next.add(groupKey(key))
      return next
    })
  }

  function toggleAll() {
    const shouldMark = allOpen === openByDefault
    setToggled(shouldMark ? new Set(groups.map((g) => groupKey(g.key))) : new Set())
  }

  function select(items: Transaction[], checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const tx of items) {
        if (checked) next.add(tx.id)
        else next.delete(tx.id)
      }
      return next
    })
  }

  function goToMonth(date: Date) {
    setSelectedIds(new Set())
    startTransition(() => {
      router.push(`/transactions?month=${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
    })
  }

  function resetFilters() {
    setType('')
    setPerson('')
    setCategoryId('')
    setSearch('')
  }

  function run(action: () => Promise<ActionResult>, message: string) {
    startTransition(async () => {
      const result = await action()
      if (result.success) {
        toast.success(message)
        setSelectedIds(new Set())
        setConfirming(null)
      } else {
        toast.error(result.error || '처리 실패')
      }
    })
  }

  function handleCategoryChange(id: string) {
    const ids = selected.filter((tx) => tx.type === 'expense').map((tx) => tx.id)
    const name = categories.find((c) => c.id === id)?.name
    if (ids.length === 0) {
      toast.error('수입에는 카테고리를 지정할 수 없습니다.')
      return
    }
    run(() => updateTransactionsCategory(ids, id), `${ids.length}건을 ${name}(으)로 바꿨습니다`)
  }

  const rowProps = (tx: Transaction) => ({
    transaction: tx,
    view,
    checked: selectedIds.has(tx.id),
    onCheck: (checked: boolean) => select([tx], checked),
    onEdit: () => setEditItem(tx),
  })

  return (
    <div className={cn(selected.length > 0 && 'pb-20')}>
      <Header
        title="거래 내역"
        action={
          <Link href="/transactions/new">
            <Button><Plus className="h-4 w-4" /> 거래 추가</Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-4">
        <MonthPicker
          currentDate={currentDate}
          onPrev={() => goToMonth(subMonths(currentDate, 1))}
          onNext={() => goToMonth(addMonths(currentDate, 1))}
          onChange={goToMonth}
        />
        <dl className="flex items-baseline gap-5 text-sm tabular-nums">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">지출</dt>
            <dd className="text-lg font-bold text-primary-dark">{formatKRW(expense)}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">수입</dt>
            <dd className="font-bold text-accent-dark">{formatKRW(income)}</dd>
          </div>
          <div className="text-muted-foreground">{filtered.length}건</div>
        </dl>
      </div>

      {/* 검색·필터 */}
      <div className="space-y-2 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="가게, 메모, 카테고리, 금액으로 찾기"
            aria-label="거래 검색"
            className="h-10 w-full rounded-xl border-2 border-border bg-surface pl-9 pr-3 text-sm focus:outline-none focus:border-primary"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border-2 border-border bg-surface p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                onClick={() => {
                  setView(v.value)
                  // 카테고리별 보기에는 카테고리 필터가 없으므로 남겨두지 않는다
                  if (v.value === 'category') setCategoryId('')
                }}
                aria-pressed={view === v.value}
                className={cn(
                  'h-8 px-3 rounded-lg text-sm transition-colors',
                  view === v.value ? 'bg-primary text-white font-medium' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          <select value={type} onChange={(e) => setType(e.target.value as TransactionType | '')} aria-label="수입 지출" className={SELECT_CLASS}>
            <option value="">수입+지출</option>
            <option value="expense">지출만</option>
            <option value="income">수입만</option>
          </select>
          <select value={person} onChange={(e) => setPerson(e.target.value as PersonType | '')} aria-label="인물" className={SELECT_CLASS}>
            <option value="">전체 인물</option>
            {PERSON_TYPES.map((p) => <option key={p} value={p}>{PERSON_EMOJI[p]} {p}</option>)}
          </select>
          {view !== 'category' && (
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="카테고리" className={SELECT_CLASS}>
              <option value="">전체 카테고리</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="none">미분류</option>
            </select>
          )}
          <select value={sort} onChange={(e) => setSort(parseTransactionSort(e.target.value))} aria-label="정렬" className={SELECT_CLASS}>
            {TRANSACTION_SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {isFiltered && (
            <button type="button" onClick={resetFilters} className="h-9 px-2 text-sm text-muted-foreground hover:text-foreground">
              필터 지우기
            </button>
          )}
          {groups.length > 1 && (
            <button type="button" onClick={toggleAll} className="h-9 px-2 ml-auto text-sm text-muted-foreground hover:text-foreground">
              {allOpen ? '모두 접기' : '모두 펼치기'}
            </button>
          )}
        </div>
      </div>

      {totalCount > transactions.length && (
        <p className="mb-3 text-sm text-error">
          {totalCount}건 중 최근 {transactions.length}건만 표시합니다. 합계도 표시된 거래만 더한 값입니다.
        </p>
      )}

      {/* 목록 */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Receipt className="h-12 w-12" />}
            title={isFiltered ? '조건에 맞는 거래가 없어요' : '거래 내역이 없어요'}
            description={isFiltered ? '검색어나 필터를 바꿔보세요' : '첫 거래를 추가해보세요'}
            action={isFiltered
              ? <Button size="sm" variant="outline" onClick={resetFilters}>필터 지우기</Button>
              : <Link href="/transactions/new"><Button size="sm"><Plus className="h-4 w-4" /> 추가하기</Button></Link>}
          />
        </Card>
      ) : (
        <Card className={cn('overflow-hidden p-0 divide-y divide-border/60 transition-opacity', isPending && 'opacity-60')}>
          {isFlat
            ? sortTransactions(filtered, sort).map((tx) => <TransactionRow key={tx.id} {...rowProps(tx)} />)
            : groups.map((group) => (
              // 한 번만 간 가게는 묶음 없이 바로 보여준다
              view === 'merchant' && group.items.length === 1
                ? <TransactionRow key={group.key} {...rowProps(group.items[0])} />
                : (
                  <section key={group.key}>
                    <GroupHeader
                      group={group}
                      view={view}
                      // 걸러진 금액을 한도와 비교하면 틀리므로 필터가 없을 때만 보여준다
                      limit={view === 'category' && !isFiltered ? limits[group.key] ?? 0 : 0}
                      open={isOpen(group.key)}
                      onToggle={() => toggleGroup(group.key)}
                      checkedCount={group.items.filter((tx) => selectedIds.has(tx.id)).length}
                      onCheck={(checked) => select(group.items, checked)}
                    />
                    {isOpen(group.key) && (
                      <div className="divide-y divide-border/40 border-t border-border/40">
                        {group.items.map((tx) => <TransactionRow key={tx.id} {...rowProps(tx)} />)}
                      </div>
                    )}
                  </section>
                )
            ))}
        </Card>
      )}

      {transactions.length > 0 && (
        <div className="mt-6 text-right">
          <button type="button" onClick={() => setConfirming('month')} className="text-xs text-muted-foreground hover:text-error">
            {m}월 내역 전체 삭제
          </button>
        </div>
      )}

      {/* 선택한 거래 처리 */}
      {selected.length > 0 && (
        <div className="fixed inset-x-3 bottom-20 lg:bottom-6 z-40 mx-auto max-w-xl flex flex-wrap items-center gap-2 rounded-2xl border-2 border-primary-light bg-surface px-4 py-3 shadow-float">
          <span className="mr-auto text-sm font-medium tabular-nums">
            {selected.length}건 · {formatKRW(selected.reduce((sum, tx) => sum + tx.amount, 0))}
          </span>
          <select
            value=""
            onChange={(e) => handleCategoryChange(e.target.value)}
            disabled={isPending}
            aria-label="선택한 거래 카테고리 변경"
            className={SELECT_CLASS}
          >
            <option value="" disabled>카테고리 변경</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button variant="outline" size="sm" onClick={() => setConfirming('selected')} disabled={isPending} className="text-error border-error/30">
            <Trash2 className="h-4 w-4" /> 삭제
          </Button>
          <button type="button" onClick={() => setSelectedIds(new Set())} aria-label="선택 해제" className="h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <Modal open={!!editItem} onClose={() => setEditItem(null)} title="거래 수정">
        {editItem && (
          <TransactionForm
            categories={categories}
            editItem={editItem}
            onSuccess={() => setEditItem(null)}
            onCancel={() => setEditItem(null)}
          />
        )}
      </Modal>

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming === 'month' ? '월별 전체 삭제' : '거래 삭제'}
      >
        <div className="flex items-start gap-3 mb-6">
          <AlertTriangle className="h-5 w-5 text-error shrink-0 mt-0.5" />
          <p className="text-sm">
            {confirming === 'month'
              ? <>{y}년 {m}월 거래 <strong>{totalCount}건을 모두</strong> 삭제할까요? 필터와 상관없이 그 달 전체가 지워지며 되돌릴 수 없습니다.</>
              : <>{selected[0]?.description}{selected.length > 1 && ` 외 ${selected.length - 1}건`}을 삭제할까요? 되돌릴 수 없습니다.</>}
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1" onClick={() => setConfirming(null)}>취소</Button>
          <Button
            variant="destructive"
            className="flex-1"
            disabled={isPending}
            onClick={() => confirming === 'month'
              ? run(() => deleteTransactionsByMonth(currentMonth), `${m}월 전체 내역이 삭제되었습니다`)
              : run(() => deleteTransactions(selected.map((tx) => tx.id)), `${selected.length}건을 삭제했습니다`)}
          >
            {isPending ? '삭제 중...' : '삭제'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function GroupHeader({ group, view, limit, open, onToggle, checkedCount, onCheck }: {
  group: TransactionGroup
  view: TransactionView
  limit: number
  open: boolean
  onToggle: () => void
  checkedCount: number
  onCheck: (checked: boolean) => void
}) {
  const isOver = limit > 0 && group.expense > limit
  const label = view === 'date' ? formatDate(new Date(`${group.key}T00:00:00`)) : group.label
  return (
    <div className={cn('flex items-center gap-3 px-4', view === 'date' && 'bg-muted/40')}>
      <input
        type="checkbox"
        checked={checkedCount === group.items.length}
        ref={(el) => { if (el) el.indeterminate = checkedCount > 0 && checkedCount < group.items.length }}
        onChange={(e) => onCheck(e.target.checked)}
        aria-label={`${label} 전체 선택`}
        className="h-4 w-4 shrink-0 accent-primary"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn('flex flex-1 min-w-0 items-center gap-3 text-left', view === 'date' ? 'py-2' : 'py-3.5')}
      >
        <span className={cn('truncate', view === 'date' ? 'text-xs font-semibold text-muted-foreground' : 'text-sm font-semibold')}>{label}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{group.items.length}건</span>
        {limit > 0 && (
          <span className="hidden sm:flex items-center gap-3 ml-auto shrink-0">
            <span className={cn('text-xs tabular-nums', isOver ? 'text-error font-medium' : 'text-muted-foreground')}>
              {isOver ? `한도 ${formatKRW(group.expense - limit)} 초과` : `한도 ${formatKRW(limit)} 중 ${Math.floor((group.expense / limit) * 100)}%`}
            </span>
            <span className="h-1.5 w-28 rounded-full bg-muted overflow-hidden">
              <span className={cn('block h-full rounded-full', isOver ? 'bg-error' : 'bg-accent')} style={{ width: `${Math.min((group.expense / limit) * 100, 100)}%` }} />
            </span>
          </span>
        )}
        <span className={cn('shrink-0 text-right tabular-nums sm:min-w-28', isOver && 'text-error', limit > 0 ? 'ml-auto sm:ml-0' : 'ml-auto', view === 'date' ? 'text-xs' : 'text-sm font-bold')}>
          {group.income > 0 && <span className="text-accent-dark">+{formatKRW(group.income)}</span>}
          {group.income > 0 && group.expense > 0 && ' '}
          {group.expense > 0 && <span>{formatKRW(group.expense)}</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
    </div>
  )
}

function TransactionRow({ transaction: tx, view, checked, onCheck, onEdit }: {
  transaction: Transaction
  view: TransactionView
  checked: boolean
  onCheck: (checked: boolean) => void
  onEdit: () => void
}) {
  const [, month, day] = tx.transaction_date.split('-').map(Number)
  return (
    <div className={cn('flex items-center gap-3 px-4 transition-colors hover:bg-surface-hover', checked && 'bg-primary-bg/60')}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheck(e.target.checked)}
        aria-label={`${tx.description} 선택`}
        className="h-4 w-4 shrink-0 accent-primary"
      />
      <button type="button" onClick={onEdit} className="flex flex-1 min-w-0 items-center gap-3 py-2 text-left text-sm">
        <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">{month}/{day}</span>
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2">
          <span className="block truncate">{tx.description}{tx.is_emergency && ' 🚨'}</span>
          {tx.memo && <span className="block truncate text-xs text-muted-foreground">{tx.memo}</span>}
        </span>
        {view !== 'category' && (
          <span className="shrink-0 max-w-20 truncate text-xs text-muted-foreground">
            {tx.type === 'income' ? '수입' : tx.category_name ?? '미분류'}
          </span>
        )}
        <span className="shrink-0 text-xs text-muted-foreground" title={tx.person_type}>
          {PERSON_EMOJI[tx.person_type]}<span className="hidden sm:inline"> {tx.person_type}</span>
        </span>
        <span className={cn('shrink-0 sm:min-w-28 text-right font-medium tabular-nums', tx.type === 'income' && 'text-accent-dark')}>
          {tx.type === 'income' && '+'}{formatKRW(tx.amount)}
        </span>
      </button>
    </div>
  )
}
