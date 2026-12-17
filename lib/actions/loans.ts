'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import type { ActionResult, Loan, LoanInput, LoanPayment } from '@/types'

function revalidateLoanPages() {
  for (const path of ['/savings', '/dashboard', '/transactions', '/reports/monthly', '/reports/quarterly', '/reports/yearly']) {
    revalidatePath(path)
  }
}

function toRow(data: LoanInput) {
  return { ...data, start_month: `${data.start_month}-01`, maturity_month: data.maturity_month && `${data.maturity_month}-01` }
}

function validate(data: LoanInput): string | null {
  if (!data.name.trim()) return '대출명을 입력해주세요.'
  if (!(data.principal_amount > 0)) return '대출 금액을 올바르게 입력해주세요.'
  if (!(data.current_balance >= 0) || data.current_balance > data.principal_amount) return '현재 잔액은 대출 금액보다 클 수 없습니다.'
  if (!(data.interest_rate >= 0 && data.interest_rate <= 100)) return '금리를 올바르게 입력해주세요.'
  if (!data.start_month) return '대출 시작월을 선택해주세요.'
  if (data.maturity_month === null) {
    if (data.repayment_type !== 'bullet') return '만기가 없는 대출은 이자만 내는 방식만 선택할 수 있습니다.'
  } else {
    if (!data.maturity_month) return "만기월을 선택하거나 '없음'을 눌러주세요."
    if (data.maturity_month <= data.start_month) return '만기월은 시작월보다 뒤여야 합니다.'
  }
  if (data.payment_day !== null && !(data.payment_day >= 1 && data.payment_day <= 31)) return '상환일은 1~31 사이로 입력해주세요.'
  return null
}

export async function getLoans(): Promise<Loan[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('loans')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('getLoans error:', error)
    return []
  }
  return data ?? []
}

export async function createLoan(data: LoanInput): Promise<ActionResult> {
  const invalid = validate(data)
  if (invalid) return { success: false, error: invalid }

  const supabase = await createClient()
  const { data: familyId } = await supabase.rpc('get_my_family_id')
  if (!familyId) return { success: false, error: '인증이 필요합니다.' }

  const { error } = await supabase.from('loans').insert({ ...toRow(data), family_id: familyId })
  if (error) return { success: false, error: error.message }

  revalidateLoanPages()
  return { success: true }
}

export async function updateLoan(id: string, data: LoanInput): Promise<ActionResult> {
  const invalid = validate(data)
  if (invalid) return { success: false, error: invalid }

  const supabase = await createClient()
  const { error } = await supabase.from('loans').update(toRow(data)).eq('id', id)
  if (error) return { success: false, error: error.message }

  revalidateLoanPages()
  return { success: true }
}

export async function deleteLoan(id: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.from('loans').update({ is_active: false }).eq('id', id)
  if (error) return { success: false, error: error.message }

  revalidateLoanPages()
  return { success: true }
}

export async function getLoanPayments(loanId: string): Promise<LoanPayment[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('loan_payments')
    .select('id, loan_id, principal, interest, payment_date, memo')
    .eq('loan_id', loanId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    console.error('getLoanPayments error:', error)
    return []
  }
  return data ?? []
}

export async function recordLoanPayment(data: {
  loan_id: string
  principal: number
  interest: number
  payment_date: string
  memo?: string
  add_transaction: boolean
}): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('record_loan_payment', {
    p_loan_id: data.loan_id,
    p_principal: data.principal,
    p_interest: data.interest,
    p_date: data.payment_date,
    p_memo: data.memo || null,
    p_add_transaction: data.add_transaction,
  })
  if (error) return { success: false, error: error.message }

  revalidateLoanPages()
  return { success: true }
}

export async function deleteLoanPayment(id: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('delete_loan_payment', { p_payment_id: id })
  if (error) return { success: false, error: error.message }

  revalidateLoanPages()
  return { success: true }
}

/** 해당 월의 저축 순입금액과 대출별 상환액 */
export async function getMonthlyAssetFlow(month: string) {
  const supabase = await createClient()
  const [y, m] = month.split('-').map(Number)
  const start = `${month}-01`
  const end = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`

  const [savings, payments] = await Promise.all([
    supabase.from('savings_transactions').select('amount').gte('transaction_date', start).lte('transaction_date', end),
    supabase.from('loan_payments').select('loan_id, principal, interest').gte('payment_date', start).lte('payment_date', end),
  ])

  const rows = payments.data ?? []
  return {
    savings: (savings.data ?? []).reduce((s, t) => s + t.amount, 0),
    principal: rows.reduce((s, p) => s + p.principal, 0),
    interest: rows.reduce((s, p) => s + p.interest, 0),
    // 이자를 낸 대출만 이번 달 정기 상환 완료로 본다 (중도상환 제외)
    paidLoanIds: [...new Set(rows.filter((p) => p.interest > 0).map((p) => p.loan_id as string))],
  }
}
