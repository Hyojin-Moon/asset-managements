'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { todayKST } from '@/lib/utils/loan'
import type { ActionResult, Asset, AssetInput, AssetValuation } from '@/types'

export async function getAssets(): Promise<Asset[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('assets')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('getAssets error:', error)
    return []
  }
  return data ?? []
}

export async function saveAsset(id: string | null, data: AssetInput): Promise<ActionResult> {
  if (!data.name.trim()) return { success: false, error: '자산명을 입력해주세요.' }
  if (!(data.value > 0)) return { success: false, error: '매입가나 현재 시세를 입력해주세요.' }

  const supabase = await createClient()
  const { error } = await supabase.rpc('save_asset', {
    p_id: id,
    p_name: data.name.trim(),
    p_kind: data.kind,
    p_person: data.person_type,
    p_value: data.value,
    p_date: todayKST(),
    p_description: data.description,
    p_loan_ids: data.loan_ids,
    p_purchase_price: data.purchase_price,
  })
  if (error) return { success: false, error: error.message }

  revalidatePath('/savings')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function deleteAsset(id: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('delete_asset', { p_id: id })
  if (error) return { success: false, error: error.message }

  revalidatePath('/savings')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function getAssetValuations(assetId: string): Promise<AssetValuation[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('asset_valuations')
    .select('id, value, valued_on')
    .eq('asset_id', assetId)
    .order('valued_on', { ascending: false })

  if (error) {
    console.error('getAssetValuations error:', error)
    return []
  }
  return data ?? []
}
