import { getBudgetItems } from '@/lib/actions/budget'
import { getOtherIncomes } from '@/lib/actions/transactions'
import { IncomeClient } from './income-client'

export default async function IncomePage() {
  const [items, otherIncomes] = await Promise.all([getBudgetItems({ type: 'income' }), getOtherIncomes()])

  const itemsKey = items.map((item) => `${item.id}:${item.updated_at}:${item.sort_order}`).join('|')
  return <IncomeClient key={itemsKey} items={items} otherIncomes={otherIncomes} />
}
