// ===== ENUM Types =====
export type PersonType = '효진' | '호영' | '정우' | '공통'
export type TransactionType = 'income' | 'expense'
export type RecurrenceType = 'monthly' | 'yearly' | 'one_time'
export type CardProvider = 'samsung' | 'kb' | 'other'

// ===== Action Result =====
export type ActionResult = {
  success: boolean
  error?: string
}

// ===== Table Types =====
export interface BudgetItem {
  id: string
  family_id: string
  type: TransactionType
  person_type: PersonType
  category_id?: string | null
  category_name?: string
  name: string
  amount: number
  recurrence: RecurrenceType
  effective_from: string
  effective_until?: string | null
  memo?: string | null
  sort_order: number
  is_active: boolean
  auto_generate: boolean
  card_keywords: string[]
  created_at: string
  updated_at: string
}

/** 고정 수입이 아닌 '그 외 들어온 돈'의 종류 */
export type IncomeKind = 'allowance' | 'event' | 'bonus' | 'refund' | 'other'

export interface Transaction {
  id: string
  family_id: string
  type: TransactionType
  category_id?: string | null
  category_name?: string
  person_type: PersonType
  description: string
  amount: number
  transaction_date: string
  is_emergency: boolean
  card_provider?: CardProvider | null
  card_statement_row_id?: string | null
  budget_item_id?: string | null
  income_kind?: IncomeKind | null
  memo?: string | null
  created_by?: string | null
  created_at: string
  updated_at: string
}

