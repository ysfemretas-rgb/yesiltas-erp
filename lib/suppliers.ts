import { supabase, fetchAllRows } from "@/lib/supabase"
import { logActivity } from "@/lib/activityLog"
import { createTransaction } from "@/lib/finance"
import { localDateStr } from "@/lib/dates"

export interface Supplier {
  id: string
  name: string
  contactPerson: string
  phone: string
  email: string
  address: string
  notes?: string
  category: string
  rating: number
  status: "active" | "inactive"
  totalOrders: number
  lastOrderDate: string
  balance: number
}

// Supabase satırı (snake_case) <-> uygulama nesnesi (camelCase) dönüşümü
function fromRow(row: any): Supplier {
  return {
    id: row.id,
    name: row.name ?? "",
    contactPerson: row.contact_person ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    address: row.address ?? "",
    notes: row.notes ?? "",
    category: row.category ?? "Diğer",
    rating: row.rating ?? 5,
    status: (row.status as "active" | "inactive") ?? "active",
    totalOrders: row.total_orders ?? 0,
    lastOrderDate: row.last_order_date ?? "",
    balance: Number(row.balance) || 0,
  }
}

function toRow(s: Partial<Supplier>) {
  const row: Record<string, unknown> = {}
  if (s.name !== undefined) row.name = s.name
  if (s.contactPerson !== undefined) row.contact_person = s.contactPerson
  if (s.phone !== undefined) row.phone = s.phone
  if (s.email !== undefined) row.email = s.email
  if (s.address !== undefined) row.address = s.address
  if (s.notes !== undefined) row.notes = s.notes
  if (s.category !== undefined) row.category = s.category
  if (s.rating !== undefined) row.rating = s.rating
  if (s.status !== undefined) row.status = s.status
  if (s.totalOrders !== undefined) row.total_orders = s.totalOrders
  if (s.lastOrderDate !== undefined) row.last_order_date = s.lastOrderDate || null
  if (s.balance !== undefined) row.balance = s.balance
  return row
}

// İlk yüklemede: Supabase'deki tedarikçileri getirir. Tablo boşsa ve
// tarayıcıda (eski localStorage sisteminden kalma) veri varsa, bunu BİR KEZ
// Supabase'e aktarır ki kimse eski verisini kaybetmesin.
export async function fetchSuppliers(): Promise<Supplier[]> {
  const data = await fetchAllRows("suppliers", "created_at", false)

  if ((!data || data.length === 0) && typeof window !== "undefined" && !localStorage.getItem("yt_migrated_suppliers")) {
    const legacyRaw = localStorage.getItem("yt_suppliers")
    if (legacyRaw) {
      try {
        const legacy = JSON.parse(legacyRaw)
        if (Array.isArray(legacy) && legacy.length > 0) {
          const rows = legacy.map((s: any) => toRow({
            name: s.name,
            contactPerson: s.contactPerson,
            phone: s.phone,
            email: s.email,
            address: s.address,
            category: s.category,
            rating: s.rating,
            status: s.status,
            totalOrders: s.totalOrders,
            lastOrderDate: s.lastOrderDate,
          }))
          const { data: inserted, error: insertError } = await supabase.from("suppliers").insert(rows).select("*")
          if (!insertError && inserted) {
            return inserted.map(fromRow)
          }
        }
      } catch {
        // eski veri okunamadıysa sessizce geç, boş listeyle devam et
      }
    }
  }

  // Aktarım işareti sadece aktarılacak eski veri kalmadıysa yazılır; aktarım başarısız olduysa bir sonraki açılışta tekrar denenir.
  if (typeof window !== "undefined" && !localStorage.getItem("yt_suppliers")) localStorage.setItem("yt_migrated_suppliers", "true")
  return (data || []).map(fromRow)
}

export async function createSupplier(input: Omit<Supplier, "id">): Promise<Supplier> {
  const { data, error } = await supabase.from("suppliers").insert(toRow(input)).select("*").single()
  if (error) throw error
  const created = fromRow(data)
  logActivity("Tedarikçiler", "created", `${created.name} eklendi`)
  return created
}

