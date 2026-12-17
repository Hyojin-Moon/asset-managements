import { formatKRW } from '@/lib/utils/format'
import type { AssetFlowData } from '@/types'

/** 기간 동안의 저축·원금 상환·이자 */
export function AssetFlow({ flow, period }: { flow: AssetFlowData; period: string }) {
  const items = [
    { label: '저축', amount: flow.savings, className: 'bg-warm-bg border-warm-light text-warm-dark' },
    { label: '원금 상환', amount: flow.principal, className: 'bg-secondary-bg border-secondary-light text-secondary-dark' },
    { label: '이자', amount: flow.interest, className: 'bg-muted border-border text-foreground' },
  ]
  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map((item) => (
        <div key={item.label} className={`rounded-2xl border-2 px-3 sm:px-4 py-3 min-w-0 ${item.className}`}>
          <p className="text-xs opacity-80">{period} {item.label}</p>
          <p className="text-sm sm:text-base font-bold">{formatKRW(item.amount)}</p>
        </div>
      ))}
    </div>
  )
}
