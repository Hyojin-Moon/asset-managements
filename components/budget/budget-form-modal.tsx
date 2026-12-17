'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { MonthInput } from '@/components/ui/month-input'
import { createBudgetItem, updateBudgetItem } from '@/lib/actions/budget'
import { PERSON_TYPES } from '@/lib/utils/constants'
import { toast } from 'sonner'
import type { TransactionType, PersonType, RecurrenceType, BudgetItem, ExpenseCategory } from '@/types'

interface BudgetFormModalProps {
  open: boolean
  onClose: () => void
  type: TransactionType
  editItem?: BudgetItem | null
  categories?: ExpenseCategory[]
}

export function BudgetFormModal({ open, onClose, type, editItem, categories }: BudgetFormModalProps) {
  const router = useRouter()
  const isEdit = !!editItem
  const isExpense = type === 'expense'
  const title = isEdit
    ? `${isExpense ? '지출' : '수입'} 항목 수정`
    : `${isExpense ? '지출' : '수입'} 항목 추가`

  const [pending, setPending] = useState(false)
  const [form, setForm] = useState(() => {
    if (editItem) {
      return {
        person_type: editItem.person_type,
        category_id: editItem.category_id || '',
        name: editItem.name,
        amount: String(editItem.amount),
        recurrence: editItem.recurrence,
        effective_from: editItem.effective_from.slice(0, 7),
        effective_until: editItem.effective_until?.slice(0, 7) || '',
        memo: editItem.memo || '',
        auto_generate: editItem.auto_generate ?? false,
        card_keywords: (editItem.card_keywords ?? []).join(', '),
      }
    }
    return {
      person_type: '공통' as PersonType,
      category_id: '',
      name: '',
      amount: '',
      recurrence: 'monthly' as RecurrenceType,
      effective_from: new Date().toISOString().slice(0, 7),
      effective_until: '',
      memo: '',
      auto_generate: false,
      card_keywords: '',
    }
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)

    const amount = parseInt(form.amount.replace(/,/g, ''), 10)
    if (!form.name || isNaN(amount) || amount <= 0) {
      toast.error('항목명과 금액을 올바르게 입력해주세요.')
      setPending(false)
      return
    }

    const payload = {
      type,
      person_type: form.person_type,
      category_id: form.category_id || undefined,
      name: form.name,
      amount,
      recurrence: form.recurrence,
      effective_from: form.effective_from,
      effective_until: form.effective_until || undefined,
      memo: form.memo || undefined,
      auto_generate: form.auto_generate,
      card_keywords: form.card_keywords.split(',').map((k) => k.trim()).filter(Boolean),
    }

    const result = isEdit
      ? await updateBudgetItem(editItem!.id, payload)
      : await createBudgetItem(payload)

    if (result.success) {
      toast.success(isEdit ? '수정되었습니다' : '추가되었습니다')
      onClose()
      router.refresh()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }

    setPending(false)
  }

  const personOptions = PERSON_TYPES.map((p) => ({ value: p, label: p }))
  const categoryOptions = (categories ?? []).map((c) => ({ value: c.id, label: c.name }))
  const recurrenceOptions = [
    { value: 'monthly', label: '매월' },
    { value: 'yearly', label: '매년' },
    { value: 'one_time', label: '일회성' },
  ]

  const startLabel = { monthly: '시작월', yearly: '첫 결제월', one_time: '해당월' }[form.recurrence]
  const autoLabel = {
    monthly: '매월',
    yearly: `매년 ${Number(form.effective_from.slice(5, 7))}월에`,
    one_time: '해당월에',
  }[form.recurrence]

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Select
          id="person_type"
          label="인물"
          options={personOptions}
          value={form.person_type}
          onChange={(e) => setForm({ ...form, person_type: e.target.value as PersonType })}
        />

        {isExpense && (
          <Select
            id="category_id"
            label="카테고리"
            options={categoryOptions}
            placeholder="선택하세요"
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
          />
        )}

        <Input
          id="name"
          label="항목명"
          placeholder={isExpense ? '예: 월세, 보험료' : '예: 급여, 부수입'}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />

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

        <Select
          id="recurrence"
          label="반복"
          options={recurrenceOptions}
          value={form.recurrence}
          onChange={(e) => setForm({ ...form, recurrence: e.target.value as RecurrenceType })}
        />

        <div className="grid grid-cols-2 gap-3">
          <MonthInput
            id="effective_from"
            label={startLabel}
            value={form.effective_from}
            onChange={(v) => setForm({ ...form, effective_from: v })}
            required
          />
          <MonthInput
            id="effective_until"
            label="종료월 (선택)"
            value={form.effective_until}
            onChange={(v) => setForm({ ...form, effective_until: v })}
            placeholder="무기한"
            clearable
          />
        </div>

        {isExpense && (
          <div>
            <Input
              id="card_keywords"
              label="카드 가맹점 키워드 (선택)"
              placeholder="예: 아파트관리비"
              value={form.card_keywords}
              onChange={(e) => setForm({ ...form, card_keywords: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              카드 명세서에 이 이름이 있으면 그 달 금액을 실제 금액으로 바꿉니다. 여러 개는 쉼표로 구분하세요
            </p>
          </div>
        )}

        <Input
          id="memo"
          label="메모 (선택)"
          placeholder="메모"
          value={form.memo}
          onChange={(e) => setForm({ ...form, memo: e.target.value })}
        />

        <label className="flex items-center gap-3 p-3 rounded-xl bg-accent-bg/50 cursor-pointer hover:bg-accent-bg transition-colors">
          <input
            type="checkbox"
            checked={form.auto_generate}
            onChange={(e) => setForm({ ...form, auto_generate: e.target.checked })}
            className="h-4 w-4 rounded accent-accent"
          />
          <div className="flex-1">
            <span className="text-sm font-medium">거래내역에 {autoLabel} 추가하기</span>
            <p className="text-xs text-muted-foreground mt-0.5">
              체크하면 해당 항목이 {autoLabel} 거래내역에 자동으로 추가됩니다
            </p>
          </div>
        </label>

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
