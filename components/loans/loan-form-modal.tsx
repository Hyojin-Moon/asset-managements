'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { MonthInput } from '@/components/ui/month-input'
import { createLoan, updateLoan } from '@/lib/actions/loans'
import { formatKRW } from '@/lib/utils/format'
import { REPAYMENT_LABELS, todayKST } from '@/lib/utils/loan'
import { PERSON_TYPES, PERSON_EMOJI } from '@/lib/utils/constants'
import { toast } from 'sonner'
import type { BudgetItem, Loan, LoanInput, PersonType, RepaymentType } from '@/types'

const TERM_YEARS = [1, 3, 5, 10, 20, 30]

function addYears(month: string, years: number): string {
  return `${Number(month.slice(0, 4)) + years}${month.slice(4)}`
}

function chipClass(selected: boolean): string {
  return `px-2.5 py-1 rounded-lg text-xs font-medium border-2 transition-colors ${
    selected
      ? 'bg-primary-bg border-primary-light text-primary-dark'
      : 'bg-surface border-border text-muted-foreground hover:border-border-hover'
  }`
}

export function formatAmountInput(value: string): string {
  const raw = value.replace(/[^0-9]/g, '')
  return raw ? Number(raw).toLocaleString() : ''
}

export function parseAmountInput(value: string): number {
  return Number(value.replace(/,/g, '')) || 0
}

interface LoanFormModalProps {
  onClose: () => void
  editLoan: Loan | null
  budgetItems: BudgetItem[]
}

