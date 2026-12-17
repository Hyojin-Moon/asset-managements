import { getMonthlyReport } from '@/lib/actions/reports'
import { todayKST } from '@/lib/utils/loan'
import { MonthlyReportClient } from './monthly-report-client'

export default async function MonthlyReportPage() {
  const currentMonth = todayKST().slice(0, 7)

  const report = await getMonthlyReport(currentMonth)

  return <MonthlyReportClient initialData={report} />
}
