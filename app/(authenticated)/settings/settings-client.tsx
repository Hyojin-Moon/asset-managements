'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import {
  Settings, Tag, Download, User, LogOut,
  Plus, Pencil, Trash2, Loader2, Target
} from 'lucide-react'
import { formatKRW } from '@/lib/utils/format'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Modal } from '@/components/ui/modal'
import { EmptyState } from '@/components/ui/empty-state'
import { Badge } from '@/components/ui/badge'
import { PERSON_TYPES, PERSON_BG_CLASSES } from '@/lib/utils/constants'
import { createCategory, updateCategory, deleteCategory } from '@/lib/actions/categories'
import {
  saveCategoryKeywords,
  exportTransactionsCSV, exportBudgetCSV,
} from '@/lib/actions/settings'
import { logout } from '@/lib/actions/auth'
import type { ActionResult, ExpenseCategory, CategoryMappingRule, Profile, PersonType } from '@/types'

interface Props {
  categories: ExpenseCategory[]
  mappingRules: CategoryMappingRule[]
  profile: Profile | null
}

export function SettingsClient({
  categories,
  mappingRules,
  profile,
}: Props) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-6 w-6 text-secondary" />
        <h1 className="text-xl font-bold text-foreground">설정</h1>
      </div>

      <CategorySection categories={categories} rules={mappingRules} />
      <DataExportSection />
      <AccountSection profile={profile} />
    </div>
  )
}

