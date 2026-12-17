import type { Loan, RepaymentType } from '@/types'

export const REPAYMENT_LABELS: Record<RepaymentType, string> = {
  equal_payment: '원리금균등',
  equal_principal: '원금균등',
  bullet: '만기일시',
}

export function repaymentLabel(loan: Pick<Loan, 'repayment_type' | 'maturity_month'>): string {
  return loan.maturity_month ? REPAYMENT_LABELS[loan.repayment_type] : '이자만 납부'
}

/** 한국 시간 기준 오늘 (YYYY-MM-DD) */
export function todayKST(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1
}

function monthString(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

type LoanTerms = Pick<Loan,
  'current_balance' | 'interest_rate' | 'repayment_type' | 'start_month' | 'maturity_month' | 'grace_months'>

export interface ScheduledPayment {
  month: string
  principal: number
  interest: number
  total: number
}

/**
 * 현재 잔액 기준 예상 상환표. 첫 상환은 대출 시작 다음 달이며, 거치기간에는 이자만 낸다.
 * 만기가 없으면 끝나는 시점을 알 수 없으므로 다음 한 달치 이자만 반환한다.
 * 은행 실제 금액과는 일할 계산·금리 변동으로 차이가 날 수 있다.
 */
export function buildSchedule(loan: LoanTerms, fromMonth: string): ScheduledPayment[] {
  const start = monthIndex(loan.start_month)
  const rate = loan.interest_rate / 100 / 12
  const schedule: ScheduledPayment[] = []
  let balance = loan.current_balance

  if (!loan.maturity_month) {
    if (balance <= 0) return []
    const interest = Math.round(balance * rate)
    return [{ month: monthString(Math.max(monthIndex(fromMonth), start + 1)), principal: 0, interest, total: interest }]
  }
  const maturity = monthIndex(loan.maturity_month)

  for (let m = Math.max(monthIndex(fromMonth), start + 1); balance > 0; m++) {
    const interest = Math.round(balance * rate)
    const remaining = maturity - m + 1
    let principal: number

    if (remaining <= 1) principal = balance
    else if (loan.repayment_type === 'bullet' || m - start <= loan.grace_months) principal = 0
    else if (loan.repayment_type === 'equal_principal' || rate === 0) principal = Math.round(balance / remaining)
    else principal = Math.round((balance * rate) / (1 - Math.pow(1 + rate, -remaining))) - interest

    principal = Math.min(Math.max(principal, 0), balance)
    schedule.push({ month: monthString(m), principal, interest, total: principal + interest })
    balance -= principal
  }
  return schedule
}

export function summarizeLoan(loan: LoanTerms, currentMonth: string, paidThisMonth: boolean) {
  const from = paidThisMonth ? monthString(monthIndex(currentMonth) + 1) : currentMonth
  const schedule = buildSchedule(loan, from)
  const next = schedule[0] ?? null
  // 이자만 내다가 원금 상환이 시작되는 달 (만기일시는 만기월)
  const principalStart = next && next.principal === 0
    ? schedule.find((p) => p.principal > 0) ?? null
    : null
  return {
    next,
    principalStart,
    // 만기가 없으면 총 이자를 계산할 수 없다
    remainingInterest: loan.maturity_month ? schedule.reduce((s, p) => s + p.interest, 0) : null,
  }
}
