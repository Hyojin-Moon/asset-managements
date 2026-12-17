import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { AssetSummary } from '@/components/assets/asset-summary'
import { AssetFlow } from '@/components/assets/asset-flow'
import { formatKRW } from '@/lib/utils/format'
import { PERSON_EMOJI } from '@/lib/utils/constants'
import type { ReportAssetData } from '@/types'

/** 월간·분기·연간 리포트 공통: 기간 동안의 저축·상환과 현재 자산 현황 */
export function ReportAssetSection({ data, period }: { data: ReportAssetData; period: string }) {
  const { accounts, assets, loans, flow } = data
  if (accounts.length === 0 && assets.length === 0 && loans.length === 0) return null

  // 목표가 없는 계좌를 섞으면 달성률이 부풀려지므로 목표가 있는 계좌만 보여준다
  const goals = accounts.filter((a) => a.target_amount > 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>자산 현황</CardTitle>
        <span className="text-xs text-muted-foreground">잔액은 현재 기준</span>
      </CardHeader>
      <CardContent className="space-y-4">
        <AssetFlow flow={flow} period={period} />
        <AssetSummary accounts={accounts} assets={assets} loans={loans} />
        {goals.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-medium">저축 목표</p>
            {goals.map((account) => {
              const percent = (account.current_balance / account.target_amount) * 100
              return (
                <div key={account.id}>
                  <div className="flex justify-between gap-3 text-sm mb-1">
                    <span className="truncate">{PERSON_EMOJI[account.person_type]} {account.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatKRW(account.current_balance)} / {formatKRW(account.target_amount)} · <strong className="text-warm-dark">{percent.toFixed(1)}%</strong>
                    </span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-warm rounded-full transition-all duration-500" style={{ width: `${Math.min(percent, 100)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
