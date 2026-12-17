# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

부부 2명이 사용하는 개인 자산관리 웹앱(가계부). 고정수입/고정지출/비정기지출/저축을 월별로 관리하고, 카드내역(삼성/국민) 엑셀 업로드로 자동입력하며 월별/분기별/연도별 통계를 제공한다. 가족 전용 서비스로 회원가입 없이 2개 계정만 수동 생성하여 사용.

## Commands

- `npm run dev` — 개발 서버 (Turbopack, localhost:3000)
- `npm run build` — 프로덕션 빌드
- `npm run lint` — ESLint (eslint-config-next core-web-vitals + typescript)
- `npm start` — 프로덕션 서버

## Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript + React 19
- **Runtime**: Node.js 24 LTS
- **Styling**: Tailwind CSS v4 (PostCSS plugin, `@theme inline` in globals.css)
- **Backend/DB**: Supabase (PostgreSQL + Auth + RLS), `@supabase/ssr` for cookie-based sessions
- **Deployment**: Vercel
- **Key Libraries**: Recharts (charts), SheetJS/xlsx (Excel parsing), date-fns (dates, ko locale), React Hook Form + Zod (forms), Lucide React (icons), react-dropzone (file upload), sonner (toasts), clsx + tailwind-merge (className utils)

## Architecture

```
[Browser] ←→ [Next.js App Router (Vercel)]
                    ↓
              [Server Actions]  (lib/actions/*.ts)
                    ↓
              [Supabase (PostgreSQL + Auth + RLS)]
```

- **읽기**: Server Component에서 Supabase 직접 쿼리
- **쓰기**: Server Actions (`'use server'`)를 통한 mutation → `revalidatePath()` 호출
- **인증**: Supabase Auth (이메일/비밀번호), `proxy.ts`에서 미인증 → `/login` 리다이렉트, 인증됨 + `/login` → `/dashboard`, 루트 `/` → `/dashboard`
- **RLS**: 모든 테이블에 `family_id` 기반 Row Level Security. `get_my_family_id()` PostgreSQL 함수로 격리
- **Supabase 클라이언트**: 서버용 `lib/supabase/server.ts` (createServerClient + cookies), 브라우저용 `lib/supabase/client.ts` (createBrowserClient)

## Project Structure

```
app/
├── layout.tsx                     # 루트 레이아웃 (Pretendard 폰트, Toaster)
├── globals.css                    # Tailwind v4 @theme inline (커스텀 디자인 토큰)
├── login/page.tsx                 # 로그인 (client component)
└── (authenticated)/               # 인증 필요 라우트 그룹
    ├── layout.tsx                 # 사이드바/모바일 하단탭 + 인증 체크
    ├── dashboard/page.tsx
    ├── income/page.tsx
    ├── expenses/page.tsx
    ├── transactions/ + /new
    ├── card-upload/ + /[importId]
    ├── savings/page.tsx
    ├── reports/{monthly,quarterly,yearly}/
    └── settings/page.tsx
components/
├── ui/                            # 공통 UI (button, input, select, card, modal, badge, skeleton, empty-state, month-picker)
└── layout/                        # sidebar, mobile-nav, header
lib/
├── supabase/                      # client.ts (browser), server.ts (server)
├── actions/                       # Server Actions (auth.ts, income/expenses/transactions/card-upload/savings/reports/categories)
├── parsers/                       # 카드 명세서 파서 (samsung-card, kb-card, card-parser)
└── utils/
    ├── cn.ts                      # clsx + tailwind-merge
    ├── format.ts                  # formatKRW, formatKRWShort, formatPercent, formatSignedKRW
    ├── date.ts                    # date-fns 기반 날짜 유틸 (ko locale)
    └── constants.ts               # PERSON_TYPES, PERSON_COLORS, NAV_ITEMS, MOBILE_NAV_ITEMS, CHART_COLORS
proxy.ts                           # Supabase Auth 프록시 (세션 리프레시 + 리다이렉트)
types/index.ts                     # 모든 공유 타입 (snake_case 필드명, DB 컬럼명과 일치)
```

## Key Domain Concepts