export async function updateSupplier(id: string, input: Partial<Omit<Supplier, "id">>): Promise<Supplier> {
  // Ürünler tedarikçiye ad üzerinden bağlı; ad değişirse bağlantı kopmasın diye
  // envanterdeki ve ödemelerdeki adı da güncelliyoruz.
  let oldName = ""
  if (input.name !== undefined) {
    const { data: existing } = await supabase.from("suppliers").select("name").eq("id", id).single()
    oldName = existing?.name ?? ""
  }
  const { data, error } = await supabase.from("suppliers").update(toRow(input)).eq("id", id).select("*").single()
  if (error) throw error
  const updated = fromRow(data)
  if (oldName && updated.name && oldName !== updated.name) {
    const r1 = await supabase.from("inventory").update({ supplier: updated.name }).eq("supplier", oldName)
    if (r1.error) console.error("Envanterdeki tedarikçi adı güncellenemedi:", r1.error)
    const r2 = await supabase.from("supplier_payments").update({ supplier_name: updated.name }).eq("supplier_name", oldName)
    if (r2.error) console.error("Ödemelerdeki tedarikçi adı güncellenemedi:", r2.error)
    const r3 = await supabase.from("purchases").update({ party_name: updated.name }).eq("kind", "supplier").eq("party_name", oldName)
    if (r3.error) console.error("Alışlardaki tedarikçi adı güncellenemedi:", r3.error)
  }
  logActivity("Tedarikçiler", "updated", `${updated.name} güncellendi`)
  return updated
}

export async function deleteSupplier(id: string): Promise<void> {
  const { data: existing } = await supabase.from("suppliers").select("name").eq("id", id).single()
  const { data: deleted, error } = await supabase.from("suppliers").delete().eq("id", id).select("id")
  if (error) throw error
  if (!deleted || deleted.length === 0) {
    throw new Error("Silme işlemi reddedildi — bu işlem için yetkiniz olmayabilir (sadece Yönetici silebilir).")
  }
  logActivity("Tedarikçiler", "deleted", `${existing?.name || "Bir kayıt"} silindi`)
}

// ---------------- Tedarikçiye yapılan ödemeler ----------------
export interface SupplierPayment {
  id: string
  supplierName: string
  amount: number
  date: string
  note: string
}

function paymentFromRow(row: any): SupplierPayment {
  return {
    id: row.id,
    supplierName: row.supplier_name ?? "",
    amount: Number(row.amount) || 0,
    date: row.payment_date ? String(row.payment_date).slice(0, 10) : (row.created_at ? String(row.created_at).slice(0, 10) : ""),
    note: row.note ?? "",
  }
}

export async function fetchSupplierPayments(): Promise<SupplierPayment[]> {
  try {
    const rows = await fetchAllRows("supplier_payments", "created_at", false)
    return rows.map(paymentFromRow)
  } catch (e) {
    console.error("Tedarikçi ödemeleri yüklenemedi (migrasyon çalıştırıldı mı?):", e)
    return []
  }
}

// Ödeme kaydeder ve kasaya "Tedarikçi Ödemesi" gideri olarak yazar.
export async function createSupplierPayment(input: { supplierName: string; amount: number; note?: string; date?: string }): Promise<SupplierPayment> {
  const date = input.date || localDateStr()
  const { data, error } = await supabase.from("supplier_payments").insert({
    supplier_name: input.supplierName,
    amount: input.amount,
    payment_date: date,
    note: input.note || "",
  }).select("*").single()
  if (error) throw error
  try {
    await createTransaction({
      type: "expense",
      category: "Tedarikçi Ödemesi",
      amount: input.amount,
      description: `🚚 Tedarikçi ödemesi: ${input.supplierName}${input.note ? " - " + input.note : ""}`,
      date,
      customer: input.supplierName,
      source: "manual",
    })
  } catch (e) {
    console.error("Tedarikçi ödemesi kasaya yazılamadı:", e)
  }
  logActivity("Tedarikçiler", "updated", `${input.supplierName} — ${input.amount.toLocaleString("tr-TR")} TL ödeme yapıldı`)
  return paymentFromRow(data)
}

// v60: Tedarikçiye iade edilen bir üründe "tedarikçi cari alacağına yazıldı" seçildiğinde
// kullanılır. createSupplierPayment'tan FARKI: kasaya hiçbir şey yazmaz (gerçek bir nakit
// hareketi yok), sadece tedarikçinin bize olan borcunu azaltır (ya da fazlaysa "alacağımız"
// olarak Tedarikçiler sayfasında görünür — bkz. lib/supplierDebt.ts credit hesabı).
export async function recordSupplierCredit(supplierName: string, amount: number, note: string): Promise<void> {
  const { error } = await supabase.from("supplier_payments").insert({
    supplier_name: supplierName,
    amount,
    payment_date: localDateStr(),
    note: `${note} (kasaya yazılmaz, cari alacağa sayılır)`,
  })
  if (error) throw error
  logActivity("Tedarikçiler", "updated", `${supplierName} — ${amount.toLocaleString("tr-TR")} TL cari alacağa yazıldı (iade)`)
}