export function LoanFormModal({ onClose, editLoan, budgetItems }: LoanFormModalProps) {
  const [pending, setPending] = useState(false)
  const [form, setForm] = useState({
    name: editLoan?.name ?? '',
    person_type: editLoan?.person_type ?? ('공통' as PersonType),
    principal_amount: editLoan ? editLoan.principal_amount.toLocaleString() : '',
    current_balance: editLoan ? editLoan.current_balance.toLocaleString() : '',
    interest_rate: editLoan ? String(editLoan.interest_rate) : '',
    repayment_type: editLoan?.repayment_type ?? ('equal_payment' as RepaymentType),
    start_month: editLoan?.start_month.slice(0, 7) ?? todayKST().slice(0, 7),
    maturity_month: editLoan?.maturity_month?.slice(0, 7) ?? '',
    no_maturity: editLoan ? !editLoan.maturity_month : false,
    grace_months: editLoan?.grace_months ? String(editLoan.grace_months) : '',
    payment_day: editLoan?.payment_day ? String(editLoan.payment_day) : '',
    budget_item_id: editLoan?.budget_item_id ?? '',
    description: editLoan?.description ?? '',
  })
  const update = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    const principal = parseAmountInput(form.principal_amount)
    const payload: LoanInput = {
      name: form.name.trim(),
      person_type: form.person_type,
      principal_amount: principal,
      // 비워두면 아직 갚은 원금이 없는 것으로 본다
      current_balance: form.current_balance ? parseAmountInput(form.current_balance) : principal,
      interest_rate: Number(form.interest_rate) || 0,
      repayment_type: form.repayment_type,
      start_month: form.start_month,
      maturity_month: form.no_maturity ? null : form.maturity_month,
      grace_months: form.repayment_type === 'bullet' ? 0 : Number(form.grace_months) || 0,
      payment_day: form.payment_day ? Number(form.payment_day) : null,
      budget_item_id: form.budget_item_id || null,
      description: form.description || null,
    }
    const result = editLoan ? await updateLoan(editLoan.id, payload) : await createLoan(payload)
    if (result.success) {
      toast.success(editLoan ? '수정되었습니다' : '추가되었습니다')
      onClose()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }
    setPending(false)
  }

  return (
    <Modal open onClose={onClose} title={editLoan ? '대출 수정' : '대출 추가'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-[1fr_8rem] gap-3">
        <Input id="loan_name" label="대출명" placeholder="예: 주택담보대출" value={form.name}
          onChange={(e) => update({ name: e.target.value })} required />
        <Select id="loan_person" label="인물" value={form.person_type}
          options={PERSON_TYPES.map((p) => ({ value: p, label: `${PERSON_EMOJI[p]} ${p}` }))}
          onChange={(e) => update({ person_type: e.target.value as PersonType })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input id="principal_amount" label="대출 금액 (원)" inputMode="numeric" placeholder="0" value={form.principal_amount}
            onChange={(e) => {
              const amount = formatAmountInput(e.target.value)
              // 아직 갚은 원금이 없으면(잔액 = 대출 금액) 잔액도 함께 맞춘다
              update(form.current_balance === form.principal_amount
                ? { principal_amount: amount, current_balance: amount }
                : { principal_amount: amount })
            }} required />
          <Input id="current_balance" label="현재 잔액 (원)" inputMode="numeric" placeholder="대출 금액과 동일" value={form.current_balance}
            onChange={(e) => update({ current_balance: formatAmountInput(e.target.value) })} />
          <Input id="interest_rate" label="금리 (연 %)" type="number" step="0.001" min="0" max="100" inputMode="decimal" placeholder="3.6" value={form.interest_rate}
            onChange={(e) => update({ interest_rate: e.target.value })} required />
          <Input id="payment_day" label="상환일 (선택)" type="number" min="1" max="31" inputMode="numeric" placeholder="25" value={form.payment_day}
            onChange={(e) => update({ payment_day: e.target.value })} />
          <MonthInput id="start_month" label="대출 시작월" value={form.start_month} onChange={(v) => update({ start_month: v })} required />
          <MonthInput id="maturity_month" label="만기월" value={form.maturity_month} placeholder={form.no_maturity ? '없음' : undefined}
            onChange={(v) => update({ maturity_month: v, no_maturity: false })} required={!form.no_maturity} />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap -mt-1">
          <span className="text-xs text-muted-foreground mr-1">대출 기간</span>
          {TERM_YEARS.map((years) => {
            const maturity = addYears(form.start_month, years)
            return (
              <button
                key={years}
                type="button"
                onClick={() => update({ maturity_month: maturity, no_maturity: false })}
                className={chipClass(form.maturity_month === maturity)}
              >
                {years}년
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => update({ maturity_month: '', no_maturity: true, repayment_type: 'bullet' })}
            className={chipClass(form.no_maturity)}
          >
            없음
          </button>
        </div>
        <Select id="repayment_type" label="상환 방식" value={form.repayment_type}
          options={form.no_maturity ? [{ value: 'bullet', label: '이자만 납부 (원금은 원할 때 상환)' }] : (Object.keys(REPAYMENT_LABELS) as RepaymentType[]).map((v) => ({
            value: v, label: v === 'bullet' ? '만기일시 (이자만 내다 만기에 상환)' : REPAYMENT_LABELS[v],
          }))}
          onChange={(e) => update({ repayment_type: e.target.value as RepaymentType })} />
        {form.repayment_type !== 'bullet' && (
          <Input id="grace_months" label="거치기간 (개월, 이자만 내는 기간)" type="number" min="0" inputMode="numeric" placeholder="0 (1년이면 12)" value={form.grace_months}
            onChange={(e) => update({ grace_months: e.target.value })} />
        )}
        <Select id="budget_item_id" label="연결할 고정지출 (선택)" value={form.budget_item_id} placeholder="연결 안 함"
          options={budgetItems.map((i) => ({ value: i.id, label: `${i.name} · ${formatKRW(i.amount)}` }))}
          onChange={(e) => update({ budget_item_id: e.target.value })} />
        <Input id="loan_description" label="메모 (선택)" value={form.description}
          onChange={(e) => update({ description: e.target.value })} />
        <div className="flex gap-3 mt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>취소</Button>
          <Button type="submit" className="flex-1" disabled={pending}>{pending ? '저장 중...' : '저장'}</Button>
        </div>
      </form>
    </Modal>
  )
}
