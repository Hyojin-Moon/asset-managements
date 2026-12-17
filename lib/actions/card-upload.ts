'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import * as XLSX from 'xlsx'
import { parseCardStatement } from '@/lib/parsers/card-parser'
import { matchBudgetItem } from '@/lib/utils/card-match'
import type { ActionResult, CardProvider, PersonType } from '@/types'

async function getFamilyId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { familyId: null, userId: null }
  const { data: profile } = await supabase
    .from('profiles')
    .select('family_id')
    .eq('id', user.id)
    .single()
  return { familyId: profile?.family_id ?? null, userId: user.id }
}

/**
 * 카드 명세서 업로드 및 파싱
 */
export async function uploadCardStatement(formData: FormData): Promise<ActionResult & { importId?: string }> {
  const file = formData.get('file') as File
  const cardProvider = formData.get('card_provider') as CardProvider
  const personType = formData.get('person_type') as PersonType
  const statementMonth = formData.get('statement_month') as string

  if (!file || !cardProvider || !personType || !statementMonth) {
    return { success: false, error: '모든 필드를 입력해주세요.' }
  }

  const supabase = await createClient()
  const { familyId, userId } = await getFamilyId()
  if (!familyId) return { success: false, error: '인증이 필요합니다.' }

  // 1. 엑셀 파싱
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })

  // 여러 시트에서 파싱 시도 → 가장 많은 행을 반환하는 시트 사용
  let bestRows: ReturnType<typeof parseCardStatement> = { rows: [], detectedProvider: 'other' }
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    const sheetData = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as unknown[][]
    const result = parseCardStatement(sheetData, cardProvider !== 'other' ? cardProvider : undefined)
    if (result.rows.length > bestRows.rows.length) {
      bestRows = result
    }
  }

  const { rows: parsedRows, detectedProvider } = bestRows

  if (parsedRows.length === 0) {
    return { success: false, error: '파싱된 거래가 없습니다. 엑셀 형식을 확인해주세요.' }
  }

  // 2. 고정지출·카테고리 매칭, 이전 업로드와 비교
  const approvalNos = [...new Set(parsedRows.flatMap((row) => row.approvalNo ?? []))]
  const [{ data: rules }, { data: items }, { data: previousRows, error: previousError }] = await Promise.all([
    supabase
      .from('category_mapping_rules')
      .select('keyword, category_id, priority')
      .order('priority', { ascending: false }),
    supabase
      .from('budget_items')
      .select('id, person_type, category_id, card_keywords')
      .eq('type', 'expense')
      .eq('is_active', true),
    supabase
      .from('card_statement_rows')
      .select('id, approval_no, transaction_date, card_statement_imports(status)')
      .in('approval_no', approvalNos),
  ])
  // 중복 여부를 모르는 채로 저장하면 거래가 두 번 등록될 수 있다
  if (previousError) return { success: false, error: previousError.message }

  // 실제 거래가 남아 있는 행만 취소·금액 수정 대상이 된다
  const previousIds = (previousRows ?? []).map((row) => row.id)
  const { data: registered, error: registeredError } = await supabase
    .from('transactions')
    .select('card_statement_row_id, amount')
    .in('card_statement_row_id', previousIds)
  if (registeredError) return { success: false, error: registeredError.message }
  const registeredAmounts = new Map((registered ?? []).map((tx) => [tx.card_statement_row_id as string, tx.amount as number]))

  // 이전 업로드의 거래를 모두 지우고 다시 올리는 경우에는 중복으로 보지 않는다
  const hasLivePrevious = registeredAmounts.size > 0 || (previousRows ?? []).some((row) =>
    ((row.card_statement_imports as unknown) as { status: string } | null)?.status === 'reviewing')

  const rowsToSave = parsedRows.map((row) => {
    const previous = row.approvalNo
      ? (previousRows ?? []).filter((p) => p.approval_no === row.approvalNo && p.transaction_date === row.transactionDate)
      : []
    const registeredRow = previous.find((p) => registeredAmounts.has(p.id))
    const item = matchBudgetItem(row.merchantName, personType, items ?? [])

    let excludeReason: 'cancelled' | 'duplicate' | 'partial' | null = null
    if (row.status === 'cancelled') excludeReason = 'cancelled'
    else if (registeredRow && row.status === 'partial' && registeredAmounts.get(registeredRow.id) !== row.amount) excludeReason = 'partial'
    else if (previous.length > 0 && hasLivePrevious) excludeReason = 'duplicate'

    const categoryId = item?.category_id ?? matchMerchant(row.merchantName, rules ?? [])
    return {
      transaction_date: row.transactionDate,
      merchant_name: row.merchantName,
      amount: row.amount,
      approval_no: row.approvalNo ?? null,
      category_id: categoryId,
      budget_item_id: item?.id ?? null,
      is_matched: !!categoryId || !!item,
      is_excluded: excludeReason !== null,
      exclude_reason: excludeReason,
      adjusts_row_id: excludeReason === 'cancelled' || excludeReason === 'partial' ? registeredRow?.id ?? null : null,
      original_data: row.originalData,
    }
  })
  const matchedCount = rowsToSave.filter((row) => row.is_matched && !row.is_excluded).length

  // 3. import 레코드 생성
  const { data: importRecord, error: importError } = await supabase
    .from('card_statement_imports')
    .insert({
      family_id: familyId,
      card_provider: detectedProvider,
      person_type: personType,
      statement_month: `${statementMonth}-01`,
      file_name: file.name,
      total_rows: parsedRows.length,
      matched_rows: matchedCount,
      status: 'reviewing',
      uploaded_by: userId,
    })
    .select('id')
    .single()

  if (importError || !importRecord) {
    return { success: false, error: importError?.message || '업로드 실패' }
  }

  // 4. 파싱된 행 저장
  const cardRows = rowsToSave.map((row) => ({ ...row, import_id: importRecord.id, family_id: familyId }))

  const { error: rowsError } = await supabase
    .from('card_statement_rows')
    .insert(cardRows)

  if (rowsError) {
    return { success: false, error: rowsError.message }
  }

  revalidatePath('/card-upload')
  return { success: true, importId: importRecord.id }
}

