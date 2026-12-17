import { getQuarterlyReport } from '@/lib/actions/reports'
import { getQuarter } from '@/lib/utils/date'
import { todayKST } from '@/lib/utils/loan'
import { QuarterlyReportClient } from './quarterly-report-client'

export default async function QuarterlyReportPage() {
  const [year, month] = todayKST().split('-').map(Number)
  const quarter = getQuarter(new Date(year, month - 1, 1))

  const report = await getQuarterlyReport(year, quarter)

  return <QuarterlyReportClient initialData={report} />
}
