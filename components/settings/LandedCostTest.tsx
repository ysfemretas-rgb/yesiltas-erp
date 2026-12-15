"use client"

import { useState, useRef, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { fetchPurchases } from '@/lib/purchases'
import { appConfirm } from '@/lib/appDialogs'

type Candidate = {
  id: string
  code: string
  party: string
  date: string
  total: number
}

const checks = [
  ['total', 'Dağıtım toplamı'],
  ['rollback', 'Geri alma'],
  ['duplicate', 'Mükerrer belge engeli'],
  ['different_amount_rejected', 'Farklı tutar engeli'],
  ['negative_rejected', 'Negatif tutar engeli'],
  ['stale_rejected', 'Değişen satır engeli']
] as const

const money = (n: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY'
  }).format(n)

async function bounded<T>(
  work: PromiseLike<T>,
  ms: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    return await Promise.race([
      Promise.resolve(work),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              'Zaman aşımı. Sunucu sonucu doğrulanmadı. İsteği tekrarlamayın.'
            )
          )
        }, ms)
      })
    ])
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
  }
}

export default function LandedCostTest() {
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Record<string, unknown> | null>(null)
  const [blocked, setBlocked] = useState(false)

  const lock = useRef(false)

  function err(e: unknown): string {
    return typeof e === 'object' &&
      e !== null &&
      'message' in e
      ? String(e.message)
      : String(e)
  }

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [p, r] = await bounded(
          Promise.all([
            fetchPurchases(),
            supabase.rpc('v95_landed_candidates')
          ]),
          15000
        )

        if (r.error) throw r.error

        const ids = new Set(
          (r.data || []).map(
            (x: { id: string }) => x.id
          )
        )

        if (active) {
          setCandidates(
            p
              .filter(
                x => x.kind === 'supplier' && ids.has(x.id)
              )
              .map(x => ({
                id: x.id,
                code: x.code,
                party: x.partyName,
                date: x.date,
                total: x.total
              }))
              .filter(
                x => Number.isFinite(x.total) && x.total > 0
              )
          )
        }
      } catch (e) {
        if (active) setLoadError(err(e))
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
    }
  }, [])

  const selected = candidates.find(c => c.id === id)

  async function run() {
    if (lock.current || !selected || blocked) return

    lock.current = true
    setBusy(true)
    setMessage('Onay bekleniyor…')
    setResult(null)

    try {
      const confirmed = await appConfirm(
        'Güncel yedek var mı? ' +
        selected.code +
        ' alışında geçici masraf belgesi oluşturulup aynı işlemde geri alınacak.'
      )

      if (!confirmed) {
        setMessage('İptal edildi.')
        return
      }

      setMessage('Sunucu denetimi çalışıyor…')

      const { data, error } = await bounded(
        supabase.rpc('v94_check_landed_cost', {
          p_purchase: selected.id
        }),
        20000
      )

      if (error) throw error

      if (!data || typeof data !== 'object') {
        throw new Error('Sunucu sonucu eksik')
      }

      setResult(data)
      setMessage('Sunucu yanıtı alındı.')
    } catch (e) {
      setBlocked(true)
      setMessage(
        'Denetim durdu: ' +
        err(e) +
        ' Bu oturumda tekrar çalıştırma engellendi.'
      )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-slate-700 pt-3 space-y-2 min-w-0">
      <h4 className="text-white font-semibold">
        v96 Masraf belgesi geri alma denetimi
      </h4>

      <p className="text-sm text-slate-400">
        Alış bilgileri Alışlar ekranıyla aynı kaynaktan
        alınır. Denetim kalıcı masraf aktarımı değildir.
      </p>

      <select
        aria-label="Tedarikçi alışı"
        value={id}
        onChange={e => {
          setId(e.target.value)
          setResult(null)
          setMessage('')
        }}
        disabled={busy || loading || blocked}
        className="w-full min-w-0 rounded bg-slate-900 border border-slate-600 p-2 text-white"
      >
        <option value="">
          {loading ? 'Alışlar yükleniyor…' : 'Alış seçiniz'}
        </option>

        {candidates.map(c => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.party} · {c.date} · {money(c.total)}
          </option>
        ))}
      </select>

      {selected && (
        <p className="text-sm break-words text-slate-200">
          {selected.code} · {selected.party} ·{' '}
          {selected.date} · {money(selected.total)}
        </p>
      )}

      {loadError && (
        <p role="alert" className="text-red-400 break-words">
          {loadError}
        </p>
      )}

      {!loading && !loadError && !candidates.length && (
        <p className="text-slate-400">
          Uygun alış bulunamadı.
        </p>
      )}

      <button
        disabled={!selected || busy || blocked}
        onClick={() => void run()}
        className="rounded bg-emerald-700 px-3 py-2 text-white disabled:opacity-50"
      >
        {busy
          ? 'Denetleniyor…'
          : 'Geri alınabilir denetimi çalıştır'}
      </button>

      {message && (
        <p
          role="status"
          className="text-sm break-words text-slate-200"
        >
          {message}
        </p>
      )}

      {result && (
        <div className="space-y-1 text-sm">
          {checks.map(([key, label]) => (
            <p key={key} className="break-words">
              {label}:{' '}
              {result[key] === (key === 'total' ? 100 : true)
                ? 'Başarılı'
                : 'Doğrulanmadı'}{' '}
              ({String(result[key] ?? 'Eksik')})
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
