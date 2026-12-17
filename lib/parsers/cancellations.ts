import type { ParsedCardRow } from './card-parser'

/** 명세서 한 줄. 취소 줄은 보통 금액이 음수이고 원래 승인과 승인번호가 같다 */
export interface CardLine extends Omit<ParsedCardRow, 'status'> {
  /** 취소 표시가 있거나 금액이 음수인 줄 */
  isCancel: boolean
  isNegative: boolean
}

/**
 * 취소 줄을 원래 승인과 짝지어 하나로 합친다.
 * 전액 취소는 status 'cancelled', 부분 취소는 남은 금액으로 'partial'이 된다.
 */
export function resolveCancellations(lines: CardLine[]): ParsedCardRow[] {
  const approvals = lines.filter((l) => !l.isCancel).map((line) => ({ line, net: line.amount }))
  const unmatched: CardLine[] = []

  for (const cancel of lines.filter((l) => l.isCancel)) {
    const origin = approvals.find(({ line, net }) =>
      net > 0 && (cancel.approvalNo
        ? line.approvalNo === cancel.approvalNo && line.merchantName === cancel.merchantName
        // 승인번호가 없으면 음수 금액일 때만 같은 가맹점·금액으로 찾는다
        : cancel.isNegative && line.merchantName === cancel.merchantName && net === cancel.amount))
    if (origin) origin.net -= cancel.amount
    else unmatched.push(cancel)
  }

  const toRow = (line: CardLine, amount: number, status: ParsedCardRow['status']): ParsedCardRow => ({
    transactionDate: line.transactionDate,
    merchantName: line.merchantName,
    approvalNo: line.approvalNo,
    isOverseas: line.isOverseas,
    originalData: line.originalData,
    amount,
    status,
  })

  return [
    ...approvals.map(({ line, net }) =>
      net <= 0 ? toRow(line, line.amount, 'cancelled')
        : toRow(line, net, net < line.amount ? 'partial' : 'normal')),
    // 원래 승인이 이 파일에 없는 취소 (지난 명세서의 결제)
    ...unmatched.map((line) => toRow(line, line.amount, 'cancelled')),
  ]
}
