'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DateInput } from '@/components/ui/date-input'
import { recordLoanPayment } from '@/lib/actions/loans'
import { formatKRW } from '@/lib/utils/format'
import { todayKST, type ScheduledPayment } from '@/lib/utils/loan'
import { formatAmountInput, parseAmountInput } from './loan-form-modal'
import { toast } from 'sonner'
import type { Loan } from '@/types'

interface LoanPaymentModalProps {
  loan: Loan
  /** 이번 달 예상 상환액. 이미 냈으면 null (중도상환 입력) */
  expected: ScheduledPayment | null
  linkedItemName?: string
  onClose: () => void
  onSaved: () => Promise<void>
}

export function LoanPaymentModal({ loan, expected, linkedItemName, onClose, onSaved }: LoanPaymentModalProps) {
  const [pending, setPending] = useState(false)
  const [principal, setPrincipal] = useState(expected?.principal ? expected.principal.toLocaleString() : '')
  const [interest, setInterest] = useState(expected?.interest ? expected.interest.toLocaleString() : '')
  const [date, setDate] = useState(todayKST())
  const [memo, setMemo] = useState('')
  const [addTransaction, setAddTransaction] = useState(true)
  const total = parseAmountInput(principal) + parseAmountInput(interest)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (total <= 0) {
      toast.error('원금이나 이자를 입력해주세요.')
      return
    }
    setPending(true)
    const result = await recordLoanPayment({
      loan_id: loan.id,
      principal: parseAmountInput(principal),
      interest: parseAmountInput(interest),
      payment_date: date,
      memo: memo || undefined,
      add_transaction: addTransaction,
    })
    if (result.success) {
      toast.success('상환이 기록되었습니다')
      onClose()
      await onSaved()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }
    setPending(false)
  }

  return (
    <Modal open onClose={onClose} title={`${loan.name} - 상환 기록`}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Input id="pay_principal" label="원금 (원)" inputMode="numeric" placeholder="0" value={principal}
            onChange={(e) => setPrincipal(formatAmountInput(e.target.value))} />
          <Input id="pay_interest" label="이자 (원)" inputMode="numeric" placeholder="0" value={interest}
            onChange={(e) => setInterest(formatAmountInput(e.target.value))} />
        </div>
        <p className="text-xs text-muted-foreground -mt-2">
          합계 <strong className="text-foreground">{formatKRW(total)}</strong>
          {expected && ' · 예상 금액이니 은행 금액에 맞게 고쳐주세요'}
        </p>
        <DateInput id="pay_date" label="상환일" value={date} onChange={setDate} required />
        <Input id="pay_memo" label="메모 (선택)" placeholder="예: 중도상환" value={memo} onChange={(e) => setMemo(e.target.value)} />
        <label className="flex items-center gap-3 p-3 rounded-xl bg-accent-bg/50 cursor-pointer">
          <input type="checkbox" checked={addTransaction} onChange={(e) => setAddTransaction(e.target.checked)} className="h-4 w-4 rounded accent-accent" />
          <div className="flex-1">
            <span className="text-sm font-medium">거래내역에 반영하기</span>
            <p className="text-xs text-muted-foreground mt-0.5">
              {linkedItemName
                ? `그 달의 '${linkedItemName}' 거래가 있으면 금액만 맞추고, 없으면 새로 추가합니다`
                : '지출 거래로 새로 추가합니다'}
            </p>
          </div>
        </label>
        <div className="flex gap-3 mt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>취소</Button>
          <Button type="submit" className="flex-1" disabled={pending}>{pending ? '처리 중...' : '기록'}</Button>
        </div>
      </form>
    </Modal>
  )
}
