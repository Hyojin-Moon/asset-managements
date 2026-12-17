import { getMonthlyTotals, getRecentTransactions } from '@/lib/actions/transactions'
import { getBudgetItems } from '@/lib/actions/budget'
import { getSavingsAccounts } from '@/lib/actions/savings'
import { getAssets } from '@/lib/actions/assets'
import { getLoans } from '@/lib/actions/loans'
import { todayKST } from '@/lib/utils/loan'
import { DashboardClient } from './dashboard-client'

export default async function DashboardPage() {
  const currentMonth = todayKST().slice(0, 7)

  const [totals, recentTx, incomeItems, expenseItems, savingsAccounts, assets, loans] = await Promise.all([
    getMonthlyTotals(currentMonth),
    getRecentTransactions(5, currentMonth),
    getBudgetItems({ type: 'income', month: currentMonth }),
    getBudgetItems({ type: 'expense', month: currentMonth }),
    getSavingsAccounts(),
    getAssets(),
    getLoans(),
  ])

  const budgetIncome = incomeItems.reduce((s, i) => s + i.amount, 0)
  const budgetExpense = expenseItems.reduce((s, i) => s + i.amount, 0)

  return (
    <DashboardClient
      initialMonth={currentMonth}
      initialTotals={totals}
      initialRecentTx={recentTx}
      budgetIncome={budgetIncome}
      budgetExpense={budgetExpense}
      savingsAccounts={savingsAccounts}
      assets={assets}
      loans={loans}
    />
  )
}
