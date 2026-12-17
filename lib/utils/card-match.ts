import { expandKeyword } from './merchant-groups'
import type { BudgetItem, PersonType } from '@/types'

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s/g, '')
}

type Matchable = Pick<BudgetItem, 'id' | 'person_type' | 'card_keywords'>

/** 가맹점명에 키워드가 포함된 고정지출. 여러 개면 카드 주인의 항목, 그다음 더 긴 키워드를 우선한다 */
export function matchBudgetItem<T extends Matchable>(merchant: string, person: PersonType, items: T[]): T | null {
  const name = normalize(merchant)
  let best: { item: T; score: number } | null = null
  for (const item of items) {
    for (const keyword of item.card_keywords) {
      const key = normalize(keyword)
      if (!key || !name.includes(key)) continue
      const score = key.length + (item.person_type === person ? 1000 : 0)
      if (!best || score > best.score) best = { item, score }
    }
  }
  return best?.item ?? null
}

/** 분류 규칙으로 카테고리를 찾는다. 규칙 한 행에 키워드 하나이며, 우선순위 다음으로 더 긴 키워드를 우선한다 */
export function matchCategory(
  merchant: string,
  rules: { keyword: string; category_id: string; priority: number }[]
): string | null {
  const name = normalize(merchant)
  let best: { id: string; priority: number; length: number } | null = null
  for (const rule of rules) {
    for (const word of expandKeyword(rule.keyword)) {
      const key = normalize(word)
      if (!key || !name.includes(key)) continue
      if (!best || rule.priority > best.priority || (rule.priority === best.priority && key.length > best.length)) {
        best = { id: rule.category_id, priority: rule.priority, length: key.length }
      }
    }
  }
  return best?.id ?? null
}

/** 매달 바뀌는 부분(월, 번호)을 뺀 키워드. 예: "아파트관리비_08월..." → "아파트관리비" */
export function suggestKeyword(merchant: string): string {
  const prefix = merchant.split(/\d/)[0].replace(/[\s_\-(]+$/, '')
  return prefix.length >= 2 ? prefix : merchant
}
