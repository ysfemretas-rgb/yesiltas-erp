"use client"

import { appConfirm } from "@/lib/appDialogs"
import { useNumberPrompt } from "@/components/NumberPrompt"
import { saleDiscountInfo, repairDiscountInfo } from "@/lib/discountInfo"
import { PhoneInput } from "@/components/PhoneInput"
import { SettleDialog } from "@/components/finance/SettleDialog"
import { StatListDialog, StatRow } from "@/components/StatListDialog"
import { openWhatsApp } from "@/lib/whatsapp"
import { localDateStr } from "@/lib/dates"
import { Toast, useToast } from "@/components/toast"
import { usePageAccess } from "@/hooks/usePageAccess"
import { useIsManager } from "@/hooks/useIsManager"
import { Customer, Debt, fetchCustomers, createCustomer, updateCustomer, deleteCustomer, addDebt, payDebt, collectBalance, collectBalanceRc8, mergeCustomers } from "@/lib/customers"
import { fetchRepairs as fetchRepairsData } from "@/lib/repairs"
import { fetchSales as fetchSalesData } from "@/lib/sales"
import { validatePhone } from "@/lib/validation"
import { getWhatsAppTemplates, renderTemplate } from "@/lib/whatsappTemplates"
import { CustomerWhatsAppDialog } from "@/components/customers/CustomerWhatsAppDialog"
import { CustomerDebtDialog } from "@/components/customers/CustomerDebtDialog"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Users, Search, Phone, Mail, MapPin, CreditCard, History, Trash2, Edit3, Save, MessageCircle, Download, QrCode, GitMerge } from "lucide-react"
import { printRecordLabel } from "@/lib/labels"
import { exportToExcel } from "@/lib/exportExcel"
import { Pagination } from "@/components/Pagination"

interface Repair {
  id: string
  customerCode?: string
  paymentType?: string
  repairCode?: string
  customerId?: string
  customerName: string
  phone1: string
  phone2: string
  device: string
  brand: string
  model?: string
  cost: number
  discount?: number
  paid: number
  remaining: number
  status: string
  createdAt: string
}

interface Sale {
  id: string
  saleCode?: string
  customerId: string
  customerCode?: string
  paymentMethod?: string
  status?: string
  customerName: string
  totalAmount: number
  paid: number
  remaining: number
  date: string
  discount?: number
  items: { name: string; quantity: number; price?: number; listPrice?: number }[]
}

