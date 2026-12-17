import { formatKRW } from '@/lib/utils/format'
import type { Asset, Loan, SavingsAccount } from '@/types'

interface AssetSummaryProps {
  accounts: SavingsAccount[]
  assets: Asset[]
  loans: Loan[]
}

/** 가진 자산과 갚을 대출을 나란히 보여준다. 차액(순자산)은 보조로만 표시 */
export function AssetSummary({ accounts, assets, loans }: AssetSummaryProps) {
  const savings = accounts.reduce((s, a) => s + a.current_balance, 0)
  const owned = savings + assets.reduce((s, a) => s + a.value, 0)
  const debt = loans.reduce((s, l) => s + l.current_balance, 0)

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Block
          label="내 자산"
          total={owned}
          className="bg-accent-bg border-accent-light text-accent-dark"
          rows={[{ name: '저축', amount: savings }, ...assets.map((a) => ({ name: a.name, amount: a.value }))]}
        />
        <Block
          label="갚을 대출"
          total={debt}
          className="bg-primary-bg border-primary-light text-primary-dark"
          rows={loans.map((l) => ({ name: l.name, amount: l.current_balance }))}
        />
      </div>
      {debt > 0 && (
        <p className="text-right text-xs text-muted-foreground mt-2 px-1">대출을 빼면 {formatKRW(owned - debt)}</p>
      )}
    </div>
  )
}

function Block({ label, total, rows, className }: {
  label: string
  total: number
  rows: { name: string; amount: number }[]
  className: string
}) {
  return (
    <div className={`rounded-2xl border-2 p-4 ${className}`}>
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="text-2xl font-bold mb-2">{formatKRW(total)}</p>
      <ul className="space-y-1 text-xs">
        {rows.map((row, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="truncate opacity-80">{row.name}</span>
            <span className="font-medium shrink-0">{formatKRW(row.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