- **person_type**: `'효진' | '호영' | '정우' | '공통'` — 모든 데이터가 인물별로 구분됨
- **금액**: 원(KRW) 단위 정수 (`INTEGER`). UI에서 `formatKRW()` 또는 `formatKRWShort()`로 포맷
- **그 외 들어온 돈**: 용돈·경조사·상여처럼 불규칙한 수입은 `budget_items`가 아니라 `transactions.income_kind`로 구분 (스키마: `supabase/add-income-kind.sql`). NULL이면 고정 수입. 월 예상 수입 합계에는 넣지 않음
- **recurrence**: `'monthly' | 'yearly' | 'one_time'` — 발생 월 판정은 `lib/utils/recurrence.ts`의 `isDueInMonth()`만 사용. yearly는 `effective_from`의 월에 매년 발생하며, 수입/지출 관리 합계에는 ÷12로 포함
- **월 기반 관리**: `effective_from`/`effective_until` (YYYY-MM-01)로 예산 항목 기간 관리
- **카드 명세서 흐름**: 엑셀 업로드 → SheetJS 파싱 → `category_mapping_rules` 키워드 자동분류 (설정 > 카테고리 수정에서 관리, '편의점' 같은 종류 이름은 `lib/utils/merchant-groups.ts`에서 브랜드로 펼침) → 검토 화면(확인할 것만 위로, 기준은 `lib/utils/card-review.ts`) → 등록은 RPC `confirm_card_import` (스키마: `supabase/card-matching.sql`). 취소 줄은 승인번호로 원래 승인과 짝지어 제외(`lib/parsers/cancellations.ts`), 이미 올린 승인번호는 중복 제외, `budget_items.card_keywords`에 맞는 가맹점은 그 달 고정지출 거래를 실제 금액으로 교체(`lib/utils/card-match.ts`)
- **대출**: `loans`/`loan_payments` (스키마: `supabase/add-loans.sql`, `supabase/loans-optional-maturity.sql`). `maturity_month`가 NULL이면 만기 없음(이자만 납부, `bullet`만 허용). 상환 기록·취소는 잔액과 거래내역을 함께 바꾸므로 반드시 RPC `record_loan_payment`/`delete_loan_payment`로만 처리. 예상 상환표는 `lib/utils/loan.ts`
- **자산**: `assets`/`asset_valuations` (스키마: `supabase/add-assets.sql`, `supabase/add-asset-purchase-price.sql`). 집 등의 시세이며 자산 요약(`components/assets/asset-summary.tsx`)에만 반영하고 수입/지출 통계에는 넣지 않음. 요약은 차액이 아니라 '내 자산'과 '갚을 대출'을 나란히 표시. `loans.asset_id`로 연결된 대출 잔액을 뺀 값이 '내 몫'. 저장·삭제는 RPC `save_asset`/`delete_asset`
- **monthly_summaries**: 월별 집계 캐시 테이블 (대시보드/리포트 성능 최적화)

## Design System (Cute Pastel Theme)

`globals.css`에서 `@theme inline`으로 정의된 커스텀 디자인 토큰:
- **Primary** (Soft Pink): `primary`, `primary-light`, `primary-dark`, `primary-bg`
- **Secondary** (Soft Lavender): `secondary`, `secondary-light`, `secondary-dark`, `secondary-bg`
- **Accent** (Soft Mint): `accent`, `accent-light`, `accent-dark`, `accent-bg`
- **Warm** (Soft Peach): `warm`, `warm-light`, `warm-dark`, `warm-bg`
- **Semantic**: `income` (mint), `expense` (pink), `balance` (lavender), `savings` (peach)
- **Person Colors**: `hyojin` (pink), `hoyoung` (blue), `jungwoo` (peach), `common` (mint)
- **폰트**: Pretendard Variable (한글) + Geist Mono (코드)
- **Border radius**: `rounded-xl` ~ `rounded-2xl` 위주의 둥근 UI
- **Shadow**: `shadow-soft`, `shadow-card`, `shadow-card-hover`, `shadow-float`
- **className 조합**: `cn()` 유틸 사용 (clsx + tailwind-merge)

## Type Conventions

- `types/index.ts`의 인터페이스 필드명은 **snake_case** (DB 컬럼명과 일치): `family_id`, `person_type`, `transaction_date` 등
- Action 결과는 `ActionResult` 타입: `{ success: boolean; error?: string }`
- Form Input 타입은 `Create*Input` 패턴: `CreateBudgetItemInput`, `CreateTransactionInput` 등

## Database

15개 테이블, 모든 테이블은 `family_id` FK + RLS로 가족 단위 격리:
- `families`, `profiles`, `expense_categories`, `budget_items`, `transactions`
- `card_statement_imports`, `card_statement_rows`
- `monthly_summaries`
- `savings_accounts`, `savings_transactions`
- `loans`, `loan_payments`
- `assets`, `asset_valuations`
- `category_mapping_rules`

상세 스키마/RLS/시드 데이터: `.claude/docs/DATABASE.md`

## Implementation Phases

7단계 구현 계획 (`.claude/docs/IMPLEMENTATION.md`):
1. **Foundation** (완료): 프로젝트 셋업, 인증, 레이아웃, UI 컴포넌트, 타입
2. **예산 관리**: 수입/지출 CRUD, 카테고리 관리
3. **거래 추적**: 거래 CRUD, 필터, 월별 요약
4. **카드 임포트**: 엑셀 파서, 업로드 UI, 자동분류
5. **리포트**: 차트, 월간/분기/연간 리포트
6. **저축**: 저축 관리
7. **마무리**: 모바일 최적화, 에러처리, 배포

## Design Docs (`.claude/docs/`)

- `DESIGN.md` — 전체 설계, 기술 스택, 아키텍처, 기능 목록, 프로젝트 구조
- `DATABASE.md` — DB 스키마, RLS 정책, 시드 데이터, SQL 함수, ER 다이어그램
- `PAGES.md` — 페이지별 UI/UX 상세 (와이어프레임, 동작 설명, 네비게이션 구조)
- `API.md` — Server Actions 설계, Supabase 클라이언트 코드, 타입 정의, Zod 스키마, 카드 파서 인터페이스
- `IMPLEMENTATION.md` — 7단계 구현 계획, 의존성 설치 목록, 체크리스트

## Path Alias

`@/*` → 프로젝트 루트 (`tsconfig.json` paths)

## Environment Variables

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=...   # 크론 전용 (서버)
CRON_SECRET=...                 # 크론 인증 (서버)
```

## Responsive Design

- **모바일**: 하단 5개 탭 (홈, 거래, +추가, 리포트, 더보기)
- **데스크탑**: 좌측 사이드바 전체 메뉴 (9개 항목)
- 모바일 우선 반응형 설계