export interface ExpenseCategory {
  id: string
  family_id: string
  name: string
  person_type: PersonType
  budget_limit: number
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CardStatementImport {
  id: string
  family_id: string
  card_provider: CardProvider
  person_type: PersonType
  statement_month: string
  file_name: string
  total_rows: number
  matched_rows: number
  status: 'pending' | 'reviewing' | 'confirmed' | 'cancelled'
  uploaded_by?: string | null
  created_at: string
  confirmed_at?: string | null
}

export interface CardStatementRow {
  id: string
  import_id: string
  family_id: string
  transaction_date: string
  merchant_name: string
  amount: number
  category_id?: string | null
  category_name?: string | null
  is_matched: boolean
  is_excluded: boolean
  approval_no?: string | null
  exclude_reason?: 'cancelled' | 'duplicate' | 'partial' | null
  budget_item_id?: string | null
  adjusts_row_id?: string | null
  original_data?: Record<string, unknown> | null
  created_at: string
}

export interface MonthlySummary {
  id?: string
  family_id?: string
  month?: string
  total_income: number
  total_expense: number
  balance: number
  person_breakdown: Record<string, { income: number; expense: number }>
  category_breakdown: Record<string, number>
}

export interface SavingsAccount {
  id: string
  family_id: string
  name: string
  person_type: PersonType
  target_amount: number
  current_balance: number
  description?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface SavingsTransaction {
  id: string
  account_id: string
  family_id: string
  amount: number
  description?: string | null
  transaction_date: string
  created_at: string
}

export interface CategoryMappingRule {
  id: string
  family_id: string
  keyword: string
  category_id: string
  category_name?: string
  priority: number
  created_at: string
}

export interface Profile {
  id: string
  family_id: string
  display_name: string
  person_type: PersonType
  created_at: string
  updated_at: string
}

// ===== Report Types =====
export interface BudgetVsActual {
  category_id: string
  category_name: string
  budget: number
  actual: number
  difference: number
}

export interface DashboardData {
  current_month: MonthlySummary
  previous_month: MonthlySummary
  recent_transactions: Transaction[]
  savings_accounts: SavingsAccount[]
  monthly_trend: { month: string; income: number; expense: number }[]
}

// ===== Report Data Types =====
export interface CategoryBudgetStatus {
  category_id: string
  category_name: string
  budget_limit: number
  actual: number
  remaining: number
  usage_percent: number
}

export interface AssetFlowData {
  savings: number
  principal: number
  interest: number
}

export interface ReportAssetData {
  accounts: SavingsAccount[]
  assets: Asset[]
  loans: Loan[]
  flow: AssetFlowData
}

export interface MonthlyReportDetail {
  id: string
  description: string
  amount: number
  person_type: PersonType
  category_name?: string | null
  transaction_date?: string | null
  memo?: string | null
  source: 'transaction' | 'budget'
}

export interface MonthlyReportData {
  month: string
  totalIncome: number
  totalExpense: number
  balance: number
  prevTotalIncome: number
  prevTotalExpense: number
  prevBalance: number
  byPerson: Record<string, { income: number; expense: number }>
  byCategory: Record<string, number>
  plannedExpense: number
  dailyExpenses: { date: string; amount: number }[]
  categoryBudgetStatus: CategoryBudgetStatus[]
  assetData: ReportAssetData
  incomeDetails: MonthlyReportDetail[]
  expenseDetails: MonthlyReportDetail[]
}

export interface QuarterlyReportData {
  year: number
  quarter: number
  months: {
    month: string
    totalIncome: number
    totalExpense: number
    balance: number
    byCategory: Record<string, number>
    savings: number
  }[]
  totalIncome: number
  totalExpense: number
  balance: number
  assetData: ReportAssetData
}

export interface YearlyReportData {
  year: number
  months: {
    month: string
    totalIncome: number
    totalExpense: number
    balance: number
    savings: number
  }[]
  totalIncome: number
  totalExpense: number
  balance: number
  savingsRate: number
  byCategory: Record<string, number>
  byPerson: Record<string, { income: number; expense: number }>
  assetData: ReportAssetData
}

// ===== Form Input Types =====
export interface CreateBudgetItemInput {
  type: TransactionType
  person_type: PersonType
  category_id?: string
  name: string
  amount: number
  recurrence: RecurrenceType
  effective_from: string
  effective_until?: string
  memo?: string
  auto_generate?: boolean
}

export interface CreateTransactionInput {
  type: TransactionType
  category_id?: string
  person_type: PersonType
  description: string
  amount: number
  transaction_date: string
  is_emergency?: boolean
  card_provider?: CardProvider
  card_statement_row_id?: string
  memo?: string
}

export interface CreateSavingsAccountInput {
  name: string
  person_type: PersonType
  target_amount: number
  description?: string
}

export interface CreateSavingsTransactionInput {
  account_id: string
  amount: number
  description?: string
  transaction_date: string
}

// ===== 대출 =====
export type RepaymentType = 'equal_payment' | 'equal_principal' | 'bullet'

export interface Loan {
  id: string
  family_id: string
  name: string
  person_type: PersonType
  principal_amount: number
  current_balance: number
  interest_rate: number
  repayment_type: RepaymentType
  start_month: string
  maturity_month: string | null // null = 만기 없음 (이자만 납부)
  grace_months: number
  payment_day?: number | null
  budget_item_id?: string | null
  asset_id?: string | null
  description?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LoanPayment {
  id: string
  loan_id: string
  principal: number
  interest: number
  payment_date: string
  memo?: string | null
}

export interface LoanInput {
  name: string
  person_type: PersonType
  principal_amount: number
  current_balance: number
  interest_rate: number
  repayment_type: RepaymentType
  start_month: string // YYYY-MM
  maturity_month: string | null // YYYY-MM, null = 만기 없음
  grace_months: number
  payment_day: number | null
  budget_item_id: string | null
  description: string | null
}

// ===== 자산 =====
export type AssetKind = 'home' | 'car' | 'other'

export interface Asset {
  id: string
  family_id: string
  name: string
  kind: AssetKind
  person_type: PersonType
  purchase_price?: number | null
  value: number
  valued_on: string
  description?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AssetValuation {
  id: string
  value: number
  valued_on: string
}

export interface AssetInput {
  name: string
  kind: AssetKind
  person_type: PersonType
  purchase_price: number | null
  value: number
  description: string | null
  loan_ids: string[]
}
