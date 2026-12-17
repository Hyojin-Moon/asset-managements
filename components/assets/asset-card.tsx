'use client'

import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { deleteAsset, getAssetValuations } from '@/lib/actions/assets'
import { formatKRW } from '@/lib/utils/format'
import { ASSET_KINDS } from '@/lib/utils/constants'
import { ChevronDown, ChevronUp, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Asset, AssetValuation, Loan } from '@/types'

interface AssetCardProps {
  asset: Asset
  linkedLoans: Loan[]
  onEdit: () => void
}

export function AssetCard({ asset, linkedLoans, onEdit }: AssetCardProps) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  // 펼쳤을 때만 불러온다 (null = 접힘)
  const [valuations, setValuations] = useState<AssetValuation[] | null>(null)

  const debt = linkedLoans.reduce((s, l) => s + l.current_balance, 0)
  const equity = asset.value - debt
  const share = asset.value > 0 ? Math.min(Math.max((equity / asset.value) * 100, 0), 100) : 0

  async function handleDelete() {
    const result = await deleteAsset(asset.id)
    if (result.success) toast.success('자산이 삭제되었습니다')
    else toast.error(result.error || '삭제에 실패했습니다')
    setDeleteOpen(false)
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold truncate">{ASSET_KINDS[asset.kind].emoji} {asset.name}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            시세 <strong className="text-foreground">{formatKRW(asset.value)}</strong> · {asset.valued_on} 기준
            {asset.description && ` · ${asset.description}`}
          </p>
          {asset.purchase_price && (
            <p className="text-xs text-muted-foreground mt-0.5">
              매입가 {formatKRW(asset.purchase_price)}
              {asset.value !== asset.purchase_price && (
                <span className="font-medium text-foreground"> · {asset.value > asset.purchase_price && '+'}{formatKRW(asset.value - asset.purchase_price)}</span>
              )}
            </p>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={onEdit} aria-label={`${asset.name} 수정`} className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setDeleteOpen(true)} aria-label={`${asset.name} 삭제`} className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="h-4 bg-primary-light/40 rounded-full overflow-hidden mb-2">
        <div className="h-full bg-accent rounded-full transition-all duration-500" style={{ width: `${share}%` }} />
      </div>
      <div className="flex justify-between gap-4 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">내 몫 {share.toFixed(1)}%</p>
          <p className="text-lg font-bold text-accent-dark">{formatKRW(equity)}</p>
        </div>
        {linkedLoans.length > 0 && (
          <div className="text-right min-w-0">
            <p className="text-xs text-muted-foreground truncate">{linkedLoans.map((l) => l.name).join(', ')}</p>
            <p className="text-lg font-bold text-primary-dark">{formatKRW(debt)}</p>
          </div>
        )}
      </div>

      <button
        onClick={async () => setValuations(valuations ? null : await getAssetValuations(asset.id))}
        className="mt-2 ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        시세 기록 {valuations ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {valuations && (
        <ul className="mt-3 pt-3 border-t-2 border-border space-y-2 text-sm">
          {valuations.map((v, i) => {
            const prev = valuations[i + 1]
            return (
              <li key={v.id} className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground w-20 shrink-0">{v.valued_on}</span>
                <span className="font-medium">{formatKRW(v.value)}</span>
                {prev && <span className="text-xs text-muted-foreground">{v.value > prev.value && '+'}{formatKRW(v.value - prev.value)}</span>}
              </li>
            )
          })}
        </ul>
      )}

      {deleteOpen && (
        <Modal open onClose={() => setDeleteOpen(false)} title="자산 삭제">
          <p className="text-sm text-muted-foreground mb-4">
            &quot;{asset.name}&quot; 자산을 삭제하시겠습니까? 연결된 대출은 그대로 남습니다.
          </p>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteOpen(false)}>취소</Button>
            <Button variant="destructive" className="flex-1" onClick={handleDelete}>삭제</Button>
          </div>
        </Modal>
      )}
    </Card>
  )
}
