'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useDropzone } from 'react-dropzone'
import { Header } from '@/components/layout/header'
import { Card, CardContent } from '@/components/ui/card'
import { uploadCardStatement } from '@/lib/actions/card-upload'
import { CARD_LABELS, PERSON_EMOJI } from '@/lib/utils/constants'
import { cn } from '@/lib/utils/cn'
import { ChevronRight, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { CardStatementImport, PersonType } from '@/types'

const OWNERS: PersonType[] = ['효진', '호영']
const LAST_OWNER_KEY = 'card-upload-owner'

export function CardUploadClient({ history }: { history: CardStatementImport[] }) {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [lastOwner, setLastOwner] = useState<string | null>(null)
  const [uploading, setUploading] = useState<PersonType | null>(null)

  const onDrop = useCallback((files: File[]) => {
    if (files.length === 0) {
      toast.error('엑셀 파일(.xlsx, .xls)만 올릴 수 있어요.')
      return
    }
    setLastOwner(localStorage.getItem(LAST_OWNER_KEY))
    setFile(files[0])
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    maxFiles: 1,
    disabled: uploading !== null,
  })

  async function handleUpload(owner: PersonType) {
    if (!file) return
    setUploading(owner)
    const formData = new FormData()
    formData.set('file', file)
    formData.set('person_type', owner)

    const result = await uploadCardStatement(formData)
    if (result.success && result.importId) {
      localStorage.setItem(LAST_OWNER_KEY, owner)
      if (result.skippedOverseas) {
        toast.warning(`해외 결제 ${result.skippedOverseas}건은 달러 금액이라 빠졌어요. 거래 추가에서 원화로 직접 넣어주세요.`, { duration: 15000 })
      }
      router.push(`/card-upload/${result.importId}`)
    } else {
      toast.error(result.error || '파일을 올리지 못했습니다')
      setUploading(null)
    }
  }

  const inProgress = history.filter((item) => item.status === 'reviewing')
  const done = history.filter((item) => item.status === 'confirmed')

  return (
    <div className="max-w-2xl">
      <Header title="카드 업로드" description="카드사에서 받은 엑셀 파일을 올리면 거래내역에 넣어드려요" />

      {inProgress.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => router.push(`/card-upload/${item.id}`)}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border-2 border-warm-light bg-warm-bg px-5 py-4 text-left hover:border-warm transition-colors"
        >
          <span className="flex-1">
            <span className="block text-sm font-semibold">아직 등록하지 않은 내역이 있어요</span>
            <span className="block text-xs text-muted-foreground mt-0.5"><ImportLabel item={item} /></span>
          </span>
          <span className="text-sm font-medium text-warm-dark">이어서 하기</span>
          <ChevronRight className="h-4 w-4 text-warm-dark" />
        </button>
      ))}

      <Card>
        <CardContent>
          <div
            {...getRootProps()}
            className={cn(
              'border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors',
              isDragActive ? 'border-primary bg-primary-bg'
                : file ? 'border-accent bg-accent-bg'
                  : 'border-border hover:border-primary-light hover:bg-primary-bg/50'
            )}
          >
            <input {...getInputProps()} />
            {file
              ? <FileSpreadsheet className="h-9 w-9 mx-auto text-accent-dark" />
              : <Upload className="h-9 w-9 mx-auto text-muted-foreground" />}
            <p className="mt-2 text-sm font-medium break-all">{file ? file.name : '엑셀 파일을 끌어다 놓거나 눌러서 고르세요'}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {file ? '눌러서 다른 파일로 바꾸기' : '카드사와 날짜는 파일에서 알아서 읽어요'}
            </p>
          </div>

          {file && (
            <div className="mt-6">
              <p className="mb-3 text-center text-sm font-medium">누구 카드인가요?</p>
              <div className="grid grid-cols-2 gap-3">
                {OWNERS.map((owner) => (
                  <button
                    key={owner}
                    type="button"
                    onClick={() => handleUpload(owner)}
                    disabled={uploading !== null}
                    className={cn(
                      'flex h-20 flex-col items-center justify-center rounded-2xl border-2 text-sm font-semibold transition-colors disabled:opacity-60',
                      lastOwner === owner ? 'border-primary bg-primary-bg' : 'border-border hover:border-primary-light hover:bg-primary-bg/50'
                    )}
                  >
                    {uploading === owner
                      ? <><Loader2 className="h-5 w-5 mb-1 animate-spin" /> 읽는 중</>
                      : <><span className="text-xl">{PERSON_EMOJI[owner]}</span> {owner} 카드</>}
                    {lastOwner === owner && uploading !== owner && <span className="text-[11px] font-normal text-muted-foreground">지난번에 선택</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 px-1 text-sm font-semibold text-muted-foreground">등록한 내역</h2>
          <Card className="overflow-hidden p-0 divide-y divide-border/60">
            {done.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => router.push(`/transactions?month=${item.statement_month.slice(0, 7)}`)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-surface-hover transition-colors"
              >
                <ImportLabel item={item} />
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}

function ImportLabel({ item }: { item: CardStatementImport }) {
  const [year, month] = item.statement_month.split('-').map(Number)
  return <>{year}년 {month}월 · {PERSON_EMOJI[item.person_type]} {item.person_type} · {CARD_LABELS[item.card_provider]} {item.total_rows}건</>
}