/**
 * 가맹점명으로 카테고리 매칭
 */
function matchMerchant(
  merchantName: string,
  rules: { keyword: string; category_id: string; priority: number }[]
): string | null {
  const lower = merchantName.toLowerCase()
  for (const rule of rules) {
    if (lower.includes(rule.keyword.toLowerCase())) {
      return rule.category_id
    }
  }
  return null
}

/**
 * import 상세 조회
 */
export async function getCardImportDetail(importId: string) {
  const supabase = await createClient()

  const [{ data: importData }, { data: rows }] = await Promise.all([
    supabase
      .from('card_statement_imports')
      .select('*')
      .eq('id', importId)
      .single(),
    supabase
      .from('card_statement_rows')
      .select('*, expense_categories(name)')
      .eq('import_id', importId)
      .order('transaction_date', { ascending: true })
      .order('created_at', { ascending: true }),
  ])

  const mappedRows = (rows ?? []).map((row) => ({
    ...row,
    category_name: ((row.expense_categories as unknown) as { name: string } | null)?.name ?? null,
  }))

  return { importData, rows: mappedRows }
}

/**
 * 개별 행 카테고리 수정
 */
export async function updateCardRowCategory(
  rowId: string,
  categoryId: string
): Promise<ActionResult> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('card_statement_rows')
    .update({ category_id: categoryId, is_matched: true })
    .eq('id', rowId)

  if (error) return { success: false, error: error.message }
  revalidatePath('/card-upload')
  return { success: true }
}

/**
 * 카드 행을 고정지출에 연결 (null이면 해제)
 */
export async function linkCardRow(rowId: string, budgetItemId: string | null, categoryId?: string | null): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('card_statement_rows')
    .update({ budget_item_id: budgetItemId, ...(categoryId && { category_id: categoryId, is_matched: true }) })
    .eq('id', rowId)

  if (error) return { success: false, error: error.message }
  revalidatePath('/card-upload')
  return { success: true }
}

/**
 * 고정지출에 카드 가맹점 키워드 추가
 */
export async function addCardKeyword(budgetItemId: string, keyword: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data: item, error: fetchError } = await supabase
    .from('budget_items')
    .select('card_keywords')
    .eq('id', budgetItemId)
    .single()
  if (fetchError || !item) return { success: false, error: '고정지출을 찾을 수 없습니다.' }

  const { error } = await supabase
    .from('budget_items')
    .update({ card_keywords: [...new Set([...item.card_keywords, keyword])] })
    .eq('id', budgetItemId)
  if (error) return { success: false, error: error.message }

  revalidatePath('/expenses')
  return { success: true }
}

/**
 * 행 제외 토글
 */
export async function toggleCardRowExclusion(rowId: string, excluded: boolean): Promise<ActionResult> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('card_statement_rows')
    .update({ is_excluded: excluded })
    .eq('id', rowId)

  if (error) return { success: false, error: error.message }
  revalidatePath('/card-upload')
  return { success: true }
}

/**
 * 카드 명세서 확정 → 거래내역 변환
 */
export async function confirmCardImport(importId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('confirm_card_import', { p_import_id: importId })
  if (error) return { success: false, error: error.message }

  revalidatePath('/card-upload')
  revalidatePath('/transactions')
  revalidatePath('/dashboard')
  return { success: true }
}

/**
 * 자동분류 규칙 저장
 */
export async function saveMappingRule(data: {
  keyword: string
  categoryId: string
}): Promise<ActionResult> {
  const supabase = await createClient()
  const { familyId } = await getFamilyId()
  if (!familyId) return { success: false, error: '인증이 필요합니다.' }

  const { error } = await supabase
    .from('category_mapping_rules')
    .upsert({
      family_id: familyId,
      keyword: data.keyword,
      category_id: data.categoryId,
      priority: 10,
    }, { onConflict: 'family_id,keyword' })

  if (error) return { success: false, error: error.message }
  revalidatePath('/card-upload')
  revalidatePath('/settings')
  return { success: true }
}

/**
 * 리뷰중인 카드 명세서 삭제
 */
export async function deleteCardImport(importId: string): Promise<ActionResult> {
  const supabase = await createClient()

  // reviewing 상태인지 확인
  const { data: importData } = await supabase
    .from('card_statement_imports')
    .select('status')
    .eq('id', importId)
    .single()

  if (!importData) return { success: false, error: 'Import를 찾을 수 없습니다.' }
  if (importData.status !== 'reviewing') {
    return { success: false, error: '리뷰중인 내역만 삭제할 수 있습니다.' }
  }

  // card_statement_rows는 ON DELETE CASCADE로 자동 삭제
  const { error } = await supabase
    .from('card_statement_imports')
    .delete()
    .eq('id', importId)

  if (error) return { success: false, error: error.message }

  revalidatePath('/card-upload')
  return { success: true }
}

/**
 * 업로드 이력 조회
 */
export async function getCardImportHistory() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('card_statement_imports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    console.error('getCardImportHistory error:', error)
    return []
  }

  return data ?? []
}