// ===== Category Management =====
function CategorySection({ categories, rules }: { categories: ExpenseCategory[]; rules: CategoryMappingRule[] }) {
  const keywordsOf = (id: string) => rules.filter((r) => r.category_id === id).map((r) => r.keyword)
  const [showModal, setShowModal] = useState(false)
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleEdit(cat: ExpenseCategory) {
    setEditingCategory(cat)
    setShowModal(true)
  }

  function handleDelete(cat: ExpenseCategory) {
    if (!confirm(`'${cat.name}' 카테고리를 삭제하시겠습니까?`)) return
    startTransition(async () => {
      const result = await deleteCategory(cat.id)
      if (result.success) {
        toast.success('카테고리가 삭제되었습니다.')
      } else {
        toast.error(result.error || '삭제 실패')
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-primary" />
          카테고리 관리
        </CardTitle>
        <Button
          size="sm"
          onClick={() => { setEditingCategory(null); setShowModal(true) }}
        >
          <Plus className="h-4 w-4" />
          추가
        </Button>
      </CardHeader>
      <CardContent>
        {categories.length === 0 ? (
          <EmptyState
            icon={<Tag className="h-10 w-10" />}
            title="카테고리가 없습니다"
            description="지출 카테고리를 추가해보세요."
            action={
              <Button size="sm" onClick={() => setShowModal(true)}>
                <Plus className="h-4 w-4" /> 카테고리 추가
              </Button>
            }
          />
        ) : (
          <div className="space-y-1">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-muted/50 transition-colors group"
              >
                <span className="text-xs text-muted-foreground w-5 text-right">{idx + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{cat.name}</p>
                  {keywordsOf(cat.id).length > 0 && (
                    <p className="text-xs text-muted-foreground mt-0.5">{keywordsOf(cat.id).join(', ')}</p>
                  )}
                </div>
                {cat.budget_limit > 0 && (
                  <span className="flex items-center gap-1 text-xs text-warm-dark bg-warm-bg px-2 py-0.5 rounded-lg">
                    <Target className="h-3 w-3" />
                    {formatKRW(cat.budget_limit)}
                  </span>
                )}
                <Badge className={PERSON_BG_CLASSES[cat.person_type as PersonType] || ''}>
                  {cat.person_type}
                </Badge>
                <div className="flex gap-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleEdit(cat)}
                    aria-label={`${cat.name} 수정`}
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(cat)}
                    aria-label={`${cat.name} 삭제`}
                    disabled={isPending}
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-error/10 hover:text-error transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {showModal && (
        <CategoryModal
          onClose={() => setShowModal(false)}
          editingCategory={editingCategory}
          savedKeywords={editingCategory ? keywordsOf(editingCategory.id) : []}
        />
      )}
    </Card>
  )
}

function CategoryModal({
  onClose,
  editingCategory,
  savedKeywords,
}: {
  onClose: () => void
  editingCategory: ExpenseCategory | null
  savedKeywords: string[]
}) {
  const isEdit = !!editingCategory
  const [name, setName] = useState(editingCategory?.name ?? '')
  const [personType, setPersonType] = useState<PersonType>(editingCategory?.person_type ?? '공통')
  const [budgetLimit, setBudgetLimit] = useState(
    editingCategory && editingCategory.budget_limit > 0 ? editingCategory.budget_limit.toLocaleString() : ''
  )
  const [keywords, setKeywords] = useState(savedKeywords.join(', '))
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return

    const limitNum = parseInt(budgetLimit.replace(/,/g, ''), 10) || 0

    const category = { name: name.trim(), person_type: personType, budget_limit: limitNum }
    const next = [...new Set(keywords.split(',').map((k) => k.trim()).filter(Boolean))]
    const added = next.filter((k) => !savedKeywords.includes(k))
    const removed = savedKeywords.filter((k) => !next.includes(k))

    startTransition(async () => {
      const result: ActionResult & { id?: string } = isEdit
        ? await updateCategory(editingCategory!.id, category)
        : await createCategory(category)
      if (!result.success) {
        toast.error(result.error || '처리 실패')
        return
      }

      const id = editingCategory?.id ?? result.id
      if (id && (added.length > 0 || removed.length > 0)) {
        const saved = await saveCategoryKeywords(id, added, removed)
        if (!saved.success) {
          toast.error(`카테고리는 저장했지만 키워드 저장에 실패했습니다. ${saved.error ?? ''}`)
          onClose()
          return
        }
      }
      toast.success(isEdit ? '카테고리가 수정되었습니다.' : '카테고리가 추가되었습니다.')
      onClose()
    })
  }

  return (
    <Modal open onClose={onClose} title={isEdit ? '카테고리 수정' : '카테고리 추가'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="카테고리명"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 식비, 교통비"
          required
        />
        <Select
          label="인물"
          value={personType}
          onChange={(e) => setPersonType(e.target.value as PersonType)}
          options={PERSON_TYPES.map((p) => ({ value: p, label: p }))}
        />
        <Input
          label="월 한도 (선택)"
          value={budgetLimit}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9]/g, '')
            setBudgetLimit(raw ? Number(raw).toLocaleString() : '')
          }}
          placeholder="0 = 한도 없음"
          inputMode="numeric"
        />
        {budgetLimit && parseInt(budgetLimit.replace(/,/g, ''), 10) > 0 && (
          <p className="text-xs text-muted-foreground -mt-2">
            월 {formatKRW(parseInt(budgetLimit.replace(/,/g, ''), 10))} 한도 설정. 리포트에서 초과 여부를 표시합니다.
          </p>
        )}
        <div>
          <Input
            label="자동분류 키워드 (선택)"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="예: 식당, 마트, 편의점"
          />
          <p className="text-xs text-muted-foreground mt-1.5">
            카드 업로드 때 이 카테고리로 분류합니다. 편의점이라고만 적어도 CU, GS25를 알아보고, 특정 가게는 이름을 적으면 됩니다.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>취소</Button>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? '수정' : '추가'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ===== Data Export =====
function DataExportSection() {
  const [isPending, startTransition] = useTransition()

  function downloadCSV(filename: string, csv: string) {
    const BOM = '\uFEFF'
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleExport(type: 'transactions' | 'budget') {
    startTransition(async () => {
      let result
      let filename: string
      switch (type) {
        case 'transactions':
          result = await exportTransactionsCSV()
          filename = `거래내역_${new Date().toISOString().slice(0, 10)}.csv`
          break
        case 'budget':
          result = await exportBudgetCSV()
          filename = `예산항목_${new Date().toISOString().slice(0, 10)}.csv`
          break
      }

      if (result.success && result.csv) {
        downloadCSV(filename, result.csv)
        toast.success('CSV 파일이 다운로드되었습니다.')
      } else {
        toast.error(result.error || '내보내기 실패')
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="h-4 w-4 text-warm" />
          데이터 관리
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          데이터를 CSV 파일로 내보내기합니다. Excel이나 Google Sheets에서 열 수 있습니다.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('transactions')}
            disabled={isPending}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            거래내역 내보내기
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('budget')}
            disabled={isPending}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            예산항목 내보내기
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ===== Account Section =====
function AccountSection({ profile }: { profile: Profile | null }) {
  const [isPending, startTransition] = useTransition()

  function handleLogout() {
    startTransition(async () => {
      await logout()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <User className="h-4 w-4 text-info" />
          계정
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex items-center justify-between py-2">
            <span className="text-sm text-muted-foreground">이름</span>
            <span className="text-sm font-medium">{profile?.display_name || '-'}</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-sm text-muted-foreground">역할</span>
            <Badge className={PERSON_BG_CLASSES[profile?.person_type as PersonType] || ''}>
              {profile?.person_type || '-'}
            </Badge>
          </div>
          <div className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isPending}
              className="text-error hover:bg-error/10 hover:border-error"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              로그아웃
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
