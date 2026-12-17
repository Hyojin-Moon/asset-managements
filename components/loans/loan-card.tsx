'use client'

import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { LoanPaymentModal } from './loan-payment-modal'
import { deleteLoan, deleteLoanPayment, getLoanPayments } from '@/lib/actions/loans'
import { formatKRW } from '@/lib/utils/format'
import { repaymentLabel, summarizeLoan } from '@/lib/utils/loan'
import { PERSON_BG_CLASSES, PERSON_EMOJI } from '@/lib/utils/constants'
import { ChevronDown, ChevronUp, Pencil, Trash2, Check } from 'lucide-react'
import { toast } from 'sonner'
import type { BudgetItem, Loan, LoanPayment } from '@/types'

function monthLabel(month: string) {
  return `${Number(month.slice(0, 4))}년 ${Number(month.slice(5, 7))}월`
}

interface LoanCardProps {
  loan: Loan
  currentMonth: string
  paidThisMonth: boolean
  linkedItem?: BudgetItem
  onEdit: () => void
}

export function LoanCard({ loan, currentMonth, paidThisMonth, linkedItem, onEdit }: LoanCardProps) {
  const [payOpen, setPayOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [payments, setPayments] = useState<LoanPayment[] | null>(null)

  const { next, principalStart, remainingInterest } = summarizeLoan(loan, currentMonth, paidThisMonth)
  const repaid = loan.principal_amount - loan.current_balance
  const progress = (repaid / loan.principal_amount) * 100
  const dueThisMonth = next?.month === currentMonth

  async function loadPayments() {
    setPayments(await getLoanPayments(loan.id))
  }

  async function toggleExpand() {
    setExpanded(!expanded)
    if (!expanded) await loadPayments()
  }

  async function handleDeletePayment(id: string) {
    const result = await deleteLoanPayment(id)
    if (result.success) {
      toast.success('상환 기록을 취소했습니다')
      await loadPayments()
    } else {
      toast.error(result.error || '삭제에 실패했습니다')
    }
  }

  async function handleDeleteLoan() {
    const result = await deleteLoan(loan.id)
    if (result.success) toast.success('대출이 삭제되었습니다')
    else toast.error(result.error || '삭제에 실패했습니다')
    setDeleteOpen(false)
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="text-base font-semibold truncate">{loan.name}</h3>
            <Badge className={PERSON_BG_CLASSES[loan.person_type]}>{PERSON_EMOJI[loan.person_type]} {loan.person_type}</Badge>
            {paidThisMonth && (
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-accent-dark"><Check className="h-3 w-3" /> 이번 달 상환</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            연 {loan.interest_rate}% · {repaymentLabel(loan)}
            {loan.payment_day && ` · 매월 ${loan.payment_day}일`} · {loan.maturity_month ? `${monthLabel(loan.maturity_month)} 만기` : '만기 없음'}
          </p>
          {loan.description && <p className="text-xs text-muted-foreground mt-0.5">{loan.description}</p>}
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={onEdit} aria-label={`${loan.name} 수정`} className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setDeleteOpen(true)} aria-label={`${loan.name} 삭제`} className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-lg font-bold text-primary-dark">{formatKRW(loan.current_balance)}</span>
        <span className="text-xs text-muted-foreground">{formatKRW(loan.principal_amount)} 중 {progress.toFixed(1)}% 상환</span>
      </div>
      <div className="h-3 bg-muted rounded-full overflow-hidden mb-4">
        <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      {next ? (
        <dl className="space-y-1.5 text-sm mb-4">
          <InfoRow label={dueThisMonth ? '이번 달 예상' : `${monthLabel(next.month)} 예상`}
            value={formatKRW(next.total)} sub={`원금 ${formatKRW(next.principal)} · 이자 ${formatKRW(next.interest)}`} />
          {principalStart && (
            <InfoRow label={loan.repayment_type === 'bullet' ? `${monthLabel(principalStart.month)} 만기 상환` : `${monthLabel(principalStart.month)}부터`}
              value={formatKRW(principalStart.total)} sub={loan.repayment_type === 'bullet' ? undefined : '원금 상환 시작'} />
          )}
          {remainingInterest !== null && <InfoRow label="남은 이자 예상" value={formatKRW(remainingInterest)} />}
          {linkedItem && <InfoRow label="연결된 고정지출" value={formatKRW(linkedItem.amount)} sub={linkedItem.name} />}
        </dl>
      ) : (
        <p className="text-sm font-medium text-accent-dark mb-4">🎉 모두 갚았어요</p>
      )}

      <div className="flex items-center">
        {next && (
          <Button size="sm" onClick={() => setPayOpen(true)}>{dueThisMonth ? '상환 기록' : '추가 상환 기록'}</Button>
        )}
        <button onClick={toggleExpand} className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          내역 {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t-2 border-border space-y-2">
          {payments === null ? (
            <p className="text-xs text-muted-foreground text-center py-3">불러오는 중...</p>
          ) : payments.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">상환 내역이 없습니다</p>
          ) : payments.map((p) => (
            <div key={p.id} className="flex items-center gap-3 text-sm">
              <span className="text-xs text-muted-foreground w-20 shrink-0">{p.payment_date}</span>
              <div className="flex-1 min-w-0">
                <span className="font-medium">{formatKRW(p.principal + p.interest)}</span>
                <p className="text-xs text-muted-foreground truncate">
                  원금 {formatKRW(p.principal)} · 이자 {formatKRW(p.interest)}{p.memo && ` · ${p.memo}`}
                </p>
              </div>
              <button onClick={() => handleDeletePayment(p.id)} aria-label="상환 기록 취소" className="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors shrink-0">
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {payOpen && (
        <LoanPaymentModal loan={loan} expected={dueThisMonth ? next : null} linkedItemName={linkedItem?.name}
          onClose={() => setPayOpen(false)} onSaved={async () => { if (expanded) await loadPayments() }} />
      )}
      {deleteOpen && (
        <Modal open onClose={() => setDeleteOpen(false)} title="대출 삭제">
          <p className="text-sm text-muted-foreground mb-4">
            &quot;{loan.name}&quot; 대출을 삭제하시겠습니까? 거래내역과 고정지출은 그대로 남습니다.
          </p>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteOpen(false)}>취소</Button>
            <Button variant="destructive" className="flex-1" onClick={handleDeleteLoan}>삭제</Button>
          </div>
        </Modal>
      )}
    </Card>
  )
}

function InfoRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-right font-medium">
        {value}
        {sub && <span className="block text-xs font-normal text-muted-foreground">{sub}</span>}
      </dd>
    </div>
  )
}
