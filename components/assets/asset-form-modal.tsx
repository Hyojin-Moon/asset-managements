'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatAmountInput, parseAmountInput } from '@/components/loans/loan-form-modal'
import { saveAsset } from '@/lib/actions/assets'
import { formatKRW } from '@/lib/utils/format'
import { ASSET_KINDS, PERSON_TYPES, PERSON_EMOJI } from '@/lib/utils/constants'
import { toast } from 'sonner'
import type { Asset, AssetKind, Loan, PersonType } from '@/types'

interface AssetFormModalProps {
  onClose: () => void
  editAsset: Asset | null
  /** 다른 자산에 연결되지 않은 대출 */
  loans: Loan[]
}

export function AssetFormModal({ onClose, editAsset, loans }: AssetFormModalProps) {
  const [pending, setPending] = useState(false)
  const [form, setForm] = useState({
    name: editAsset?.name ?? '',
    kind: editAsset?.kind ?? ('home' as AssetKind),
    person_type: editAsset?.person_type ?? ('공통' as PersonType),
    purchase_price: editAsset?.purchase_price ? editAsset.purchase_price.toLocaleString() : '',
    value: editAsset ? editAsset.value.toLocaleString() : '',
    description: editAsset?.description ?? '',
    loan_ids: editAsset ? loans.filter((l) => l.asset_id === editAsset.id).map((l) => l.id) : [],
  })
  const update = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    const purchasePrice = parseAmountInput(form.purchase_price)
    const result = await saveAsset(editAsset?.id ?? null, {
      name: form.name,
      kind: form.kind,
      person_type: form.person_type,
      purchase_price: purchasePrice || null,
      value: form.value ? parseAmountInput(form.value) : purchasePrice,
      description: form.description || null,
      loan_ids: form.loan_ids,
    })
    if (result.success) {
      toast.success(editAsset ? '수정되었습니다' : '추가되었습니다')
      onClose()
    } else {
      toast.error(result.error || '오류가 발생했습니다')
    }
    setPending(false)
  }

  return (
    <Modal open onClose={onClose} title={editAsset ? '자산 수정' : '자산 추가'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input id="asset_name" label="자산명" placeholder="예: 우리집" value={form.name}
          onChange={(e) => update({ name: e.target.value })} required />
        <div className="grid grid-cols-2 gap-3">
          <Select id="asset_kind" label="종류" value={form.kind}
            options={(Object.keys(ASSET_KINDS) as AssetKind[]).map((k) => ({ value: k, label: `${ASSET_KINDS[k].emoji} ${ASSET_KINDS[k].label}` }))}
            onChange={(e) => update({ kind: e.target.value as AssetKind })} />
          <Select id="asset_person" label="인물" value={form.person_type}
            options={PERSON_TYPES.map((p) => ({ value: p, label: `${PERSON_EMOJI[p]} ${p}` }))}
            onChange={(e) => update({ person_type: e.target.value as PersonType })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input id="asset_purchase_price" label="매입가 (원)" inputMode="numeric" placeholder="0" value={form.purchase_price}
            onChange={(e) => {
              const amount = formatAmountInput(e.target.value)
              // 시세를 따로 고치지 않았으면 매입가와 함께 맞춘다
              update(form.value === form.purchase_price
                ? { purchase_price: amount, value: amount }
                : { purchase_price: amount })
            }} />
          <Input id="asset_value" label="현재 시세 (원)" inputMode="numeric" placeholder="매입가와 동일" value={form.value}
            onChange={(e) => update({ value: formatAmountInput(e.target.value) })} />
        </div>
        {loans.length > 0 && (
          <fieldset>
            <legend className="text-sm font-medium text-foreground/80 mb-1.5">이 자산의 대출 (선택)</legend>
            <div className="space-y-2">
              {loans.map((loan) => (
                <label key={loan.id} className="flex items-center gap-3 p-3 rounded-xl border-2 border-border cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={form.loan_ids.includes(loan.id)}
                    onChange={(e) => update({
                      loan_ids: e.target.checked
                        ? [...form.loan_ids, loan.id]
                        : form.loan_ids.filter((id) => id !== loan.id),
                    })}
                    className="h-4 w-4 rounded accent-primary"
                  />
                  <span className="flex-1 min-w-0 truncate">{loan.name}</span>
                  <span className="text-muted-foreground">{formatKRW(loan.current_balance)}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">시세에서 고른 대출의 잔액을 뺀 금액이 내 몫이 됩니다</p>
          </fieldset>
        )}
        <Input id="asset_description" label="메모 (선택)" value={form.description}
          onChange={(e) => update({ description: e.target.value })} />
        <div className="flex gap-3 mt-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>취소</Button>
          <Button type="submit" className="flex-1" disabled={pending}>{pending ? '저장 중...' : '저장'}</Button>
        </div>
      </form>
    </Modal>
  )
}
