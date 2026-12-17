'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DateInput } from '@/components/ui/date-input'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { createTransaction, deleteTransaction, updateTransaction } from '@/lib/actions/transactions'
import { INCOME_KINDS, PERSON_EMOJI, PERSON_TYPES } from '@/lib/utils/constants'
import { cn } from '@/lib/utils/cn'
import { formatKRW } from '@/lib/utils/format'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import type { IncomeKind, PersonType, Transaction } from '@/types'

const KINDS = Object.keys(INCOME_KINDS) as IncomeKind[]

const DESCRIPTION_FIELD: Record<IncomeKind, { label: string; placeholder: string }> = {
  allowance: { label: '누가 주셨나요?', placeholder: '예: 할머니' },
  event: { label: '누가 주셨나요?', placeholder: '예: 큰이모' },
  bonus: { label: '내용', placeholder: '예: 상반기 성과급' },
  refund: { label: '내용', placeholder: '예: 연말정산' },
  other: { label: '내용', placeholder: '예: 중고 판매' },
}

const yearOf = (income: Transaction) => Number(income.transaction_date.slice(0, 4))
const sumOf = (incomes: Transaction[]) => incomes.reduce((sum, i) => sum + i.amount, 0)

/** 용돈·경조사·상여처럼 고정 수입이 아닌 돈. 거래내역에 바로 기록된다 */
export function OtherIncomeSection({ incomes }: { incomes: Transaction[] }) {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [kind, setKind] = useState<IncomeKind | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)

  const firstYear = Math.min(thisYear, ...incomes.map(yearOf))
  const lastYear = Math.max(thisYear, ...incomes.map(yearOf))
  const keyword = query.trim()
  // 이름을 찾을 때는 몇 년 전에 받은 것까지 나오도록 연도를 가리지 않는다
  const inRange = keyword
    ? incomes.filter((i) => i.description.includes(keyword) || i.memo?.includes(keyword))
    : incomes.filter((i) => yearOf(i) === year)
  const kinds = KINDS.map((key) => ({ key, rows: inRange.filter((i) => i.income_kind === key) })).filter((k) => k.rows.length > 0)
  const activeKind = kinds.some((k) => k.key === kind) ? kind : null
  const shown = activeKind ? inRange.filter((i) => i.income_kind === activeKind) : inRange

  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold">그 외 들어온 돈</h2>
        <div className={cn('flex items-center text-sm font-semibold tabular-nums', keyword && 'invisible')}>
          <button type="button" onClick={() => setYear(year - 1)} disabled={year <= firstYear} aria-label="이전 해" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-muted disabled:opacity-30">
            <ChevronLeft className="h-4 w-4" />
          </button>
          {year}년
          <button type="button" onClick={() => setYear(year + 1)} disabled={year >= lastYear} aria-label="다음 해" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-muted disabled:opacity-30">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <Button size="sm" className="ml-auto" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" /> 들어온 돈 추가
        </Button>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-border/60 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-xl font-bold text-accent-dark tabular-nums">{formatKRW(sumOf(inRange))}</p>
            <label className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이름으로 찾기"
                aria-label="들어온 돈 이름으로 찾기"
                className="h-9 w-40 rounded-xl border-2 border-border bg-surface pl-9 pr-2 text-sm focus:border-primary-light focus:outline-none"
              />
            </label>
          </div>
          {kinds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {kinds.map(({ key, rows }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={activeKind === key}
                  onClick={() => setKind(activeKind === key ? null : key)}
                  className={cn(
                    'rounded-xl border-2 px-3 py-1.5 text-xs transition-colors tabular-nums',
                    activeKind === key ? 'border-accent bg-accent-bg text-accent-dark' : 'border-border hover:border-border-hover'
                  )}
                >
                  {INCOME_KINDS[key].emoji} {INCOME_KINDS[key].label} <strong>{formatKRW(sumOf(rows))}</strong>
                </button>
              ))}
            </div>
          )}
        </div>

        {shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {keyword ? `'${keyword}' 내역이 없어요` : '용돈, 경조사비, 상여처럼 가끔 들어오는 돈을 적어두세요'}
          </p>
        ) : (
          <div className="divide-y divide-border/40">
            {shown.map((income) => (
              <button
                key={income.id}
                type="button"
                onClick={() => setEditing(income)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-hover transition-colors"
              >
                <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {keyword && <span className="block">{yearOf(income)}년</span>}
                  {Number(income.transaction_date.slice(5, 7))}/{Number(income.transaction_date.slice(8, 10))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{income.description}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {INCOME_KINDS[income.income_kind!].label} · {PERSON_EMOJI[income.person_type]} {income.person_type}
                    {income.memo && ` · ${income.memo}`}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-accent-dark tabular-nums">{formatKRW(income.amount)}</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      {editing && (
        <IncomeEntryModal income={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </section>
  )
}

function IncomeEntryModal({ income, onClose }: { income: Transaction | null; onClose: () => void }) {
  const [kind, setKind] = useState<IncomeKind>(income?.income_kind ?? 'allowance')
  const [description, setDescription] = useState(income?.description ?? '')
  const [amount, setAmount] = useState(income ? income.amount.toLocaleString() : '')
  const [date, setDate] = useState(income?.transaction_date ?? new Date().toLocaleDateString('sv-SE'))
  const [person, setPerson] = useState<PersonType>(income?.person_type ?? '공통')
  const [memo, setMemo] = useState(income?.memo ?? '')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [pending, setPending] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const value = Number(amount.replace(/,/g, ''))
    if (!description.trim() || !value || !date) {
      toast.error('내용, 금액, 날짜를 입력해주세요')
      return
    }
    setPending(true)
    const payload = {
      type: 'income' as const,
      income_kind: kind,
      description: description.trim(),
      amount: value,
      transaction_date: date,
      person_type: person,
      memo: memo.trim(),
    }
    const result = income ? await updateTransaction(income.id, payload) : await createTransaction(payload)
    finish(result, income ? '수정했습니다' : '거래내역에도 기록했습니다')
  }

  async function handleDelete() {
    if (!confirmingDelete) {
      setConfirmingDelete(true)
      return
    }
    setPending(true)
    finish(await deleteTransaction(income!.id), '지웠습니다')
  }

  function finish(result: { success: boolean; error?: string }, message: string) {
    if (result.success) {
      toast.success(message)
      onClose()
    } else {
      toast.error(result.error || '저장하지 못했습니다')
      setPending(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={income ? '들어온 돈 수정' : '들어온 돈 추가'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="종류">
          {KINDS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={kind === key}
              onClick={() => setKind(key)}
              className={cn(
                'rounded-xl border-2 px-3 py-2 text-sm font-medium transition-colors',
                kind === key ? 'border-accent bg-accent-bg text-accent-dark' : 'border-border text-muted-foreground hover:border-border-hover'
              )}
            >
              {INCOME_KINDS[key].emoji} {INCOME_KINDS[key].label}
            </button>
          ))}
        </div>
        <Input
          id="income-description"
          label={DESCRIPTION_FIELD[kind].label}
          placeholder={DESCRIPTION_FIELD[kind].placeholder}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />
        <Input
          id="income-amount"
          label="금액 (원)"
          type="text"
          inputMode="numeric"
          placeholder="0"
          value={amount}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9]/g, '')
            setAmount(raw ? Number(raw).toLocaleString() : '')
          }}
          required
        />
        <DateInput id="income-date" label="받은 날" value={date} onChange={setDate} required />
        <Select
          id="income-person"
          label="누구 수입인가요?"
          options={PERSON_TYPES.map((p) => ({ value: p, label: p }))}
          value={person}
          onChange={(e) => setPerson(e.target.value as PersonType)}
        />
        <Input
          id="income-memo"
          label="메모 (선택)"
          placeholder={kind === 'event' ? '예: 정우 돌잔치' : '메모'}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
        <div className="mt-2 flex gap-3">
          {income && (
            <Button type="button" variant={confirmingDelete ? 'destructive' : 'outline'} onClick={handleDelete} disabled={pending}>
              {confirmingDelete ? '정말 지우기' : '지우기'}
            </Button>
          )}
          <Button type="submit" className="flex-1" disabled={pending}>{pending ? '저장 중...' : '저장'}</Button>
        </div>
      </form>
    </Modal>
  )
}
