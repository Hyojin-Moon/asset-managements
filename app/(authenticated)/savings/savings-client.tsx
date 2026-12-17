'use client'

import { useState } from 'react'
import { Header } from '@/components/layout/header'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { DateInput } from '@/components/ui/date-input'
import {
  getSavingsAccounts,
  createSavingsAccount,
  updateSavingsAccount,
  deleteSavingsAccount,
  getSavingsTransactions,
  createSavingsTransaction,
  deleteSavingsTransaction,
} from '@/lib/actions/savings'
import { AssetCard } from '@/components/assets/asset-card'
import { AssetFormModal } from '@/components/assets/asset-form-modal'
import { LoanCard } from '@/components/loans/loan-card'
import { LoanFormModal } from '@/components/loans/loan-form-modal'
import { cn } from '@/lib/utils/cn'
import { formatKRW } from '@/lib/utils/format'
import { PERSON_TYPES, PERSON_EMOJI, PERSON_BG_CLASSES } from '@/lib/utils/constants'
import { Plus, Pencil, Trash2, PiggyBank, Landmark, ChevronDown, ChevronUp, ArrowDownCircle, ArrowUpCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { Asset, BudgetItem, Loan, SavingsAccount, SavingsTransaction, PersonType, CreateSavingsAccountInput } from '@/types'

interface SavingsClientProps {
  initialAccounts: SavingsAccount[]
  loans: Loan[]
  assets: Asset[]
  flow: { savings: number; principal: number; interest: number; paidLoanIds: string[] }
  expenseItems: BudgetItem[]
  currentMonth: string
}

const TABS = ['전체', '저축', '대출'] as const

export function SavingsClient({ initialAccounts, loans, assets, flow, expenseItems, currentMonth }: SavingsClientProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('전체')
  const [loanFormOpen, setLoanFormOpen] = useState(false)
  const [editLoan, setEditLoan] = useState<Loan | null>(null)
  const [assetFormOpen, setAssetFormOpen] = useState(false)
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [accounts, setAccounts] = useState<SavingsAccount[]>(initialAccounts)
  const [formOpen, setFormOpen] = useState(false)
  const [editAccount, setEditAccount] = useState<SavingsAccount | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SavingsAccount | null>(null)
  const [txModalAccount, setTxModalAccount] = useState<{ account: SavingsAccount; type: 'deposit' | 'withdraw' } | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [transactions, setTransactions] = useState<Record<string, SavingsTransaction[]>>({})

  const totalSavings = accounts.reduce((s, a) => s + a.current_balance, 0)
  const totalLoans = loans.reduce((s, l) => s + l.current_balance, 0)

  const totalAssetValue = assets.reduce((s, a) => s + a.value, 0)
  const otherLoans = loans.filter((l) => !l.asset_id).reduce((s, l) => s + l.current_balance, 0)
  const assetEquity = totalAssetValue - (totalLoans - otherLoans)
  const grossAssets = totalSavings + totalAssetValue

  async function refresh() {
    const data = await getSavingsAccounts()
    setAccounts(data)
  }

  async function toggleExpand(accountId: string) {
    if (expandedId === accountId) {
      setExpandedId(null)
      return
    }
    setExpandedId(accountId)
    if (!transactions[accountId]) {
      const txs = await getSavingsTransactions(accountId)
      setTransactions((prev) => ({ ...prev, [accountId]: txs }))
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    const result = await deleteSavingsAccount(deleteTarget.id)
    if (result.success) {
      toast.success('계좌가 삭제되었습니다')
      setDeleteTarget(null)
      await refresh()
    } else {
      toast.error(result.error || '삭제에 실패했습니다')
    }
  }

  async function handleDeleteTx(txId: string, accountId: string) {
    const result = await deleteSavingsTransaction(txId)
    if (result.success) {
      toast.success('거래가 삭제되었습니다')
      const txs = await getSavingsTransactions(accountId)
      setTransactions((prev) => ({ ...prev, [accountId]: txs }))
      await refresh()
    } else {
      toast.error(result.error || '삭제에 실패했습니다')
    }
  }

  return (
    <div>
      <Header
        title="저축 · 대출"
        description="모은 돈과 집, 갚을 돈을 함께 관리합니다"
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => { setEditAsset(null); setAssetFormOpen(true) }}>
              <Plus className="h-4 w-4" /> 자산
            </Button>
            <Button variant="outline" onClick={() => { setEditLoan(null); setLoanFormOpen(true) }}>
              <Plus className="h-4 w-4" /> 대출
            </Button>
            <Button onClick={() => { setEditAccount(null); setFormOpen(true) }}>
              <Plus className="h-4 w-4" /> 저축
            </Button>
          </div>
        }
      />

      {/* 순자산 요약 */}
      <div className="rounded-2xl border-2 border-warm-light bg-warm-bg p-5 mb-6">
        <p className="text-sm text-warm-dark/70">순자산</p>
        <p className="text-2xl font-bold text-warm-dark">{formatKRW(grossAssets - totalLoans)}</p>
        <p className="text-xs text-warm-dark/70 mb-4">총자산 {formatKRW(grossAssets)} · 총대출 {formatKRW(totalLoans)}</p>
        {assets.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4 mb-4 border-b-2 border-warm-light/60">
            <SummaryItem label="저축" amount={totalSavings} />
            <SummaryItem label={assets.length === 1 ? `${assets[0].name} (내 몫)` : '자산 (내 몫)'} amount={assetEquity} />
            <SummaryItem label="기타 대출" amount={0 - otherLoans} />
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <SummaryItem label="이번 달 저축" amount={flow.savings} />
          <SummaryItem label="이번 달 원금 상환" amount={flow.principal} />
          <SummaryItem label="이번 달 이자" amount={flow.interest} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 border-2 ${
              tab === t
                ? 'bg-primary-bg border-primary-light text-primary-dark'
                : 'bg-surface border-border text-muted-foreground hover:border-border-hover'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* 자산 */}
      {tab === '전체' && (assets.length > 0 ? (
        <section className="mb-6">
          <SectionTitle title="자산" count={assets.length} amount={totalAssetValue} />
          <div className="space-y-4">
            {assets.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                linkedLoans={loans.filter((l) => l.asset_id === asset.id)}
                onEdit={() => { setEditAsset(asset); setAssetFormOpen(true) }}
              />
            ))}
          </div>
        </section>
      ) : (
        <button
          onClick={() => { setEditAsset(null); setAssetFormOpen(true) }}
          className="w-full mb-6 p-4 rounded-2xl border-2 border-dashed border-border text-sm text-muted-foreground hover:border-border-hover hover:text-foreground transition-colors"
        >
          🏠 집을 등록하면 대출을 뺀 내 몫까지 순자산에 보여드려요
        </button>
      ))}

      <div className={cn('grid gap-6 items-start', tab === '전체' && 'lg:grid-cols-2')}>
      {/* 저축 */}
      {tab !== '대출' && (
      <section className="min-w-0">
      <SectionTitle title="저축" count={accounts.length} amount={totalSavings} />
      {/* Account Cards */}
      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PiggyBank className="h-12 w-12" />}
            title="저축 계좌가 없어요"
            description="첫 저축 계좌를 등록해보세요"
            action={
              <Button size="sm" onClick={() => { setEditAccount(null); setFormOpen(true) }}>
                <Plus className="h-4 w-4" /> 추가하기
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {accounts.map((account) => {
            const progress = account.target_amount > 0
              ? Math.min((account.current_balance / account.target_amount) * 100, 100)
              : 0
            const isExpanded = expandedId === account.id
            const txList = transactions[account.id] ?? []

            return (
              <Card key={account.id} hover>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-base font-semibold truncate">{account.name}</h3>
                      <Badge className={PERSON_BG_CLASSES[account.person_type]}>
                        {PERSON_EMOJI[account.person_type]} {account.person_type}
                      </Badge>
                    </div>
                    {account.description && (
                      <p className="text-xs text-muted-foreground">{account.description}</p>
                    )}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => { setEditAccount(account); setFormOpen(true) }}
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(account)}
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                {account.target_amount > 0 && (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-muted-foreground">
                        {formatKRW(account.current_balance)}
                      </span>
                      <span className="text-muted-foreground">
                        {formatKRW(account.target_amount)}
                      </span>
                    </div>
                    <div className="h-4 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-warm rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(progress, 1)}%` }}
                      />
                    </div>
                    <div className="text-right text-xs font-medium text-warm-dark mt-1">
                      {progress.toFixed(1)}%
                    </div>
                  </div>
                )}

                {account.target_amount === 0 && (
                  <div className="mb-3">
                    <p className="text-sm font-semibold">{formatKRW(account.current_balance)}</p>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => setTxModalAccount({ account, type: 'deposit' })}
                  >
                    <ArrowDownCircle className="h-3.5 w-3.5" /> 입금
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setTxModalAccount({ account, type: 'withdraw' })}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" /> 출금
                  </Button>
                  <button
                    onClick={() => toggleExpand(account.id)}
                    className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    내역 {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Transaction History */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t-2 border-border">
                    {txList.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-3">거래 내역이 없습니다</p>
                    ) : (
                      <div className="space-y-2">
                        {txList.slice(0, 10).map((tx) => (
                          <div key={tx.id} className="flex items-center gap-3 text-sm">
                            <span className="text-xs text-muted-foreground w-20 shrink-0">
                              {tx.transaction_date}
                            </span>
                            <span className={`font-medium ${tx.amount > 0 ? 'text-accent-dark' : 'text-primary-dark'}`}>
                              {tx.amount > 0 ? '+' : ''}{formatKRW(tx.amount)}
                            </span>
                            <span className="text-xs text-muted-foreground flex-1 truncate">
                              {tx.description || '-'}
                            </span>
                            <button
                              onClick={() => handleDeleteTx(tx.id, account.id)}
                              className="h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      </section>
      )}

      {/* 대출 */}
      {tab !== '저축' && (
        <section className="min-w-0">
          <SectionTitle title="대출" count={loans.length} amount={totalLoans} />
          {loans.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Landmark className="h-12 w-12" />}
                title="등록한 대출이 없어요"
                description="대출을 등록하면 남은 원금과 이자를 관리할 수 있어요"
                action={
                  <Button size="sm" onClick={() => { setEditLoan(null); setLoanFormOpen(true) }}>
                    <Plus className="h-4 w-4" /> 추가하기
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {loans.map((loan) => (
                <LoanCard
                  key={loan.id}
                  loan={loan}
                  currentMonth={currentMonth}
                  paidThisMonth={flow.paidLoanIds.includes(loan.id)}
                  linkedItem={expenseItems.find((i) => i.id === loan.budget_item_id)}
                  onEdit={() => { setEditLoan(loan); setLoanFormOpen(true) }}
                />
              ))}
            </div>
          )}
        </section>
      )}
      </div>

      {assetFormOpen && (
        <AssetFormModal
          onClose={() => { setAssetFormOpen(false); setEditAsset(null) }}
          editAsset={editAsset}
          loans={loans.filter((l) => !l.asset_id || l.asset_id === editAsset?.id)}
        />
      )}

      {loanFormOpen && (
        <LoanFormModal
          onClose={() => { setLoanFormOpen(false); setEditLoan(null) }}
          editLoan={editLoan}
          budgetItems={expenseItems.filter((i) =>
            !loans.some((l) => l.budget_item_id === i.id && l.id !== editLoan?.id))}
        />
      )}

      {/* Account Form Modal */}
      {formOpen && (
        <AccountFormModal
          open
          onClose={() => { setFormOpen(false); setEditAccount(null) }}
          editAccount={editAccount}
          onSaved={refresh}
        />
      )}

      {/* Transaction Modal */}
      {txModalAccount && (
        <TransactionFormModal
          open={!!txModalAccount}
          onClose={() => setTxModalAccount(null)}
          account={txModalAccount.account}
          type={txModalAccount.type}
          onSaved={async () => {
            await refresh()
            const txs = await getSavingsTransactions(txModalAccount.account.id)
            setTransactions((prev) => ({ ...prev, [txModalAccount.account.id]: txs }))
          }}
        />
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="계좌 삭제">
          <p className="text-sm text-muted-foreground mb-4">
            &quot;{deleteTarget.name}&quot; 계좌를 삭제하시겠습니까?
          </p>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteTarget(null)}>
              취소
            </Button>
            <Button variant="destructive" className="flex-1" onClick={handleDelete}>
              삭제
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SectionTitle({ title, count, amount }: { title: string; count: number; amount: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-3 px-1">
      <h2 className="font-semibold">
        {title} <span className="text-xs font-normal text-muted-foreground">{count}건</span>
      </h2>
      <span className="text-sm font-semibold">{formatKRW(amount)}</span>
    </div>
  )
}

function SummaryItem({ label, amount }: { label: string; amount: number }) {
  return (
    <div>
      <p className="text-xs text-warm-dark/70">{label}</p>
      <p className="text-sm font-semibold text-warm-dark">{formatKRW(amount)}</p>
    </div>
  )
}

function AccountFormModal({
  open,
  onClose,
  editAccount,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  editAccount: SavingsAccount | null
  onSaved: () => Promise<void>
}) {
  const isEdit = !!editAccount
  const [pending, setPending] = useState(false)

  const [form, setForm] = useState(() => {
    if (editAccount) {
      return {
        name: editAccount.name,
        person_type: editAccount.person_type,
        target_amount: editAccount.target_amount > 0 ? editAccount.target_amount.toLocaleString() : '',
        description: editAccount.description || '',
      }
    }
    return {
      name: '',
      person_type: '공통' as PersonType,
      target_amount: '',
      description: '',
    }
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)

    if (!form.name) {
      toast.error('계좌명을 입력해주세요.')
      setPending(false)
      return
    }

    const targetAmount = parseInt(form.target_amount.replace(/,/g, ''), 10) || 0

    const payload: CreateSavingsAccountInput = {
      name: form.name,
      person_type: form.person_type,
      target_amount: targetAmount,
      description: form.description || undefined,
    }

    const result = isEdit
      ? await updateSavingsAccount(editAccount!.id, payload)
      : await createSavingsAccount(payload)

    if (result.success) {
      toast.success(isEdit ? '수정되었습니다' : '추가되었습니다')
      onClose()
      await onSaved()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }

    setPending(false)
  }

  const personOptions = PERSON_TYPES.map((p) => ({ value: p, label: `${PERSON_EMOJI[p]} ${p}` }))

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? '계좌 수정' : '계좌 추가'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          id="name"
          label="계좌명"
          placeholder="예: 비상금, 여행 적금"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />

        <Select
          id="person_type"
          label="인물"
          options={personOptions}
          value={form.person_type}
          onChange={(e) => setForm({ ...form, person_type: e.target.value as PersonType })}
        />

        <Input
          id="target_amount"
          label="목표 금액 (원)"
          type="text"
          inputMode="numeric"
          placeholder="0 (미설정 시 목표 없음)"
          value={form.target_amount}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9]/g, '')
            setForm({ ...form, target_amount: raw ? Number(raw).toLocaleString() : '' })
          }}
        />

        <Input
          id="description"
          label="설명 (선택)"
          placeholder="계좌에 대한 메모"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />

        <div className="flex gap-3 mt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" className="flex-1" disabled={pending}>
            {pending ? '저장 중...' : '저장'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function TransactionFormModal({
  open,
  onClose,
  account,
  type,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  account: SavingsAccount
  type: 'deposit' | 'withdraw'
  onSaved: () => Promise<void>
}) {
  const isDeposit = type === 'deposit'
  const [pending, setPending] = useState(false)
  const today = new Date().toISOString().slice(0, 10)

  const [form, setForm] = useState({
    amount: '',
    description: '',
    transaction_date: today,
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)

    const rawAmount = parseInt(form.amount.replace(/,/g, ''), 10)
    if (isNaN(rawAmount) || rawAmount <= 0) {
      toast.error('금액을 올바르게 입력해주세요.')
      setPending(false)
      return
    }

    const amount = isDeposit ? rawAmount : -rawAmount

    const result = await createSavingsTransaction({
      account_id: account.id,
      amount,
      description: form.description || undefined,
      transaction_date: form.transaction_date,
    })

    if (result.success) {
      toast.success(isDeposit ? '입금되었습니다' : '출금되었습니다')
      onClose()
      await onSaved()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }

    setPending(false)
  }

  return (
    <Modal open={open} onClose={onClose} title={`${account.name} - ${isDeposit ? '입금' : '출금'}`}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          id="amount"
          label="금액 (원)"
          type="text"
          inputMode="numeric"
          placeholder="0"
          value={form.amount}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9]/g, '')
            setForm({ ...form, amount: raw ? Number(raw).toLocaleString() : '' })
          }}
          required
        />

        <Input
          id="description"
          label="설명 (선택)"
          placeholder={isDeposit ? '예: 매월 적금' : '예: 비상 출금'}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />

        <DateInput
          id="transaction_date"
          label="날짜"
          value={form.transaction_date}
          onChange={(v) => setForm({ ...form, transaction_date: v })}
          required
        />

        <div className="flex gap-3 mt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            취소
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={pending}
            variant={isDeposit ? 'accent' : 'default'}
          >
            {pending ? '처리 중...' : isDeposit ? '입금' : '출금'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