// Normalize customer data to ensure phone1 field exists
export default function CustomersPage() {
  const { toast, showToast, hideToast } = useToast()
  const { ask: askNumber, node: numberPromptNode } = useNumberPrompt() // sayı girişi için uygulama içi pencere (telefonda sayı tuş takımı)

  const { authorized, checking } = usePageAccess("Müşteriler")
  const isManager = useIsManager()

  const [statKey, setStatKey] = useState<string | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [filterStatus, setFilterStatus] = useState("all")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [settleOpen, setSettleOpen] = useState(false)
  const [isDebtOpen, setIsDebtOpen] = useState(false)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [newCustomer, setNewCustomer] = useState<Partial<Customer>>({
    status: "active",
    city: "İstanbul",
    debts: [],
    totalDebt: 0,
    totalRepairs: 0,
  })
  const [newDebt, setNewDebt] = useState({ amount: 0, description: "" })
  const [repairs, setRepairs] = useState<Repair[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [listPage, setListPage] = useState(1)
  const [mergeSource, setMergeSource] = useState<Customer | null>(null)
  const [mergeTargetId, setMergeTargetId] = useState("")
  const PAGE_SIZE = 20
  const [whatsappType, setWhatsappType] = useState<"simple" | "detailed">("simple")

  // Bir tamir/satış kaydı hangi müşteriye ait? Eskiden isim "içeriyor mu" diye bakılıyordu
  // ("Ahmet" tüm Ahmet'lerin borcunu karıştırırdı). Artık sırayla: kayıtlı müşteri ID'si,
  // müşteri kodu, ve sadece isim BENZERSİZSE tam isim eşleşmesi.
  const nameCounts = useMemo(() => {
    const map = new Map<string, number>()
    customers.forEach(c => {
      const key = (c.name || "").trim().toLowerCase()
      map.set(key, (map.get(key) || 0) + 1)
    })
    return map
  }, [customers])

  const belongsTo = (customer: Customer, rec: { customerId?: string; customerCode?: string; customerName?: string }) => {
    if (rec.customerId) return rec.customerId === customer.id
    if (rec.customerCode) return rec.customerCode === customer.customerCode
    const key = (customer.name || "").trim().toLowerCase()
    return !!key && (rec.customerName || "").trim().toLowerCase() === key && (nameCounts.get(key) || 0) === 1
  }

  const activeSales = (list: Sale[]) => list.filter(s => s.status !== "cancelled")

  // Müşterileri, tamirleri ve satışları doğrudan Supabase'den yükler.
  const loadAll = async () => {
    const [loadedRepairs, loadedSales] = await Promise.all([
      fetchRepairsData().catch((e) => { console.error("Tamirler yüklenemedi:", e); return [] }),
      fetchSalesData().catch((e) => { console.error("Satışlar yüklenemedi:", e); return [] }),
    ])
    setRepairs(loadedRepairs as any)
    setSales(loadedSales as any)
    try {
      const loadedCustomers = await fetchCustomers()
      setCustomers(loadedCustomers)
    } catch (e) {
      console.error("Müşteriler yüklenemedi:", e)
      showToast("Müşteriler yüklenirken bir sorun oluştu.", "error")
    } finally {
      setIsLoaded(true)
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return
    loadAll()
  }, [])

  // Karekod / arama ile gelindiğinde (?open=ID) müşteri detayını aç
  useEffect(() => {
    if (!isLoaded || typeof window === "undefined") return
    const openId = new URLSearchParams(window.location.search).get("open")
    if (!openId) return
    const found = customers.find(c => c.id === openId)
    if (found) {
      setSelectedCustomer(found)
      setIsDetailOpen(true)
    } else {
      showToast("Müşteri kaydı bulunamadı.", "error")
    }
    window.history.replaceState(null, "", window.location.pathname)
  }, [isLoaded])

  useEffect(() => { setListPage(1) }, [searchTerm, filterStatus])

  // Müşterinin borcu: tamir kalanı + satış kalanı + SADECE elle eklenmiş borçlar.
  // (Satış/tamirden doğan borç kayıtları zaten kalan tutarda sayıldığı için tekrar toplanmıyordu — çift sayım.)
  const getCustomerDebt = (customer: Customer) => {
    const customerRepairs = repairs.filter(r => belongsTo(customer, r))
    const customerSales = activeSales(sales).filter(s => belongsTo(customer, s))
    const repairDebt = customerRepairs.filter(r => r.paymentType !== "gift").reduce((sum, r) => sum + (r.remaining || 0), 0)
    const saleDebt = customerSales.filter(s => s.paymentMethod !== "gift").reduce((sum, s) => sum + (s.remaining || 0), 0)
    const manualDebt = (customer.debts || []).filter(d => d.status === "unpaid" && (d.source ?? "manual") === "manual").reduce((sum, d) => sum + d.amount, 0)
    return repairDebt + saleDebt + manualDebt
  }

  const isCustomerActive = (customer: Customer) => {
    const debt = getCustomerDebt(customer)
    if (debt > 0) return true
    if (customer.status === "inactive") return false
    const lastVisit = new Date(customer.lastVisit)
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    return lastVisit >= thirtyDaysAgo
  }

  const toggleStatus = async (id: string) => {
    const current = customers.find(c => c.id === id)
    if (!current) return
    const next = current.status === "active" ? "inactive" : "active"
    setCustomers(customers.map(c => c.id === id ? { ...c, status: next } : c))
    try {
      await updateCustomer(id, { status: next })
    } catch (e) {
      console.error(e)
      setCustomers(customers)
      showToast("Durum kaydedilemedi.", "error")
    }
  }

  const getCustomerTransactions = (customerId: string) => {
    const customer = customers.find(c => c.id === customerId)
    if (!customer) return []

    const customerRepairs = repairs.filter(r => belongsTo(customer, r))
    const customerSales = activeSales(sales).filter(s => belongsTo(customer, s))

    const transactions: {
      type: "repair" | "sale"
      id: string
      description: string
      total: number
      paid: number
      remaining: number
      date: string
      gift: boolean
      discount: number // müşteriye yapılan toplam iskonto (tamir/satış/borç kapatma)
      listTotal: number // iskontosuz liste tutarı
    }[] = []

    customerRepairs.forEach(r => {
      const gift = r.paymentType === "gift"
      // Eşantiyon (bedelsiz) tamirler tutarı 0 olsa bile geçmişte görünür
      if (gift || r.remaining > 0 || r.paid > 0) {
        transactions.push({
          type: "repair",
          id: r.id,
          description: `${gift ? "🎁 " : ""}${r.brand} ${r.device} - Tamir${gift ? " (Eşantiyon)" : ""}`,
          total: r.cost,
          paid: gift ? 0 : (r.paid || 0),
          remaining: gift ? 0 : (r.remaining || 0),
          date: r.createdAt,
          gift,
          discount: gift ? 0 : repairDiscountInfo(r).total,
          listTotal: repairDiscountInfo(r).listTotal,
        })
      }
    })

    // Tüm satışlar listelenir: eşantiyon ve tutarı 0 olanlar dahil (eskiden sadece ödeme/borç içerenler geliyordu)
    customerSales.forEach(s => {
      const gift = s.paymentMethod === "gift"
      transactions.push({
        type: "sale",
        id: s.id,
        description: `${gift ? "🎁 " : ""}Satış: ${s.items?.map(i => i.name).join(", ") || "Ürün"}${gift ? " (Eşantiyon)" : ""}`,
        total: s.totalAmount,
        paid: gift ? 0 : (s.paid || 0),
        remaining: gift ? 0 : (s.remaining || 0),
        date: s.date,
        gift,
        discount: gift ? 0 : saleDiscountInfo(s).total,
        listTotal: saleDiscountInfo(s).listTotal,
      })
    })

    return transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }

  const filteredCustomers = customers.filter((c) => {
    const fullName = `${c.firstName || ""} ${c.lastName || ""} ${c.name || ""}`.toLowerCase()
    const phone = c.phone || c.phone1 || ""
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) ||
      phone.includes(searchTerm) ||
      (c.customerCode && c.customerCode.toLowerCase().includes(searchTerm.toLowerCase()))
    const matchesStatus = filterStatus === "all" || c.status === filterStatus
    return matchesSearch && matchesStatus
  })

  // Recalculate totals from real-time data
  const customerDebts = useMemo(() => {
    const map = new Map<string, number>()
    customers.forEach(c => {
      map.set(c.id, getCustomerDebt(c))
    })
    return map
  }, [customers, repairs, sales])

  const totalDebt = customers.reduce((sum, c) => sum + Math.max(0, customerDebts.get(c.id) || 0), 0)
  const totalCustomerCredit = customers.reduce((sum, c) => sum + Math.max(0, -(customerDebts.get(c.id) || 0)), 0)
  const activeCount = customers.filter(c => isCustomerActive(c)).length
  const debtCount = customers.filter(c => (customerDebts.get(c.id) || 0) > 0).length

  const getInitials = (name: string) => {
    if (!name) return "?"
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
  }

  const exportCustomers = () => {
    exportToExcel("musteriler", "Müşteriler", customers.map(c => ({
      "Müşteri Kodu": c.customerCode,
      "Ad Soyad": c.name,
      "Telefon": c.phone || c.phone1 || "",
      "Telefon 2": c.phone2 || "",
      "E-posta": c.email,
      "Şehir": c.city,
      "Adres": c.address,
      "Borç (TL)": Math.max(0, customerDebts.get(c.id) || 0),
      "Alacak (TL)": Math.max(0, -(customerDebts.get(c.id) || 0)),
      "Son Ziyaret": c.lastVisit,
      "Not": c.notes,
    })))
  }

  // Borç yaşlandırma: borçlu müşteriler, en eski açık borcun yaşına göre
  const exportDebtAging = () => {
    const today = new Date()
    const rows = customers
      .map(c => {
        const debt = customerDebts.get(c.id) || 0
        const dates: string[] = []
        repairs.filter(r => belongsTo(c, r) && r.paymentType !== "gift" && (r.remaining || 0) > 0 && r.createdAt).forEach(r => dates.push(r.createdAt))
        activeSales(sales).filter(s => belongsTo(c, s) && s.paymentMethod !== "gift" && (s.remaining || 0) > 0 && s.date).forEach(s => dates.push(s.date))
        manualDebtsOf(c).filter(d => d.status === "unpaid" && d.date).forEach(d => dates.push(d.date))
        const oldest = dates.sort()[0]
        const days = oldest ? Math.max(0, Math.floor((today.getTime() - new Date(oldest).getTime()) / 86400000)) : 0
        return { c, debt, oldest, days }
      })
      .filter(x => x.debt > 0)
      .sort((a, b) => b.days - a.days)
      .map(({ c, debt, oldest, days }) => ({
        "Müşteri Kodu": c.customerCode,
        "Ad Soyad": c.name,
        "Telefon": c.phone || c.phone1 || "",
        "Toplam Borç (TL)": debt,
        "En Eski Borç Tarihi": oldest || "",
        "Gün": days,
        "Yaş Grubu": days >= 90 ? "90+ gün" : days >= 60 ? "60-89 gün" : days >= 30 ? "30-59 gün" : "0-29 gün",
      }))
    exportToExcel("borc-yaslandirma", "Borç Yaşlandırma", rows)
  }

  const handleMerge = async () => {
    if (!mergeSource || !mergeTargetId) return
    const target = customers.find(c => c.id === mergeTargetId)
    if (!target) return
    if (!(await appConfirm(`"${mergeSource.name}" müşterisinin tüm kayıtları "${target.name}" müşterisine taşınacak ve "${mergeSource.name}" silinecek.\n\nBu işlem geri alınamaz. Devam edilsin mi?`))) return
    try {
      const result = await mergeCustomers(mergeSource.id, mergeTargetId)
      setMergeSource(null)
      setMergeTargetId("")
      await loadAll()
      showToast(`Müşteriler birleştirildi (${result.moved} kayıt taşındı).`, "success")
    } catch (e: any) {
      console.error(e)
      showToast(e?.message || "Birleştirme sırasında bir sorun oluştu.", "error")
    }
  }

  const handleAddCustomer = async () => {
    const firstName = newCustomer.firstName || ""
    const lastName = newCustomer.lastName || ""
    const fullName = `${firstName} ${lastName}`.trim()
    const phone = newCustomer.phone || newCustomer.phone1 || ""

    if (!firstName || !lastName || !phone) return
    if (!validatePhone(phone)) {
      showToast("Telefon numarası geçerli görünmüyor (05XX XXX XX XX formatında olmalı). Yine de kaydetmek istersen kontrol et.", "error")
      return
    }

    try {
      const customer = await createCustomer({
        firstName,
        lastName,
        name: fullName,
        phone,
        phone2: newCustomer.phone2 || "",
        email: newCustomer.email || "",
        address: newCustomer.address || "",
        city: newCustomer.city || "İstanbul",
        totalRepairs: 0,
        lastVisit: localDateStr(),
        status: "active",
        notes: newCustomer.notes || "",
        birthDate: newCustomer.birthDate || "",
      })
      setCustomers([customer, ...customers])
      setNewCustomer({ status: "active", city: "İstanbul", debts: [], totalDebt: 0, totalRepairs: 0 })
      setIsDialogOpen(false)
      showToast("Müşteri eklendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Müşteri eklenirken bir sorun oluştu.", "error")
    }
  }

  const openEdit = (customer: Customer) => {
    setSelectedCustomer(customer)
    setNewCustomer({
      firstName: customer.firstName,
      lastName: customer.lastName,
      name: customer.name,
      phone: customer.phone || customer.phone1,
      phone1: customer.phone1 || customer.phone,
      phone2: customer.phone2,
      email: customer.email,
      address: customer.address,
      city: customer.city,
      notes: customer.notes,
      birthDate: customer.birthDate || "",
    })
    setIsEditOpen(true)
  }

  const handleEditCustomer = async () => {
    if (!selectedCustomer) return
    const firstName = newCustomer.firstName || selectedCustomer.firstName
    const lastName = newCustomer.lastName || selectedCustomer.lastName
    const fullName = `${firstName} ${lastName}`.trim()
    const phone = newCustomer.phone || newCustomer.phone1 || selectedCustomer.phone || selectedCustomer.phone1 || ""

    try {
      const updated = await updateCustomer(selectedCustomer.id, {
        firstName,
        lastName,
        name: fullName,
        phone,
        phone2: newCustomer.phone2 || "",
        email: newCustomer.email || "",
        address: newCustomer.address || "",
        city: newCustomer.city !== undefined ? newCustomer.city : selectedCustomer.city,
        notes: newCustomer.notes || "",
        birthDate: newCustomer.birthDate || "",
      })
      setCustomers(customers.map(c => c.id === updated.id ? { ...updated, totalDebt: c.totalDebt, totalRepairs: c.totalRepairs } : c))
      setIsEditOpen(false)
      setSelectedCustomer(null)
      showToast("Müşteri güncellendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Müşteri güncellenirken bir sorun oluştu.", "error")
    }
  }

  const handleDeleteCustomer = async (id: string) => {
    const customer = customers.find(c => c.id === id)
    if (customer && customer.totalDebt > 0) {
      const confirmed = (await appConfirm(
        `⚠️ Bu müşterinin ${customer.totalDebt.toLocaleString("tr-TR")} TL borcu var.\n\nYine de silmek istediğinize emin misiniz?\n\nNot: Satış/tamir geçmişi kaydı olarak kalmaya devam edecek, sadece müşteri kaydı silinecek.`
      ))
      if (!confirmed) return
    }
    try {
      await deleteCustomer(id)
      setCustomers(customers.filter(c => c.id !== id))
      showToast("Müşteri silindi.", "success")
    } catch (e: any) {
      console.error(e)
      const detail = e?.message || e?.details
      showToast(detail ? `Müşteri silinemedi: ${detail}` : "Müşteri silinirken bir sorun oluştu.", "error")
    }
  }

  const openDebtDialog = (customer: Customer) => {
    setSelectedCustomer(customer)
    setIsDebtOpen(true)
  }

  const openDetailDialog = (customer: Customer) => {
    setSelectedCustomer(customer)
    setIsDetailOpen(true)
  }

  const openWhatsAppDialog = (customer: Customer) => {
    setSelectedCustomer(customer)
    setWhatsappType("simple")
    setIsWhatsAppOpen(true)
  }

  const sendWhatsApp = (type: "simple" | "detailed") => {
    if (!selectedCustomer) {
      showToast("Müşteri seçilmedi!", "error")
      return
    }

    const phone = String(selectedCustomer.phone || selectedCustomer.phone1 || "").replace(/\D/g, "")
    if (!phone || phone.length < 10) {
      showToast("Geçersiz telefon numarası!", "error")
      return
    }

    let iban = ""
    let accountName = ""
    try {
      const companyRaw = typeof window !== "undefined" ? localStorage.getItem("yt_company") : null
      if (companyRaw) {
        const companyData = JSON.parse(companyRaw)
        iban = companyData?.iban || ""
        accountName = companyData?.accountName || ""
      }
    } catch {
      // yoksay
    }
    const paymentLine = iban
      ? `\uD83C\uDFE6 IBAN ile ödeyebilir ya da cihazınızı teslim alırken nakit ödeyebilirsiniz.\n${iban}${accountName ? ` (${accountName})` : ""}\n\uD83D\uDCDD Açıklama kısmını boş bırakabilirsiniz.\n\uD83E\uDDFE Ödeme sonrası dekontu bize iletmenizi rica ederiz.\n`
      : `\uD83C\uDFE6 Havale/EFT ile ödeyebilir ya da cihazınızı teslim alırken nakit ödeyebilirsiniz.\n`

    const transactions = getCustomerTransactions(selectedCustomer.id)
    const totalRemaining = transactions.reduce((sum, t) => sum + t.remaining, 0)

    let odemeBilgisi = ""
    if (type === "simple") {
      odemeBilgisi = totalRemaining > 0
        ? `\uD83D\uDCB0 *Toplam Borcunuz:* ${totalRemaining.toLocaleString("tr-TR")} TL\n${paymentLine}`
        : totalRemaining < 0
          ? `\uD83C\uDF89 Borcunuz bulunmamaktadır. Ayrıca fazla ödemeniz nedeniyle *${(-totalRemaining).toLocaleString("tr-TR")} TL* alacağınız bulunmaktadır.`
          : `\uD83C\uDF89 Borcunuz bulunmamaktadır. Teşekkür ederiz!`
    } else {
      if (transactions.length > 0) {
        let detay = `\uD83D\uDCCB *İşlem Detaylarınız:*\n\n`
        transactions.forEach(t => {
          detay += `\uD83D\uDCCC *${t.description}*\n`
          if (t.discount > 0) detay += `   \uD83C\uDFF7\uFE0F İskonto: -${t.discount.toLocaleString("tr-TR")} TL (liste ${t.listTotal.toLocaleString("tr-TR")} TL)\n`
          detay += `   \uD83D\uDCB0 Toplam: ${t.total.toLocaleString("tr-TR")} TL\n`
          detay += `   \uD83D\uDCB5 Alınan: ${t.paid.toLocaleString("tr-TR")} TL\n`
          if (t.remaining > 0) {
            detay += `   \u23F3 Kalan: ${t.remaining.toLocaleString("tr-TR")} TL\n`
          } else if (t.remaining < 0) {
            detay += `   \uD83D\uDCB0 Fazla Ödeme (Alacağınız): ${(-t.remaining).toLocaleString("tr-TR")} TL\n`
          }
          detay += `   \uD83D\uDCC5 Tarih: ${t.date}\n\n`
        })
        if (totalRemaining > 0) {
          detay += `\uD83D\uDCB0 *Toplam Kalan Borç:* ${totalRemaining.toLocaleString("tr-TR")} TL\n${paymentLine}`
        } else if (totalRemaining < 0) {
          detay += `\uD83D\uDCB0 *Toplam Alacağınız:* ${(-totalRemaining).toLocaleString("tr-TR")} TL`
        }
        odemeBilgisi = detay
      } else {
        odemeBilgisi = `\uD83C\uDF89 Borcunuz bulunmamaktadır.`
      }
    }

    const message = renderTemplate(getWhatsAppTemplates().customerDebt, {
      musteri: selectedCustomer.firstName || selectedCustomer.name,
      odeme_bilgisi: odemeBilgisi,
    })

    const cleanPhone = phone.startsWith("0") ? phone.substring(1) : phone
    openWhatsApp("90" + cleanPhone, message)
    setIsWhatsAppOpen(false)
  }

  // Liste yenilenince (ör. Tahsil Et sonrası) açık duran borç/detay penceresindeki müşteri de güncellensin
  useEffect(() => {
    setSelectedCustomer((prev) => {
      if (!prev) return prev
      const fresh = customers.find((c) => c.id === prev.id)
      return fresh && fresh !== prev ? fresh : prev
    })
  }, [customers])

  const manualDebtsOf = (customer: Customer) => (customer.debts || []).filter(d => (d.source ?? "manual") === "manual")

  // Satış / tamir bakiyesini (kısmen ya da tamamen) tahsil eder; kasaya gelir yazılır.
  const handleCollect = async (item: { kind: "sale" | "repair"; id: string; amount: number; label: string }) => {
    const input = await askNumber(`${item.label}\nKalan: ${formatCurrency(item.amount)}\n\nTahsil edilen tutar (TL):`, String(item.amount))
    if (input === null) return
    const amount = Number(String(input).replace(",", "."))
    if (!amount || amount <= 0) {
      showToast("Geçerli bir tutar girin.", "error")
      return
    }
    try {
      const result = await (isManager ? collectBalanceRc8(item.kind, item.id, amount) : collectBalance(item.kind, item.id, amount))
      await loadAll()
      showToast(`${formatCurrency(result.collected)} tahsil edildi.`, "success")
    } catch (e: any) {
      console.error(e)
      showToast(e?.message || "Tahsilat kaydedilemedi.", "error")
    }
  }

  const handleAddDebt = async () => {
    if (!selectedCustomer || !newDebt.amount || !newDebt.description) return
    try {
      const debt = await addDebt(selectedCustomer.id, {
        amount: Number(newDebt.amount),
        description: newDebt.description,
      })
      setCustomers(customers.map(c =>
        c.id === selectedCustomer.id
          ? { ...c, debts: [...(c.debts || []), debt], totalDebt: (c.totalDebt || 0) + debt.amount, status: "active" as const }
          : c
      ))
      setNewDebt({ amount: 0, description: "" })
      setIsDebtOpen(false)
      showToast("Borç eklendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Borç eklenirken bir sorun oluştu.", "error")
    }
  }

  const handlePayDebt = async (customerId: string, debtId: string) => {
    const customer = customers.find(c => c.id === customerId)
    const paidAmount = customer?.debts?.find(d => d.id === debtId)?.amount || 0
    try {
      await payDebt(debtId)
      setCustomers(customers.map(c => {
        if (c.id !== customerId) return c
        const updatedDebts = (c.debts || []).map(d => d.id === debtId ? { ...d, status: "paid" as const } : d)
        return { ...c, debts: updatedDebts, totalDebt: Math.max(0, (c.totalDebt || 0) - paidAmount) }
      }))
      showToast("Borç ödendi olarak işaretlendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Borç güncellenirken bir sorun oluştu.", "error")
    }
  }

  // En eski ödenmemiş borcun kaç gündür beklediğini hesaplar (vade takibi için).
  const getOldestUnpaidDebtAge = (customer: Customer): number | null => {
    const unpaid = (customer.debts || []).filter(d => d.status === "unpaid" && d.date)
    if (unpaid.length === 0) return null
    const oldest = unpaid.reduce((min, d) => (d.date < min ? d.date : min), unpaid[0].date)
    const diff = Math.floor((Date.now() - new Date(oldest).getTime()) / 86400000)
    return diff >= 0 ? diff : null
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(amount || 0)
  }

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-white">Yükleniyor...</div>
      </div>
    )
  }

  if (checking) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">Yetki kontrolü yapılıyor...</p>
        </div>
      </div>
    )
  }

  if (!authorized) return null


  return (
    <div className="space-y-6">
      {numberPromptNode}
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight text-white">👥 Müşteri Yönetimi</h1>
        <div className="flex items-center gap-2 flex-wrap justify-end">
        <Button variant="outline" onClick={exportCustomers} className="border-slate-600 text-slate-300 hover:text-white">
          <Download className="mr-2 h-4 w-4" />Excel
        </Button>
        <Button variant="outline" onClick={exportDebtAging} className="border-slate-600 text-amber-400 hover:text-amber-300">
          <Download className="mr-2 h-4 w-4" />Borç Raporu
        </Button>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-emerald-600 hover:bg-emerald-700">
              <Plus className="mr-2 h-4 w-4" />
              Yeni Müşteri
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px] bg-slate-900 border-slate-800 text-white">
            <DialogHeader>
              <DialogTitle className="text-white">Yeni Müşteri Ekle</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Ad *</label>
                  <Input
                    value={newCustomer.firstName || ""}
                    onChange={(e) => setNewCustomer({ ...newCustomer, firstName: e.target.value })}
                    placeholder="Ahmet"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Soyad *</label>
                  <Input
                    value={newCustomer.lastName || ""}
                    onChange={(e) => setNewCustomer({ ...newCustomer, lastName: e.target.value })}
                    placeholder="Yılmaz"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Telefon *</label>
                  <PhoneInput
                    value={newCustomer.phone || newCustomer.phone1 || ""}
                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value, phone1: e.target.value })}
                    placeholder="0555 123 4567"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Telefon 2</label>
                  <PhoneInput
                    value={newCustomer.phone2 || ""}
                    onChange={(e) => setNewCustomer({ ...newCustomer, phone2: e.target.value })}
                    placeholder="0555 987 6543"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">E-posta</label>
                <Input
                  type="email"
                  value={newCustomer.email || ""}
                  onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                  placeholder="ornek@email.com"
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Şehir</label>
                  <Select
                    value={newCustomer.city || "İstanbul"}
                    onValueChange={(value) => setNewCustomer({ ...newCustomer, city: value })}
                  >
                    <SelectTrigger className="bg-slate-800 border-slate-700 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-700">
                      <SelectItem value="İstanbul" className="text-white">İstanbul</SelectItem>
                      <SelectItem value="Ankara" className="text-white">Ankara</SelectItem>
                      <SelectItem value="İzmir" className="text-white">İzmir</SelectItem>
                      <SelectItem value="Bursa" className="text-white">Bursa</SelectItem>
                      <SelectItem value="Antalya" className="text-white">Antalya</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Adres</label>
                  <Input
                    value={newCustomer.address || ""}
                    onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                    placeholder="İlçe, Semt"
                    className="bg-slate-800 border-slate-700 text-white"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Notlar</label>
                <Input
                  value={newCustomer.notes || ""}
                  onChange={(e) => setNewCustomer({ ...newCustomer, notes: e.target.value })}
                  placeholder="Müşteri hakkında not..."
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Doğum Tarihi (opsiyonel)</label>
                <Input
                  type="date"
                  value={newCustomer.birthDate || ""}
                  onChange={(e) => setNewCustomer({ ...newCustomer, birthDate: e.target.value })}
                  className="bg-slate-800 border-slate-700 text-white"
                />
              </div>
              <Button 
                onClick={handleAddCustomer} 
                disabled={!newCustomer.firstName || !newCustomer.lastName || (!newCustomer.phone && !newCustomer.phone1)}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                <Save className="mr-2 h-4 w-4" />
                Müşteri Ekle
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card onClick={() => setStatKey("all")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Toplam Müşteri</CardTitle>
            <Users className="h-4 w-4 text-blue-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-white">{customers.length}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatKey("active")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Aktif Müşteri</CardTitle>
            <Users className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-400">{activeCount}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatKey("debtors")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Borçlu Müşteri</CardTitle>
            <CreditCard className="h-4 w-4 text-red-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-400">{debtCount}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatKey("debt")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Toplam Borç</CardTitle>
            <CreditCard className="h-4 w-4 text-orange-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-400">{formatCurrency(totalDebt)}</div>
          </CardContent>
        </Card>
        {totalCustomerCredit > 0 && (
          <Card onClick={() => setStatKey("credit")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-900 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Müşterilerin Bizden Alacağı (Fazla Ödeme)</CardTitle>
              <CreditCard className="h-4 w-4 text-cyan-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-cyan-400">{formatCurrency(totalCustomerCredit)}</div>
            </CardContent>
          </Card>
        )}
      </div>

{(() => {
  const money = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n)
  const defs: Record<string, { title: string; rows: StatRow[]; summary?: string }> = {}
  const rowOf = (c: Customer, right: string, rightClass: string): StatRow => ({
    id: c.id,
    title: c.name,
    tag: c.customerCode,
    subtitle: c.phone || c.phone1 || "",
    right,
    rightClass,
    onClick: () => { setStatKey(null); setSelectedCustomer(c); setIsDetailOpen(true) },
  })
  const debtOf = (c: Customer) => customerDebts.get(c.id) || 0
  const debtors = customers.filter(c => debtOf(c) > 0).sort((a, b) => debtOf(b) - debtOf(a))
  defs.all = { title: "Tüm Müşteriler", rows: customers.map(c => rowOf(c, debtOf(c) > 0 ? money(debtOf(c)) : "", "text-red-400")) }
  defs.active = { title: "Aktif Müşteriler", rows: customers.filter(c => isCustomerActive(c)).map(c => rowOf(c, debtOf(c) > 0 ? money(debtOf(c)) : "", "text-red-400")) }
  defs.debtors = { title: "Borçlu Müşteriler", summary: `Toplam borç: ${money(debtors.reduce((s, c) => s + debtOf(c), 0))}`, rows: debtors.map(c => rowOf(c, money(debtOf(c)), "text-red-400")) }
  defs.debt = { title: "Borç Dağılımı (en çok borçludan)", summary: `Toplam borç: ${money(debtors.reduce((s, c) => s + debtOf(c), 0))}`, rows: debtors.map(c => rowOf(c, money(debtOf(c)), "text-orange-400")) }
  const credits = customers.filter(c => debtOf(c) < 0)
  defs.credit = { title: "Fazla Ödemesi Olan Müşteriler", rows: credits.map(c => rowOf(c, money(-debtOf(c)), "text-cyan-400")) }
  const def = statKey ? defs[statKey] : null
  return <StatListDialog open={!!def} onOpenChange={(o) => { if (!o) setStatKey(null) }} title={def?.title || ""} rows={def?.rows || []} summary={def?.summary} />
})()}

      <Card className="bg-slate-900 border-slate-800">
        <CardHeader>
          <CardTitle className="text-white">Müşteri Listesi</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center mb-4">
            <div className="flex items-center gap-2 flex-1">
              <Search className="h-4 w-4 text-slate-500" />
              <Input
                placeholder="Müşteri ara (isim, telefon, ID)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="max-w-sm bg-slate-800 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[140px] bg-slate-800 border-slate-700 text-white">
                <SelectValue placeholder="Durum" />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                <SelectItem value="all" className="text-white">Tümü</SelectItem>
                <SelectItem value="active" className="text-white">Aktif</SelectItem>
                <SelectItem value="inactive" className="text-white">Pasif</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            {filteredCustomers.slice((listPage - 1) * PAGE_SIZE, listPage * PAGE_SIZE).map((customer) => {
              const debt = customerDebts.get(customer.id) || 0
              const hasDebt = debt > 0
              const hasCredit = debt < 0
              const isActive = isCustomerActive(customer)

              return (
                <div key={customer.id} className="flex flex-col sm:flex-row items-start gap-4 rounded-lg border border-slate-700 bg-slate-800/50 p-4 cursor-pointer hover:bg-slate-800 transition-colors" onClick={() => openDetailDialog(customer)}>
                  <Avatar className="h-12 w-12 shrink-0">
                    <AvatarFallback className="bg-blue-600 text-white text-lg">
                      {getInitials(customer.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-semibold text-lg text-white">{customer.name}</span>
                      <Badge variant="outline" className="border-slate-600 text-slate-400 font-mono text-xs">{customer.customerCode || "—"}</Badge>
                      {isActive || hasDebt ? (
                        <Badge 
                          onClick={(e) => { e.stopPropagation(); toggleStatus(customer.id); }}
                          className="bg-emerald-900/50 text-emerald-300 border-emerald-700 cursor-pointer hover:opacity-80"
                        >
                          Aktif
                        </Badge>
                      ) : (
                        <Badge 
                          onClick={(e) => { e.stopPropagation(); toggleStatus(customer.id); }}
                          className="bg-slate-700 text-slate-300 cursor-pointer hover:opacity-80"
                        >
                          Pasif
                        </Badge>
                      )}
                      {hasDebt && (
                        <Badge className="bg-red-900/50 text-red-300 border-red-700">
                          {formatCurrency(debt)} Borç
                        </Badge>
                      )}
                      {hasCredit && (
                        <Badge className="bg-cyan-900/50 text-cyan-300 border-cyan-700">
                          {formatCurrency(-debt)} Alacaklı
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-sm text-slate-400">
                      <div className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {customer.phone || customer.phone1 || "-"}
                      </div>
                      <div className="flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {customer.email || "-"}
                      </div>
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {customer.city}
                      </div>
                      <div className="flex items-center gap-1">
                        <History className="h-3 w-3" />
                        Son ziyaret: {customer.lastVisit}
                      </div>
                    </div>
                    {hasDebt && (
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <CreditCard className="h-3 w-3 text-red-400" />
                        <span className="text-red-400 font-medium text-sm">Borç: {formatCurrency(debt)}</span>
                        {(() => {
                          const days = getOldestUnpaidDebtAge(customer)
                          if (days === null) return null
                          if (days >= 60) return <span className="text-xs px-1.5 py-0.5 rounded bg-red-900/50 text-red-300 border border-red-700">⏰ {days} gündür ödenmedi</span>
                          if (days >= 30) return <span className="text-xs px-1.5 py-0.5 rounded bg-amber-900/50 text-amber-300 border border-amber-700">⏰ {days} gündür ödenmedi</span>
                          return <span className="text-xs text-slate-500">{days} gün önce</span>
                        })()}
                      </div>
                    )}
                    {hasCredit && (
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <CreditCard className="h-3 w-3 text-cyan-400" />
                        <span className="text-cyan-400 font-medium text-sm">Alacaklı: {formatCurrency(-debt)} (fazla ödeme)</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-row flex-wrap sm:flex-col gap-2 w-full sm:w-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="outline" onClick={() => openWhatsAppDialog(customer)} className="border-green-600 text-green-400 hover:text-green-300 hover:bg-green-500/10">
                      <MessageCircle className="h-4 w-4 mr-1" />WhatsApp
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => printRecordLabel({ kind: "customer", id: customer.id, code: customer.customerCode, title: customer.name, lines: [customer.phone || customer.phone1 || ""] })} className="border-slate-600 text-slate-300 hover:text-white">
                      <QrCode className="h-4 w-4 mr-1" />Etiket
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openDebtDialog(customer)} className="border-slate-600 text-slate-300 hover:text-white">
                      <CreditCard className="h-4 w-4 mr-1" />Borç
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEdit(customer)} className="border-blue-600 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10">
                      <Edit3 className="h-4 w-4 mr-1" />Düzenle
                    </Button>
                    {isManager && (
                    <Button size="sm" variant="outline" onClick={() => { setMergeSource(customer); setMergeTargetId("") }} className="border-slate-600 text-slate-300 hover:text-white">
                      <GitMerge className="h-4 w-4 mr-1" />Birleştir
                    </Button>
                    )}
                    {isManager && (
                    <Button size="sm" variant="destructive" onClick={() => handleDeleteCustomer(customer.id)}>
                      <Trash2 className="h-4 w-4 mr-1" />Sil
                    </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <Pagination
            currentPage={listPage}
            totalPages={Math.ceil(filteredCustomers.length / PAGE_SIZE)}
            goToPage={(p) => setListPage(Math.max(1, Math.min(p, Math.ceil(filteredCustomers.length / PAGE_SIZE))))}
            goToNext={() => setListPage(p => Math.min(p + 1, Math.ceil(filteredCustomers.length / PAGE_SIZE)))}
            goToPrev={() => setListPage(p => Math.max(p - 1, 1))}
            totalItems={filteredCustomers.length}
            pageSize={PAGE_SIZE}
          />
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[600px] bg-slate-900 border-slate-800 text-white max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white">Müşteri Detayı - {selectedCustomer?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {selectedCustomer && (
              <>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="text-slate-400">Telefon:</div>
                  <div className="text-white">{selectedCustomer.phone || selectedCustomer.phone1 || "-"}</div>
                  {(selectedCustomer.phone2 || selectedCustomer.phone2) && (
                    <>
                      <div className="text-slate-400">Telefon 2:</div>
                      <div className="text-white">{selectedCustomer.phone2}</div>
                    </>
                  )}
                  <div className="text-slate-400">E-posta:</div>
                  <div className="text-white">{selectedCustomer.email || "-"}</div>
                  <div className="text-slate-400">Şehir:</div>
                  <div className="text-white">{selectedCustomer.city}</div>
                  <div className="text-slate-400">Adres:</div>
                  <div className="text-white">{selectedCustomer.address || "-"}</div>
                  <div className="text-slate-400">Durum:</div>
                  <div>
                    <Badge 
                      onClick={() => toggleStatus(selectedCustomer.id)}
                      className={`cursor-pointer hover:opacity-80 ${isCustomerActive(selectedCustomer) ? "bg-emerald-900/50 text-emerald-300 border-emerald-700" : "bg-slate-700 text-slate-300"}`}
                    >
                      {isCustomerActive(selectedCustomer) ? "Aktif" : "Pasif"}
                    </Badge>
                  </div>
                  {(() => {
                    const debt = getCustomerDebt(selectedCustomer)
                    if (debt > 0) {
                      return (
                        <>
                          <div className="text-slate-400">Toplam Borç:</div>
                          <div className="text-red-400 font-bold">{formatCurrency(debt)}</div>
                        </>
                      )
                    }
                    return null
                  })()}
                </div>

                <div className="border-t border-slate-700 pt-4">
                  <h3 className="text-lg font-semibold text-white mb-3">İşlem Geçmişi</h3>
                  {(() => {
                    const transactions = getCustomerTransactions(selectedCustomer.id)
                    if (transactions.length === 0) {
                      return <p className="text-slate-500">Henüz işlem bulunmuyor.</p>
                    }
                    return (
                      <div className="space-y-2">
                        {transactions.map(t => (
                          <div key={`${t.type}-${t.id}`} className="p-3 bg-slate-800 rounded-lg border border-slate-700">
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="text-sm font-medium text-white">{t.description}</div>
                                <div className="text-xs text-slate-400">{t.date} • {t.type === "repair" ? "Tamir" : "Satış"}</div>
                              </div>
                              <div className="text-right">
                                {t.discount > 0 && (
                                  <>
                                    <div className="text-xs text-slate-500">Liste: <s>{formatCurrency(t.listTotal)}</s></div>
                                    <div className="text-xs text-amber-400">🏷️ İskonto: −{formatCurrency(t.discount)}</div>
                                  </>
                                )}
                                <div className="text-sm text-white">Toplam: {formatCurrency(t.total)}</div>
                                {t.gift ? (
                                  <div className="text-xs text-purple-300">🎁 Bedelsiz (eşantiyon)</div>
                                ) : (
                                  <div className="text-xs text-emerald-400">Alınan: {formatCurrency(t.paid)}</div>
                                )}
                                {t.remaining > 0 && (
                                  <div className="text-xs text-red-400">Kalan: {formatCurrency(t.remaining)}</div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                        <div className="flex justify-between pt-2 border-t border-slate-700">
                          <span className="text-sm font-medium text-slate-300">Toplam Kalan Borç:</span>
                          <span className="text-sm font-bold text-red-400">
                            {formatCurrency(transactions.reduce((sum, t) => sum + t.remaining, 0))}
                          </span>
                        </div>
                      </div>
                    )
                  })()}
                </div>

                {manualDebtsOf(selectedCustomer).length > 0 && (
                  <div className="border-t border-slate-700 pt-4">
                    <h3 className="text-lg font-semibold text-white mb-3">Manuel Borçlar</h3>
                    <div className="space-y-2">
                      {manualDebtsOf(selectedCustomer).map(debt => (
                        <div key={debt.id} className="flex justify-between p-2 bg-slate-800 rounded-lg">
                          <div>
                            <div className="text-sm text-white">{debt.description}</div>
                            <div className="text-xs text-slate-400">{debt.date}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-white">{formatCurrency(debt.amount)}</span>
                            {debt.status === "unpaid" ? (
                              <Badge className="bg-red-900/50 text-red-300">Ödenmedi</Badge>
                            ) : (
                              <Badge className="bg-emerald-900/50 text-emerald-300">Ödendi</Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Dialog */}
      <CustomerWhatsAppDialog
        open={isWhatsAppOpen}
        onOpenChange={setIsWhatsAppOpen}
        customerName={selectedCustomer?.name}
        onSend={sendWhatsApp}
      />

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[500px] bg-slate-900 border-slate-800 text-white max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white">Müşteri Düzenle</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Ad</label>
                <Input value={newCustomer.firstName || ""} onChange={(e) => setNewCustomer({...newCustomer, firstName: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Soyad</label>
                <Input value={newCustomer.lastName || ""} onChange={(e) => setNewCustomer({...newCustomer, lastName: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Telefon</label>
                <PhoneInput value={newCustomer.phone || newCustomer.phone1 || ""} onChange={(e) => setNewCustomer({...newCustomer, phone: e.target.value, phone1: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Telefon 2</label>
                <PhoneInput value={newCustomer.phone2 || ""} onChange={(e) => setNewCustomer({...newCustomer, phone2: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">E-posta</label>
              <Input value={newCustomer.email || ""} onChange={(e) => setNewCustomer({...newCustomer, email: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Şehir</label>
                <Input value={newCustomer.city || ""} onChange={(e) => setNewCustomer({...newCustomer, city: e.target.value})} placeholder="Ankara" className="bg-slate-800 border-slate-700 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Adres</label>
                <Input value={newCustomer.address || ""} onChange={(e) => setNewCustomer({...newCustomer, address: e.target.value})} placeholder="İlçe, Semt" className="bg-slate-800 border-slate-700 text-white" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Notlar</label>
              <Input value={newCustomer.notes || ""} onChange={(e) => setNewCustomer({...newCustomer, notes: e.target.value})} placeholder="Müşteri hakkında not..." className="bg-slate-800 border-slate-700 text-white" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Doğum Tarihi</label>
              <Input type="date" value={newCustomer.birthDate || ""} onChange={(e) => setNewCustomer({...newCustomer, birthDate: e.target.value})} className="bg-slate-800 border-slate-700 text-white" />
            </div>
            <Button onClick={handleEditCustomer} className="bg-emerald-600 hover:bg-emerald-700">
              <Save className="mr-2 h-4 w-4" />
              Güncelle
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mükerrer müşteri birleştirme */}
      <Dialog open={!!mergeSource} onOpenChange={(o) => { if (!o) setMergeSource(null) }}>
        <DialogContent className="sm:max-w-[480px] bg-slate-900 border-slate-800 text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Müşteri Birleştir</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-400">
              <span className="text-white font-medium">{mergeSource?.name}</span> kaydının tüm satış, tamir, borç ve diğer kayıtları aşağıda seçeceğiniz müşteriye taşınır; bu kayıt silinir.
            </p>
            <Select value={mergeTargetId} onValueChange={setMergeTargetId}>
              <SelectTrigger className="bg-slate-800 border-slate-700 text-white">
                <SelectValue placeholder="Hangi müşteriyle birleşsin?" />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700 max-h-60">
                {customers.filter(c => c.id !== mergeSource?.id).map(c => (
                  <SelectItem key={c.id} value={c.id} className="text-white">{c.name} — {c.phone || c.phone1} {c.customerCode ? `(${c.customerCode})` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleMerge} disabled={!mergeTargetId} className="w-full bg-amber-600 hover:bg-amber-700">
              <GitMerge className="mr-2 h-4 w-4" />Birleştir
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CustomerDebtDialog
        open={isDebtOpen}
        onOpenChange={setIsDebtOpen}
        customerName={selectedCustomer?.name}
        debts={selectedCustomer ? manualDebtsOf(selectedCustomer) : []}
        relatedDebts={selectedCustomer ? [
          ...repairs
            .filter(r => belongsTo(selectedCustomer, r) && r.paymentType !== "gift" && r.remaining !== 0)
            .map(r => ({ label: `Tamir: ${r.brand} ${r.model}`, amount: r.remaining, code: r.repairCode, kind: "repair" as const, id: r.id })),
          ...activeSales(sales)
            .filter(s => belongsTo(selectedCustomer, s) && s.paymentMethod !== "gift" && s.remaining !== 0)
            .map(s => ({ label: `Satış: ${(s.items || []).map(i => i.name).join(", ")}`, amount: s.remaining, code: s.saleCode, kind: "sale" as const, id: s.id })),
        ] : []}
        onCollect={handleCollect}
        onSettle={() => setSettleOpen(true)}
        onPayDebt={(debtId) => handlePayDebt(selectedCustomer!.id, debtId)}
        newDebt={newDebt}
        onNewDebtChange={setNewDebt}
        onAddDebt={handleAddDebt}
        formatCurrency={formatCurrency}
      />
      <SettleDialog
        open={settleOpen}
        kind="customer"
        presetCustomerId={selectedCustomer?.id}
        onClose={() => setSettleOpen(false)}
        onDone={(msg) => { showToast(msg, "success"); loadAll() }}
      />
    </div>
  )
}