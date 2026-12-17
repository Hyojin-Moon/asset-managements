import { getSavingsAccounts } from '@/lib/actions/savings'
import { getLoans, getMonthlyAssetFlow } from '@/lib/actions/loans'
import { getBudgetItems } from '@/lib/actions/budget'
import { todayKST } from '@/lib/utils/loan'
import { SavingsClient } from './savings-client'

export default async function SavingsPage() {
  const currentMonth = todayKST().slice(0, 7)
  const [accounts, loans, flow, expenseItems] = await Promise.all([
    getSavingsAccounts(),
    getLoans(),
    getMonthlyAssetFlow(currentMonth),
    getBudgetItems({ type: 'expense' }),
  ])
  return (
    <SavingsClient
      initialAccounts={accounts}
      loans={loans}
      flow={flow}
      expenseItems={expenseItems}
      currentMonth={currentMonth}
    />
  )
}
