import { getYearlyReport } from '@/lib/actions/reports'
import { todayKST } from '@/lib/utils/loan'
import { YearlyReportClient } from './yearly-report-client'

export default async function YearlyReportPage() {
  const year = Number(todayKST().slice(0, 4))
  const report = await getYearlyReport(year)

  return <YearlyReportClient initialData={report} />
}
