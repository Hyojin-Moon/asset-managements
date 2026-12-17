import { todayKST } from '@/lib/utils/loan'
import { getTransactions } from '@/lib/actions/transactions'
import { getBudgetItems } from '@/lib/actions/budget'
import { monthlyLimit } from '@/lib/utils/category-limit'
import { getCategories } from '@/lib/actions/categories'
import { TransactionsClient } from './transactions-client'

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>
}) {
  const { month = todayKST().slice(0, 7) } = await searchParams

  // 한 달 전체를 불러와 검색·필터·묶기를 화면에서 바로 처리한다
  const [{ data: transactions, count }, categories, dueItems] = await Promise.all([
    getTransactions({ month, pageSize: 1000 }),
    getCategories(),
    getBudgetItems({ type: 'expense', month }),
  ])

  return (
    <TransactionsClient
      transactions={transactions}
      categories={categories}
      totalCount={count}
      currentMonth={month}
      limits={Object.fromEntries(categories.map((c) => [c.id, monthlyLimit(c, dueItems)]))}
    />
  )
}
