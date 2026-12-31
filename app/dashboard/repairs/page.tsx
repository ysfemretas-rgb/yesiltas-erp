"use client"

import { appendPresetPreservingText, dailyRepairSummary } from "@/lib/repairSummary"
import { appConfirm } from "@/lib/appDialogs"
import { supabase } from "@/lib/supabase"
import { PartOrderDialog } from "@/components/repairs/PartOrderDialog"
import { findWarrantyReturn } from "@/lib/repairWarranty"
import { isSparePart } from "@/lib/productKinds"
import { PhoneInput } from "@/components/PhoneInput"
import { RepairService, DEFAULT_REPAIR_SERVICES, normalizeServices, servicesTotal } from "@/lib/repairServices"
import { SearchPicker } from "@/components/SearchPicker"
import { PHONE_BRANDS, PHONE_CATALOG } from "@/lib/productCatalog"
import { openWhatsApp } from "@/lib/whatsapp"
import { localDateStr } from "@/lib/dates"
import { Toast, useToast } from "@/components/toast"
import { usePageAccess } from "@/hooks/usePageAccess"
import { useIsManager } from "@/hooks/useIsManager"
import { Repair, RepairPart, fetchRepairs, createRepair, updateRepair, deleteRepair, changeRepairParts, cancelUnpaidRepairRc9, cancelPaidRepairRc14 } from "@/lib/repairs"
import { repairFeeError, parseRepairFee, parseRepairDiscount } from "@/lib/repairFee"
import { partFeeChange, savedPartValue, roundMoney } from "@/lib/repairPartPricing"
import { InventoryItem, fetchSelectableInventory } from "@/lib/inventory"
import { fetchStaff, StaffMember } from "@/lib/staff"
import { useExchangeRates } from "@/hooks/useExchangeRates"
import { exportToExcel } from "@/lib/exportExcel"
import { SignaturePad } from "@/components/SignaturePad"
import { CustomerPicker } from "@/components/CustomerPicker"
import { RepairBoardDialog } from "@/components/repairs/RepairBoardDialog"
import { REPAIR_STAGES, RepairStage, QC_ITEMS, RepairQuote, QUOTE_LABELS, stageOf, stageLabel, statusForStage, reconcileStage, qcProgress, deliveryState } from "@/lib/repairWorkflow"
import { lastExtraCost, extraCostRequestNote, extraCostDecisionNote, extraCostApprovalMessage, appendNote as appendExtraCostNote } from "@/lib/extraCost"
import { printRepairQuote } from "@/lib/repairQuote"
import { logActivity } from "@/lib/activityLog"
import { resolveScan } from "@/lib/recordLookup"
import { Pagination } from "@/components/Pagination"
import { Download as DownloadIcon, Trash2 as TrashIcon, Package as PackageIcon, ScanLine } from "lucide-react"
import { RepairNote as Note, fetchRepairNotes, createRepairNote } from "@/lib/repairNotes"
import { fetchCustomers, createCustomer, ensureRepairCustomer } from "@/lib/customers"
import { validatePhone } from "@/lib/validation"
import { createTransaction, deleteTransactionsBySource } from "@/lib/finance"
import { getWhatsAppTemplates, renderTemplate } from "@/lib/whatsappTemplates"
import { QrDialog } from "@/components/repairs/QrDialog"
import { NoteDialog } from "@/components/repairs/NoteDialog"
import { getRepairStatusBadge as getStatusBadge, getRepairPaymentBadge as getPaymentBadge, formatCurrency } from "@/components/repairs/RepairBadges"
import { useDeliveryBalanceChoice } from "@/components/repairs/DeliveryBalanceDialog"
import { useNumberPrompt } from "@/components/NumberPrompt"

import { useState, useEffect, useMemo, useRef, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { validateIMEI } from "@/lib/validation"
import { 
  Wrench, 
  Plus, 
  Search, 
  CheckCircle, 
  AlertCircle,
  MessageCircle,
  Pencil,
  Trash2,
  QrCode,
  Printer
} from "lucide-react"
import { repairMargin } from "@/lib/repairMargin"
import { printRepairDelivery } from "@/lib/repairDelivery"
import { printThermalRepair } from "@/lib/thermalRepair"
import { printRepairReceipt } from "@/lib/repairReceipt"
import { BarcodeScannerDialog } from "@/components/BarcodeScannerDialog"


interface Customer {
  id: string
  customerCode?: string
  name: string
  phone1: string
  phone2: string
  email: string
  address: string
}


function RepairsPageContent() {
  const { toast, showToast, hideToast } = useToast()
  const { ask: askDeliveryChoice, node: deliveryChoiceNode } = useDeliveryBalanceChoice()
  const { ask: askAmount, node: numberPromptNode } = useNumberPrompt()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { authorized, checking } = usePageAccess("Tamir")
  const isManager = useIsManager()

  const [repairs, setRepairs] = useState<Repair[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isNoteDialogOpen, setIsNoteDialogOpen] = useState(false)
  const [isQrDialogOpen, setIsQrDialogOpen] = useState(false)
  const [isRepairScannerOpen, setIsRepairScannerOpen] = useState(false)
  const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false)
  const [selectedRepair, setSelectedRepair] = useState<Repair | null>(null)
  const [noteText, setNoteText] = useState("")
  const [customerId, setCustomerId] = useState<string>("")
  const [customerName, setCustomerName] = useState("")
  const [phone1, setPhone1] = useState("")
  const [phone2, setPhone2] = useState("")
  const [device, setDevice] = useState("Telefon") // çoğu kayıt telefon: marka/model listeden seçilsin
  const [brand, setBrand] = useState("")
  const [model, setModel] = useState("")
  const [issue, setIssue] = useState("")
  const [imei, setImei] = useState("")
  const [cost, setCost] = useState("")
  const feeError = repairFeeError(cost)
  const feeValue = parseRepairFee(cost)
  const [laborCost, setLaborCost] = useState("")
  const laborCostInvalid = laborCost.trim() !== "" && (!/^\d+(?:[.,]\d{1,2})?$/.test(laborCost.trim()) || !Number.isFinite(Number(laborCost.replace(",", "."))) || Number(laborCost.replace(",", ".")) > 9999999999)
  const partBusy = useRef(false)
  const [partsBusy, setPartsBusy] = useState(false)
  const [partSearch, setPartSearch] = useState("")
  // Yeni tamirde kullanılacak parçalar: kayıt açılırken stoktan otomatik düşer; ücret parçaların satış fiyatı + işçilik %'sinden çıkar
  const [partsMode, setPartsMode] = useState<"known" | "unknown">("known")
  const [formParts, setFormParts] = useState<(RepairPart & { salePrice: number })[]>([])
  const [formPartId, setFormPartId] = useState("")
  const [formPartQty, setFormPartQty] = useState("1")
  const [defaultMarkup, setDefaultMarkup] = useState(30)
  const [markupPct, setMarkupPct] = useState("30")
  const [costAuto, setCostAuto] = useState(true)
  // Hazır işlemler (ekran değişimi, batarya değişimi...): fiyatlar Ayarlar'dan; "Özel fiyat" seçilirse tutar elle yazılır
  const [services, setServices] = useState<RepairService[]>(DEFAULT_REPAIR_SERVICES)
  const [selectedServices, setSelectedServices] = useState<string[]>([])
  const [customPrice, setCustomPrice] = useState(false)
  const [openPartsId, setOpenPartsId] = useState<string | null>(null) // listede "Kullanılan parçalar" detayı açık olan tamir
  const [partOrderRepair, setPartOrderRepair] = useState<Repair | null>(null) // parça siparişi penceresi
  const [repairWarrantyDays, setRepairWarrantyDays] = useState(90) // tamir garantisi (gün): bu süre içinde tekrar gelen cihaz "garanti dönüşü"
  const [discount, setDiscount] = useState("")
  const [serverDiscountLimit, setServerDiscountLimit] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    supabase.from("sale_discount_policy_v88").select("max_percent").eq("id", 1).single().then(({ data, error }) => {
      const value = Number(data?.max_percent)
      if (active && !error && data && Number.isFinite(value) && value >= 0 && value <= 100) setServerDiscountLimit(value)
    })
    return () => { active = false }
  }, [])
  const maxDiscountPercent = serverDiscountLimit ?? 0
  const repairDiscountLimit = (gross: number) => Math.floor(Math.round(gross * 100) * Math.round(maxDiscountPercent * 100) / 10000) / 100
  const repairDiscountError = (raw: string, gross: number | null): string | null => {
    const value = parseRepairDiscount(raw)
    if (value === null) return "Geçerli, negatif olmayan ve en fazla iki ondalıklı iskonto giriniz."
    if (gross === null) return "Önce geçerli servis ücreti giriniz."
    if (serverDiscountLimit === null) return "Sunucu iskonto sınırı okunamadı. Sayfayı yenileyin."
    return value > repairDiscountLimit(gross) ? "İskonto maksimum %" + maxDiscountPercent + " sınırını aşıyor." : null
  }
  const discountValue = parseRepairDiscount(discount)
  const discountError = repairDiscountError(discount, feeValue)
  const [paymentType, setPaymentType] = useState<string>("unpaid")
  const [paidAmount, setPaidAmount] = useState("")
  const [notesInput, setNotesInput] = useState("")
  const [technicianInput, setTechnicianInput] = useState("")
  const [estimatedInput, setEstimatedInput] = useState("")
  const [newEstimated, setNewEstimated] = useState("")
  const [boardOpen, setBoardOpen] = useState(false)
  const [statDialog, setStatDialog] = useState<null | "all" | "waiting" | "in_progress" | "completed" | "revenue" | "remaining" | "credit">(null)
  const [quoteAmount, setQuoteAmount] = useState("")
  const [quoteNote, setQuoteNote] = useState("")
  const [extraCostAmount, setExtraCostAmount] = useState("")
  const [extraCostNote, setExtraCostNote] = useState("")
  const [staffList, setStaffList] = useState<StaffMember[]>([])
  const [stockItems, setStockItems] = useState<InventoryItem[]>([])
  const [showAllParts, setShowAllParts] = useState(false) // varsayılan: sadece yedek parça kategorisi; gerekirse tüm ürünler
  const partItems = useMemo(() => stockItems.filter((i) => i.quantity > 0 && (showAllParts || isSparePart(i)) && `${i.name} ${i.productCode || ""} ${i.supplierBarcode || ""} ${i.manufacturerCode || ""} ${i.compatibleModels || ""}`.toLowerCase().includes(partSearch.trim().toLowerCase())), [stockItems, showAllParts, partSearch])
  const [partProductId, setPartProductId] = useState("")
  const [partQty, setPartQty] = useState("1")
  const [listPage, setListPage] = useState(1)
  const PAGE_SIZE = 20
  const { rates } = useExchangeRates()
  const [isNewCustomer, setIsNewCustomer] = useState(false)
  const [newCustomerName, setNewCustomerName] = useState("")
  const [newCustomerPhone1, setNewCustomerPhone1] = useState("")
  const [newCustomerPhone2, setNewCustomerPhone2] = useState("")
  const [newCustomerEmail, setNewCustomerEmail] = useState("")
  const [newCustomerAddress, setNewCustomerAddress] = useState("")
  // Otomatik ücret: parçaların satış fiyatları toplamı + üzerine işçilik %'si. Elle değiştirilirse otomatik hesap durur.
  const partsSaleTotal = useMemo(() => formParts.reduce((sum, p) => sum + p.salePrice * p.quantity, 0), [formParts])
  const servicesSum = useMemo(() => servicesTotal(selectedServices, services), [selectedServices, services])
  // İşlem seçildiyse: parçalar düz satış fiyatı + işlem fiyatları (işçilik işlemin içinde). Seçilmediyse: parçalar + işçilik %.
  const autoPrice = useMemo(
    () => Math.round(servicesSum > 0 ? partsSaleTotal + servicesSum : partsSaleTotal * (1 + (Number(String(markupPct).replace(",", ".")) || 0) / 100)),
    [partsSaleTotal, servicesSum, markupPct]
  )
  useEffect(() => {
    if (isDialogOpen && !customPrice && costAuto) setCost(String(autoPrice))
  }, [autoPrice, customPrice, costAuto, isDialogOpen])

  // Garanti dönüşü: aynı cihaz önceki tamirden sonra garanti süresi içinde tekrar geldiyse kartta işaretlenir
  const warrantyHits = useMemo(() => {
    const m = new Map<string, { prev: Repair; daysSince: number }>()
    if (repairWarrantyDays <= 0) return m
    for (const r of repairs) {
      const hit = findWarrantyReturn(r, repairs, repairWarrantyDays)
      if (hit) m.set(r.id, { prev: hit.prev as Repair, daysSince: hit.daysSince })
    }
    return m
  }, [repairs, repairWarrantyDays])

  const formWarranty = useMemo(() => {
    if (repairWarrantyDays <= 0 || (!imei.trim() && !model.trim())) return null
    const cust = customers.find((c) => c.id === customerId)
    return findWarrantyReturn(
      { id: "__yeni__", imei, customerCode: cust?.customerCode, customerName: cust?.name || customerName, brand, model, createdAt: localDateStr() },
      repairs,
      repairWarrantyDays
    )
  }, [imei, model, brand, customerId, customerName, customers, repairs, repairWarrantyDays])

  useEffect(() => {
    let cancelled = false

    try {
      const companyRaw = typeof window !== "undefined" ? localStorage.getItem("yt_company") : null
      if (companyRaw) {
        const parsed = JSON.parse(companyRaw)
        if (typeof parsed?.repairWarrantyDays === "number" && parsed.repairWarrantyDays >= 0) setRepairWarrantyDays(parsed.repairWarrantyDays)
        if (Array.isArray(parsed?.repairServices)) setServices(normalizeServices(parsed.repairServices))
        if (typeof parsed?.repairMarkupPercent === "number") { setDefaultMarkup(parsed.repairMarkupPercent); setMarkupPct(String(parsed.repairMarkupPercent)) }
      }
    } catch (e) {
      console.error("Şirket ayarları okunamadı:", e)
    }

    fetchRepairNotes()
      .then((data) => {
        if (!cancelled) setNotes(data)
      })
      .catch((e) => console.error("Not verisi yüklenemedi:", e))

    fetchCustomers()
      .then((data) => {
        if (!cancelled) setCustomers(data.map(c => ({ id: c.id, customerCode: c.customerCode, name: c.name, phone1: c.phone1 || c.phone, phone2: c.phone2, email: c.email, address: c.address })))
      })
      .catch((e) => console.error("Müşteriler yüklenemedi:", e))

    fetchRepairs()
      .then((data) => {
        if (!cancelled) setRepairs(data)
      })
      .catch((e) => {
        console.error("Tamir kayıtları yüklenemedi:", e)
        if (!cancelled) showToast("Tamir kayıtları yüklenirken bir sorun oluştu.", "error")
      })

    return () => { cancelled = true }
  }, [])
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("yt_repairs", JSON.stringify(repairs))
    }
  }, [repairs])
  const filteredRepairs = useMemo(() => {
    return repairs.filter((r) => {
      const matchesSearch =
        search === "" ||
        r.customerName.toLowerCase().includes(search.toLowerCase()) ||
        r.phone1.includes(search) ||
        r.phone2.includes(search) ||
        r.device.toLowerCase().includes(search.toLowerCase()) ||
        r.brand.toLowerCase().includes(search.toLowerCase()) ||
        r.model.toLowerCase().includes(search.toLowerCase()) ||
        (r.repairCode || "").toLowerCase().includes(search.toLowerCase()) ||
        (r.customerCode || "").toLowerCase().includes(search.toLowerCase()) ||
        (r.imei || "").includes(search.trim())
      const matchesStatus = statusFilter === "all" || r.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [repairs, search, statusFilter])
  const stats = useMemo(() => {
    const total = repairs.length
    const waiting = repairs.filter((r) => r.status === "waiting").length
    const inProgress = repairs.filter((r) => r.status === "in_progress").length
    const completed = repairs.filter((r) => r.status === "completed").length
    const totalRevenue = repairs.filter((r) => r.status === "completed").reduce((sum, r) => sum + r.paid, 0)
    const totalRemaining = repairs.reduce((sum, r) => sum + Math.max(0, r.remaining), 0)
    const totalCredit = repairs.reduce((sum, r) => sum + Math.max(0, -r.remaining), 0)
    return { total, waiting, inProgress, completed, totalRevenue, totalRemaining, totalCredit }
  }, [repairs])

  // QR etiketi okutulduğunda (?open=<id> ile gelindiğinde) ilgili tamir
  // kaydını otomatik açar. (React kuralları gereği erken "return"lerden
  // önce, diğer hook'larla aynı yerde tanımlanmalı.)
  useEffect(() => {
    fetchStaff().then(setStaffList).catch((e) => console.error("Personel yüklenemedi:", e))
    // v60: "Çıkanlar"a (iade/hurda/kayıp/hasarlı) taşınan ürünler parça seçiminde
    // artık görünmüyor/kullanılamıyor — bkz. lib/inventory.ts fetchSelectableInventory.
    fetchSelectableInventory().then(setStockItems).catch((e) => console.error("Envanter yüklenemedi:", e))
  }, [])

  useEffect(() => { setListPage(1) }, [search, statusFilter])

  const openEditDialog = (repair: Repair) => {
    setSelectedRepair(repair)
    setCustomerName(repair.customerName)
    setPhone1(repair.phone1)
    setPhone2(repair.phone2)
    setDevice(repair.device)
    setBrand(repair.brand)
    setModel(repair.model)
    setIssue(repair.issue)
    setImei(repair.imei || "")
    setLaborCost(repair.laborCost == null ? "" : String(repair.laborCost))
    setCost((repair.cost + (repair.discount || 0)).toString())
    setDiscount(repair.discount ? repair.discount.toString() : "")
    setPaymentType(repair.paymentType)
    setPaidAmount(repair.paid.toString())
    setNotesInput(repair.notes)
    setTechnicianInput(repair.technician || "")
    setEstimatedInput(repair.estimatedDelivery || "")
    setQuoteAmount(String(repair.quote?.amount ?? (repair.cost + (repair.discount || 0))))
    setQuoteNote(repair.quote?.note || "")
    setPartProductId("")
    setPartSearch("")
    setPartQty("1")
    setIsEditDialogOpen(true)
  }

  useEffect(() => {
    const openId = searchParams.get("open")
    if (!openId || repairs.length === 0) return
    const found = repairs.find((r) => r.id === openId)
    if (found) {
      openEditDialog(found)
      router.replace("/dashboard/repairs")
    } else {
      showToast("QR kodundaki tamir kaydı bulunamadı.", "error")
      router.replace("/dashboard/repairs")
    }
  }, [searchParams, repairs])

  if (checking) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-white">Yetki kontrol ediliyor...</div>
      </div>
    )
  }

  if (!authorized) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-white">Yetkisiz erişim. Yönlendiriliyor...</div>
      </div>
    )
  }


  // Form states

  // New customer form

  // Load from localStorage

  // Save to localStorage



  const handleCustomerSelect = (value: string) => {
    if (value === "new") {
      setIsNewCustomer(true)
      setCustomerId("")
      setCustomerName("")
      setPhone1("")
      setPhone2("")
    } else {
      setIsNewCustomer(false)
      setCustomerId(value)
      const customer = customers.find((c) => c.id.toString() === value)
      if (customer) {
        setCustomerName(customer.name)
        setPhone1(customer.phone1 || "")
        setPhone2(customer.phone2 || "")
      }
    }
  }

  const handleAddNewCustomer = async () => {
    if (!newCustomerName.trim() || !newCustomerPhone1.trim()) return
    if (!validatePhone(newCustomerPhone1)) {
      showToast("Telefon numarası geçerli görünmüyor (05XX XXX XX XX formatında olmalı).", "error")
      return
    }
    try {
      const created = await createCustomer({
        name: newCustomerName,
        firstName: newCustomerName.split(" ")[0] || newCustomerName,
        lastName: newCustomerName.split(" ").slice(1).join(" "),
        phone: newCustomerPhone1,
        phone2: newCustomerPhone2 || "",
        email: newCustomerEmail || "",
        address: newCustomerAddress || "",
        status: "active",
        lastVisit: localDateStr(),
      })
      const newCustomer: Customer = {
        id: created.id,
        name: created.name,
        phone1: created.phone,
        phone2: created.phone2 || "",
        email: created.email,
        address: created.address,
        customerCode: created.customerCode,
      }
      setCustomers([...customers, newCustomer])
      setCustomerId(newCustomer.id)
      setCustomerName(newCustomerName)
      setPhone1(newCustomerPhone1)
      setPhone2(newCustomerPhone2)
      setIsNewCustomerDialogOpen(false)
      setIsNewCustomer(false)
      setNewCustomerName("")
      setNewCustomerPhone1("")
      setNewCustomerPhone2("")
      setNewCustomerEmail("")
      setNewCustomerAddress("")
      showToast("Müşteri eklendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Müşteri eklenirken bir sorun oluştu.", "error")
    }
  }

  // Kalan bakiye artık 0'da sınırlanmıyor: negatif çıkarsa müşteri fazla
  // ödemiş demektir — bu da bize borç değil, müşteriye "alacak" anlamına gelir.
  const calculateRemaining = (totalCost: number, paid: number) => {
    return roundMoney(totalCost - paid)
  }

  const addFinanceTransaction = async (repair: Repair) => {
    if (repair.paid <= 0) return
    try {
      await createTransaction({
        type: "income",
        category: "Tamir Geliri",
        amount: repair.paid,
        description: `${repair.brand} ${repair.model} ${repair.device} Tamiri`,
        date: localDateStr(),
        customer: repair.customerName,
        source: "repair",
        sourceId: repair.id,
      })
    } catch (e) {
      console.error("Finans kaydı oluşturulamadı:", e)
    }
  }

  const validateForm = () => {
    const missingFields: string[] = []

    if (!customerName.trim()) missingFields.push("Müşteri Adi")
    if (!phone1.trim()) missingFields.push("Telefon 1")
    if (!device.trim()) missingFields.push("Cihaz Türü")
    if (!brand.trim()) missingFields.push("Marka")
    if (!issue.trim()) missingFields.push("Arıza Açıklaması")

    if (missingFields.length > 0) {
      showToast("Lütfen zorunlu alanlari doldurun:\n\n" + missingFields.map(f => "• " + f).join("\n"), "error")
      return false
    }
    return true
  }

  const handleAddRepair = async () => {
    if (partBusy.current || !validateForm()) return

    if (laborCostInvalid) { showToast("İşçilik maliyeti geçersiz.", "error"); return }
    const costNum = parseRepairFee(cost)
    if (costNum === null) { showToast(repairFeeError(cost) || "Geçersiz ücret.", "error"); return }
    const discountNum = parseRepairDiscount(discount)
    const discountProblem = repairDiscountError(discount, costNum)
    if (discountNum === null || discountProblem) { showToast(discountProblem || "Geçersiz iskonto.", "error"); return }
    const netCost = roundMoney(Math.max(0, costNum - discountNum))
    const isGift = paymentType === "gift"
    const paidNum = isGift ? 0 : (paymentType === "partial" ? (parseFloat(paidAmount) || 0) : (paymentType === "unpaid" ? 0 : netCost))
    if (!Number.isFinite(paidNum) || paidNum < 0) { showToast("Ödeme tutarı geçersiz.", "error"); return }
    const remainingNum = isGift ? 0 : calculateRemaining(netCost, paidNum)
    partBusy.current = true
    setPartsBusy(true)
    try {
      // Müşteriyi listeden seçmeden ad/telefon yazıldıysa (yeni müşteri) önce Müşteriler'e kaydedilir; aynı telefon
      // zaten kayıtlıysa yenisi AÇILMAZ, tamir o müşteriye bağlanır (çift kayıt olmasın).
      const resolved = await ensureRepairCustomer({ customerId, name: customerName, phone1, phone2 }, customers)
      const customerCodeToUse = resolved.customerCode
      let customerNote = ""
      if (resolved.created) {
        const c = resolved.created
        setCustomers((prev) => [...prev, { id: c.id, name: c.name, phone1: c.phone, phone2: c.phone2 || "", email: c.email, address: c.address, customerCode: c.customerCode }])
        customerNote = " Yeni müşteri Müşteriler sayfasına da eklendi."
      } else if (resolved.existingName) {
        customerNote = ` "${resolved.existingName}" bu telefonla zaten kayıtlıydı, tamir o müşteriye bağlandı.`
      } else if (resolved.error) {
        customerNote = " (Müşteri kaydı oluşturulamadı; tamir yine de kaydedildi.)"
      }
      const newRepair = await createRepair({
        customerCode: customerCodeToUse,
        customerName,
        phone1,
        phone2,
        device,
        brand,
        model,
        issue,
        imei: imei.trim() || undefined,
        status: "waiting",
        cost: netCost,
        laborCost: laborCost.trim() === "" ? null : Number(laborCost.replace(",", ".")),
        discount: discountNum,
        paid: paidNum,
        remaining: remainingNum,
        paymentType: paymentType as Repair["paymentType"],
        notes: [notesInput, selectedServices.length > 0 ? `İşlemler: ${selectedServices.join(", ")}` : ""].filter(Boolean).join("\n"),
        stage: "received",
        estimatedDelivery: newEstimated || "",
        createdAt: localDateStr(),
        ...(partsMode === "known" && formParts.length ? { parts: formParts, partsCost: sumPartsCost(formParts) } : {}),
      })
      const partsNote = newRepair.parts?.length ? ` ${newRepair.parts.length} parça stoktan düşüldü.` : ""
      if (newRepair.parts?.length) fetchSelectableInventory().then(setStockItems).catch(console.error)
      setRepairs(prev => [newRepair, ...prev])

      if (isGift && netCost > 0) {
        // Eşantiyon: müşteriden ücret alınmadı, ama verilen değeri kasaya gider (zarar) olarak yaz.
        try {
          await createTransaction({
            type: "expense",
            category: "Eşantiyon/Bedelsiz Verilen",
            amount: netCost,
            description: `🎁 Eşantiyon: ${newRepair.brand} ${newRepair.model} — ${newRepair.customerName}`,
            date: localDateStr(),
            customer: newRepair.customerName,
            source: "repair",
            sourceId: newRepair.id,
          })
        } catch (e) {
          console.error("Eşantiyon gider kaydı oluşturulamadı:", e)
        }
      } else if (paidNum > 0) {
        // Add to finance if payment made
        await addFinanceTransaction(newRepair)
      }

      resetForm()
      setIsDialogOpen(false)
      showToast(`Tamir kaydı eklendi.${partsNote}${customerNote}`, "success")
    } catch (e) {
      console.error(e)
      showToast((e as any)?.message || "Tamir kaydı eklenirken bir sorun oluştu.", "error")
    } finally { partBusy.current = false; setPartsBusy(false) }
  }

  const handleUpdateRepair = async () => {
    if (!selectedRepair || partBusy.current) return

    const missingFields: string[] = []
    if (!customerName.trim()) missingFields.push("Müşteri Adi")
    if (!phone1.trim()) missingFields.push("Telefon 1")
    if (!device.trim()) missingFields.push("Cihaz Türü")
    if (!brand.trim()) missingFields.push("Marka")
    if (!issue.trim()) missingFields.push("Arıza Açıklaması")

    if (missingFields.length > 0) {
      showToast("Lütfen zorunlu alanlari doldurun:\n\n" + missingFields.map(f => "• " + f).join("\n"), "error")
      return
    }

    if (laborCostInvalid) { showToast("İşçilik maliyeti geçersiz.", "error"); return }
    const costNum = parseRepairFee(cost)
    if (costNum === null) { showToast(repairFeeError(cost) || "Geçersiz ücret.", "error"); return }
    const discountNum = parseRepairDiscount(discount)
    const discountProblem = repairDiscountError(discount, costNum)
    if (discountNum === null || discountProblem) { showToast(discountProblem || "Geçersiz iskonto.", "error"); return }
    const netCost = roundMoney(Math.max(0, costNum - discountNum))
    const isGift = paymentType === "gift"
    const paidNum = isGift ? 0 : (paymentType === "partial"
      ? (paidAmount.trim() === "" ? selectedRepair.paid : Number(paidAmount))
      : (paymentType === "unpaid" ? 0 : netCost))
    if (!Number.isFinite(paidNum) || paidNum < 0) { showToast("Ödeme tutarı geçersiz.", "error"); return }
    const remainingNum = isGift ? 0 : calculateRemaining(netCost, paidNum)

    try {
      const updatedRepair = await updateRepair(selectedRepair.id, {
        customerName,
        phone1,
        phone2,
        device,
        brand,
        model,
        issue,
        imei: imei.trim() || undefined,
        cost: netCost,
        laborCost: laborCost.trim() === "" ? null : Number(laborCost.replace(",", ".")),
        discount: discountNum,
        paid: paidNum,
        remaining: remainingNum,
        paymentType: paymentType as Repair["paymentType"],
        notes: notesInput,
        technician: technicianInput,
        estimatedDelivery: estimatedInput || "",
      })

      setRepairs(repairs.map((r) => r.id === selectedRepair.id ? updatedRepair : r))

      if (isGift && netCost > 0 && selectedRepair.paymentType !== "gift") {
        try {
          await createTransaction({
            type: "expense",
            category: "Eşantiyon/Bedelsiz Verilen",
            amount: netCost,
            description: `🎁 Eşantiyon: ${updatedRepair.brand} ${updatedRepair.model} — ${updatedRepair.customerName}`,
            date: localDateStr(),
            customer: updatedRepair.customerName,
            source: "repair",
            sourceId: updatedRepair.id,
          })
        } catch (e) {
          console.error("Eşantiyon gider kaydı oluşturulamadı:", e)
        }
      } else if (!isGift && paidNum > selectedRepair.paid) {
        const diff = paidNum - selectedRepair.paid
        await createTransaction({
          type: "income",
          category: "Tamir Geliri",
          amount: diff,
          description: `${updatedRepair.brand} ${updatedRepair.model} - Ek Ödeme`,
          date: localDateStr(),
          customer: updatedRepair.customerName,
          source: "repair",
          sourceId: updatedRepair.id,
        })
      }

      setIsEditDialogOpen(false)
      setSelectedRepair(null)
      showToast("Tamir kaydı güncellendi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Tamir kaydı güncellenirken bir sorun oluştu.", "error")
    }
  }

  const handleStatusChange = async (id: string, newStatus: Repair["status"]) => {
    const repair = repairs.find(r => r.id === id)
    if (!repair) return

    // Bu, üstteki eski "Durum" seçicisi — "Teslim Edildi"ye karşılık gelen aşamaya
    // (delivered) geçerken, aşama seçicisindeki (changeStage) ile AYNI ödenmemiş
    // bakiye kontrolü burada da yapılmalı; yoksa bu yoldan uyarısız teslim edilebiliyordu.
    const newStage = reconcileStage(repair.stage, newStatus)
    let extraPatch: Partial<Repair> = {}
    if (newStage === "delivered" && (repair.remaining || 0) > 0) {
      const remaining = repair.remaining || 0
      const choice = await askDeliveryChoice(remaining)
      if (!choice) return
      if (choice === "pay") {
        const amt = await askAmount(`Alınan ödeme tutarını girin (kalan: ${remaining.toLocaleString("tr-TR")} TL):`, String(remaining))
        if (amt === null) return
        const paidNow = Math.max(0, Number(amt) || 0)
        const newRemaining = Math.round((remaining - paidNow) * 100) / 100
        extraPatch = {
          paid: (repair.paid || 0) + paidNow,
          remaining: newRemaining,
          paymentType: newRemaining <= 0.01 ? "cash" : "partial",
        }
      }
    }

    try {
      const updatedRepair = await updateRepair(id, {
        status: newStatus,
        stage: newStage,
        // Tamamlandı dışına dönüldüğünde tamamlanma tarihi de temizlenir
        // (geri alınca eski tarih public sorgulamada yanlışlıkla kalmasın diye).
        completedAt: newStatus === "completed" ? (repair.completedAt || localDateStr()) : "",
        ...extraPatch,
      })

      setRepairs(repairs.map((r) => r.id === id ? updatedRepair : r))

      // Not: Alınan ödeme kasaya zaten kayıt açılırken / ödeme eklenirken yazılıyor.
      // Eskiden tamamlanınca aynı tutar ikinci kez gelire yazılıyordu (çift gelir).
    } catch (e) {
      console.error(e)
      showToast("Durum güncellenirken bir sorun oluştu.", "error")
    }
  }

  const handleCancelRepairRc9 = async (repair: Repair) => {
    if (partBusy.current || !isManager) return
    partBusy.current = true
    try {
      const message = repair.paid > 0
        ? `${formatCurrency(repair.paid)} müşteriye iade edilmiş olmalıdır. İade ve ${formatCurrency(repair.remaining)} kalan borcun kapanışı kaydedilecek; parçalar stoğa dönecek. Sadece doğrudan, hesaba atanmamış ilk ödeme desteklenir. Devam edilsin mi?`
        : "Ödemesiz servis iptal edilecek. Parçalar stoğa dönecek, borç kapanacak ve geçmiş saklanacak. Devam edilsin mi?"
      if (!(await appConfirm(message))) return
      const updated = repair.paid > 0 ? await cancelPaidRepairRc14(repair, localDateStr()) : await cancelUnpaidRepairRc9(repair)
      setRepairs(old => old.map(r => r.id === updated.id ? updated : r))
      fetchSelectableInventory().then(setStockItems).catch(console.error)
      showToast("Servis iptal edildi.", "success")
    } catch (e) {
      showToast((e as { message?: string })?.message || "Servis iptal edilemedi.", "error")
    } finally { partBusy.current = false }
  }

  const handleDeleteRepair = async (id: string) => {
    if ((await appConfirm("Bu tamir kaydını silmek istediğinize emin misiniz?\n\n⚠️ Bu tamirden oluşan finans geliri kaydı da silinecek. Bu işlem geri alınamaz!"))) {
      try {
        await deleteRepair(id)
        let financeFailed = false
        await deleteTransactionsBySource("repair", id).catch((err) => { console.error(err); financeFailed = true })
        fetchSelectableInventory().then(setStockItems).catch(console.error)
      setRepairs(repairs.filter((r) => r.id !== id))
        setNotes(notes.filter((n) => n.repairId !== id))
        if (financeFailed) showToast("Tamir silindi ancak kasa kayıtları silinemedi; Kasa sayfasından kontrol edin.", "error")
        else showToast("Tamir kaydı silindi.", "success")
      } catch (e) {
        console.error(e)
        showToast("Tamir kaydı silinirken bir sorun oluştu.", "error")
      }
    }
  }

  const handleAddNote = async () => {
    if (!noteText.trim() || !selectedRepair) return
    try {
      const newNote = await createRepairNote(selectedRepair.id, noteText)
      setNotes([newNote, ...notes])
      setNoteText("")
    } catch (e) {
      console.error(e)
      showToast("Not eklenirken bir sorun oluştu.", "error")
    }
  }

  const openNoteDialog = (repair: Repair) => {
    setSelectedRepair(repair)
    setIsNoteDialogOpen(true)
  }

  const openQrDialog = (repair: Repair) => {
    setSelectedRepair(repair)
    setIsQrDialogOpen(true)
  }

  // Barkod / karekod / yazılan kod: ne olduğunu doğrudan açar.
  // Tamir kodu (YTT-), IMEI veya karekod bağlantısı -> o tamir kaydı açılır.
  // Müşteri kodu (YTM-) -> listede o müşterinin tamirleri gösterilir.
  // Satış (YTS-) / ürün (YTE-) kodu -> ilgili sayfada açılır.
  const handleRepairQrScan = async (scanned: string) => {
    const text = scanned.trim()
    if (!text) return
    let targetId: string | null = null
    try {
      const url = new URL(text)
      // Yeni etiketler /repair-status/<id> taşıyor; eski basılmış etiketlerde ise ?open=<id> olabilir.
      targetId = url.searchParams.get("open") || url.pathname.split("/repair-status/")[1]?.split(/[/?#]/)[0] || null
    } catch {
      // URL değil: kod veya IMEI olabilir
    }
    const lower = text.toLowerCase()
    const found = targetId
      ? repairs.find((r) => r.id === targetId)
      : repairs.find((r) => (r.repairCode || "").toLowerCase() === lower || (r.imei || "") === text)

    if (found) {
      setSearch("")
      openEditDialog(found)
      showToast(`Bulundu: ${found.customerName} — ${found.brand} ${found.model}`.trim(), "success")
      return
    }
    if (/^YTM-\d+$/i.test(text)) {
      setSearch(text.toUpperCase())
      showToast("Müşteri kodu: bu müşterinin tamirleri listelendi.", "success")
      return
    }
    try {
      const rec = await resolveScan(text)
      if (rec) {
        router.push(rec.href)
        return
      }
    } catch (e) {
      console.error(e)
    }
    setSearch(text)
    showToast("Bu koda ait kayıt bulunamadı; arama kutusuna yazıldı.", "error")
  }

  const resetForm = () => {
    setPartsMode("known")
    setPartSearch("")
    setFormParts([])
    setFormPartId("")
    setFormPartQty("1")
    setMarkupPct(String(defaultMarkup))
    setCostAuto(true)
    setSelectedServices([])
    setCustomPrice(false)
    setCustomerId("")
    setCustomerName("")
    setPhone1("")
    setPhone2("")
    setDevice("Telefon")
    setBrand("")
    setModel("")
    setIssue("")
    setImei("")
    setCost("")
    setLaborCost("")
    setDiscount("")
    setPaymentType("unpaid")
    setPaidAmount("")
    setNotesInput("")
    setNewEstimated("")
    setIsNewCustomer(false)
  }

  const getRepairNotes = (repairId: string) => notes.filter((n) => n.repairId === repairId)

  // Alış fiyatını TL'ye çevirir (parça maliyeti için)
  const costInTRY = (item: InventoryItem) => {
    const price = item.purchasePrice || 0
    if (item.purchaseCurrency === "USD") return Math.round(price * rates.USD * 100) / 100
    if (item.purchaseCurrency === "EUR") return Math.round(price * rates.EUR * 100) / 100
    return price
  }

  const sumPartsCost = (parts: RepairPart[]) => Math.round(parts.reduce((sum, p) => sum + p.unitCost * p.quantity, 0) * 100) / 100

  // Yeni tamir formunda parça listesine ekler (stok burada düşmez; kayıt açılırken düşer)
  const addFormPart = () => {
    const product = stockItems.find((i) => i.id === formPartId)
    const qty = Number(formPartQty)
    if (!product || !Number.isSafeInteger(qty) || qty < 1) {
      showToast("Parça ve adet seçin.", "error")
      return
    }
    const already = formParts.filter(p => p.productId === product.id).reduce((n,p) => n+p.quantity,0)
    if (qty + already > product.quantity) {
      showToast(`${product.name} — stokta sadece ${product.quantity} adet var${already ? ` (listede zaten ${already} adet)` : ""}.`, "error")
      return
    }
    setFormParts(prev => [...prev, { productId: product.id, name: product.name, quantity: qty, unitCost: costInTRY(product), salePrice: product.salePrice }])
    if (customPrice || !costAuto) setCost(String(partFeeChange(feeValue ?? 0, product.salePrice * qty, 0, 0, false).gross))
    setFormPartId("")
    setFormPartQty("1")
  }

  const persistParts = async (nextParts: RepairPart[], delta: number, message: string) => {
    if (!selectedRepair || partBusy.current) return
    partBusy.current = true
    setPartsBusy(true)
    try {
      const r = selectedRepair
      const price = partFeeChange(r.cost + r.discount, delta, r.discount, r.paid, r.paymentType === "gift")
      const nextType = r.paymentType === "gift" ? "gift" : price.remaining > 0 ? (r.paid > 0 ? "partial" : "unpaid") : price.remaining < 0 ? "partial" : r.paymentType
      const updated = await changeRepairParts(r, { parts: nextParts, partsCost: sumPartsCost(nextParts), cost: price.cost, discount: price.discount, remaining: price.remaining, paymentType: nextType })
      const draft = partFeeChange(feeValue ?? (r.cost + r.discount), delta, discountValue ?? 0, Number(paidAmount) || 0, paymentType === "gift")
      setCost(String(draft.gross))
      setDiscount(String(draft.discount))
      if (paymentType === r.paymentType) setPaymentType(updated.paymentType)
      setSelectedRepair(updated)
      setRepairs(prev => prev.map(x => x.id === updated.id ? updated : x))
      fetchSelectableInventory().then(setStockItems).catch(console.error)
      showToast(message, "success")
    } catch (e: any) {
      console.error(e)
      showToast(e?.message || "Parça işlemi başarısız; stok ve servis kaydı değiştirilmedi.", "error")
    } finally { partBusy.current = false; setPartsBusy(false) }
  }

  const addPart = async () => {
    if (!selectedRepair || partBusy.current) return
    const product = stockItems.find(i => i.id === partProductId)
    const qty = Number(partQty)
    if (!product || !Number.isSafeInteger(qty) || qty < 1 || qty > product.quantity) {
      showToast("Geçerli parça ve stok adedi seçin.", "error"); return
    }
    const part = { productId: product.id, name: product.name, quantity: qty, unitCost: costInTRY(product), salePrice: product.salePrice }
    await persistParts([...(selectedRepair.parts || []), part], product.salePrice * qty, "Parça eklendi; stok ve ücret güncellendi.")
  }

  const removePart = async (index: number) => {
    if (!selectedRepair || partBusy.current) return
    const current = selectedRepair.parts || []
    const part = current[index]
    if (!part) return
    const value = savedPartValue(part)
    if (value === null && !(await appConfirm("Eski parçanın satış fiyatı kayıtlı değil. Stok iade edilecek, ücret değişmeyecek. Ücreti elle düzenleyebilirsiniz. Devam edilsin mi?"))) return
    await persistParts(current.filter((_, i) => i !== index), -(value ?? 0), "Parça çıkarıldı, stok ve ücret güncellendi.")
  }

  const exportRepairs = () => {
    exportToExcel("tamirler", "Teknik Servis", filteredRepairs.map(r => ({
      "Tamir Kodu": r.repairCode || "",
      "Tarih": r.createdAt,
      "Müşteri": r.customerName,
      "Müşteri Kodu": r.customerCode || "",
      "Telefon": r.phone1,
      "Cihaz": `${r.brand} ${r.model}`.trim(),
      "IMEI": r.imei || "",
      "Arıza": r.issue,
      "Durum": r.status === "completed" ? "Tamamlandı" : r.status === "in_progress" ? "Devam Ediyor" : "Bekliyor",
      "Teknisyen": r.technician || "",
      "Aşama": stageLabel(stageOf(r)),
      "Tahmini Teslim": r.estimatedDelivery || "",
      "Ücret": r.cost,
      "Doğrulanabilen Parça Maliyeti": repairMargin(r)?.cost ?? "",
      "İşçilik Maliyeti": r.laborCost ?? "",
      "Kayıtlı Maliyetler Sonrası Katkı (Net Kâr Değil)": repairMargin(r)?.margin ?? "",
      "Alınan": r.paid,
      "Kalan": r.remaining,
    })))
  }

  // ---- Servis iş akışı, kalite kontrol, teklif ----
  const actorName = () => {
    try { return JSON.parse(localStorage.getItem("yt_user") || "{}")?.name || "" } catch { return "" }
  }

  const applyUpdated = (updated: Repair) => {
    setRepairs(prev => prev.map(r => r.id === updated.id ? updated : r))
    setSelectedRepair(prev => prev && prev.id === updated.id ? updated : prev)
  }

  const changeStage = async (repair: Repair, stage: RepairStage) => {
    const current = stageOf(repair)
    if (current === stage) return
    const status = statusForStage(stage)
    if ((stage === "ready" || stage === "delivered") && !qcProgress(repair.qc).complete) {
      const q = qcProgress(repair.qc)
      if (!(await appConfirm(`Kalite kontrol listesi tamamlanmadı (${q.done}/${q.total}).\n\n"${stageLabel(stage)}" aşamasına yine de geçilsin mi?`))) return
    }
    let extraPatch: Partial<Repair> = {}
    if (stage === "delivered" && (repair.remaining || 0) > 0) {
      const remaining = repair.remaining || 0
      const choice = await askDeliveryChoice(remaining)
      if (!choice) return
      if (choice === "pay") {
        const amt = await askAmount(`Alınan ödeme tutarını girin (kalan: ${remaining.toLocaleString("tr-TR")} TL):`, String(remaining))
        if (amt === null) return
        const paidNow = Math.max(0, Number(amt) || 0)
        const newRemaining = Math.round((remaining - paidNow) * 100) / 100
        extraPatch = {
          paid: (repair.paid || 0) + paidNow,
          remaining: newRemaining,
          paymentType: newRemaining <= 0.01 ? "cash" : "partial",
        }
      }
    }
    try {
      const updated = await updateRepair(repair.id, {
        stage,
        status,
        completedAt: status === "completed" ? (repair.completedAt || localDateStr()) : "",
        ...extraPatch,
      })
      applyUpdated(updated)
      logActivity("Teknik Servis", "updated", `${repair.repairCode || ""} ${repair.customerName}: aşama ${stageLabel(current)} → ${stageLabel(stage)}`.trim())
    } catch (e) {
      console.error(e)
      showToast("Aşama güncellenemedi (v8 SQL çalıştırıldı mı?).", "error")
    }
  }

  const toggleQc = async (key: string, forceAll?: boolean) => {
    if (!selectedRepair) return
    const base = selectedRepair.qc?.checks || {}
    const checks: Record<string, boolean> = forceAll
      ? Object.fromEntries(QC_ITEMS.map(i => [i.key, true]))
      : { ...base, [key]: !base[key] }
    try {
      const updated = await updateRepair(selectedRepair.id, { qc: { checks, by: actorName(), at: new Date().toLocaleString("tr-TR") } })
      applyUpdated(updated)
    } catch (e) {
      console.error(e)
      showToast("Kalite kontrol kaydedilemedi (v8 SQL çalıştırıldı mı?).", "error")
    }
  }

  const saveQuote = async () => {
    if (!selectedRepair) return
    const amount = Number(quoteAmount)
    if (!(amount > 0)) {
      showToast("Teklif tutarını girin.", "error")
      return
    }
    const quote: RepairQuote = { status: "pending", amount, note: quoteNote.trim(), createdAt: localDateStr() }
    const cur = stageOf(selectedRepair)
    const moveToApproval = cur === "received" || cur === "diagnosed"
    try {
      const updated = await updateRepair(selectedRepair.id, { quote, ...(moveToApproval ? { stage: "awaiting_approval", status: "waiting" as const } : {}) })
      applyUpdated(updated)
      logActivity("Teknik Servis", "updated", `${selectedRepair.repairCode || ""} ${selectedRepair.customerName}: teklif hazırlandı — ${amount.toLocaleString("tr-TR")} TL`.trim())
      showToast("Teklif kaydedildi. WhatsApp ile gönderebilir veya yazdırabilirsiniz.", "success")
    } catch (e) {
      console.error(e)
      showToast("Teklif kaydedilemedi (v8 SQL çalıştırıldı mı?).", "error")
    }
  }

  const sendQuoteWhatsApp = () => {
    if (!selectedRepair?.quote) return
    const phone = (selectedRepair.phone1 || "").replace(/\D/g, "").replace(/^0/, "").replace(/^90/, "")
    if (phone.length < 10) {
      showToast("Müşterinin telefon numarası geçersiz.", "error")
      return
    }
    const q = selectedRepair.quote
    const device = [selectedRepair.brand, selectedRepair.model].filter(Boolean).join(" ")
    const message = `Merhaba *${selectedRepair.customerName}*,\n\n*${device}* cihazınızın incelemesi tamamlandı.\n\n🔍 *Teşhis / yapılacak işlem:* ${q.note || selectedRepair.issue}\n💰 *Tamir ücreti:* ${formatCurrency(q.amount)}${selectedRepair.estimatedDelivery ? `\n📅 *Tahmini teslim:* ${selectedRepair.estimatedDelivery}` : ""}\n\nOnay verirseniz işleme başlayacağız. Onay için bu mesaja *EVET*, vazgeçmek için *HAYIR* yazmanız yeterlidir.\n\n🏪 *Yeşiltaş Teknoloji*`
    openWhatsApp("90" + phone, message)
  }

  const decideQuote = async (decision: "approved" | "rejected") => {
    if (!selectedRepair?.quote) return
    const q: RepairQuote = { ...selectedRepair.quote, status: decision, decidedAt: localDateStr(), decidedBy: actorName() }
    const patch: Partial<Repair> = { quote: q }
    const cur = stageOf(selectedRepair)
    if (decision === "approved") {
      if (cur === "received" || cur === "diagnosed" || cur === "awaiting_approval") {
        patch.stage = "in_repair"
        patch.status = "in_progress"
      }
      const currentGross = selectedRepair.cost + (selectedRepair.discount || 0)
      if (Math.abs(currentGross - q.amount) > 0.01 && (await appConfirm(`Tamir ücreti şu an ${formatCurrency(currentGross)}. Onaylanan teklif tutarına (${formatCurrency(q.amount)}) güncellensin mi?`))) {
        const net = Math.max(0, q.amount - (selectedRepair.discount || 0))
        patch.cost = net
        patch.remaining = selectedRepair.paymentType === "gift" ? 0 : net - selectedRepair.paid
      }
    }
    try {
      const updated = await updateRepair(selectedRepair.id, patch)
      applyUpdated(updated)
      logActivity("Teknik Servis", "updated", `${selectedRepair.repairCode || ""} ${selectedRepair.customerName}: teklif ${decision === "approved" ? "ONAYLANDI" : "REDDEDİLDİ"} (${q.amount.toLocaleString("tr-TR")} TL)`.trim())
      showToast(decision === "approved" ? "Teklif onaylandı; tamir aşamasına geçildi." : "Teklif reddedildi olarak kaydedildi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Karar kaydedilemedi.", "error")
    }
  }

  // ---- Ek ücret onayı: tamir sırasında çıkan beklenmeyen ücretler, müşteri WhatsApp'tan
  // onaylamadan tamir ücretine eklenmez (bkz. lib/extraCost.ts). Tamir notuna etiketli satır olarak yazılır.
  const requestExtraCost = async () => {
    if (!selectedRepair) return
    const amount = Number(extraCostAmount)
    if (!(amount > 0)) {
      showToast("Ek ücret tutarını girin.", "error")
      return
    }
    const line = extraCostRequestNote(amount, extraCostNote, localDateStr())
    try {
      const updated = await updateRepair(selectedRepair.id, { notes: appendExtraCostNote(selectedRepair.notes, line) })
      applyUpdated(updated)
      setExtraCostAmount("")
      setExtraCostNote("")
      logActivity("Teknik Servis", "updated", `${selectedRepair.repairCode || ""} ${selectedRepair.customerName}: ek ücret talebi — ${amount.toLocaleString("tr-TR")} TL`.trim())
      showToast("Ek ücret talebi kaydedildi. WhatsApp ile onay isteyebilirsiniz.", "success")
    } catch (e) {
      console.error(e)
      showToast("Ek ücret talebi kaydedilemedi.", "error")
    }
  }

  const sendExtraCostWhatsApp = () => {
    if (!selectedRepair) return
    const info = lastExtraCost(selectedRepair.notes)
    if (!info) return
    const phone = (selectedRepair.phone1 || "").replace(/\D/g, "").replace(/^0/, "").replace(/^90/, "")
    if (phone.length < 10) {
      showToast("Müşterinin telefon numarası geçersiz.", "error")
      return
    }
    const device = [selectedRepair.brand, selectedRepair.model].filter(Boolean).join(" ")
    openWhatsApp("90" + phone, extraCostApprovalMessage(selectedRepair.customerName, device, info.amount, info.note))
  }

  const decideExtraCost = async (decision: "approved" | "rejected") => {
    if (!selectedRepair) return
    const info = lastExtraCost(selectedRepair.notes)
    if (!info) return
    const line = extraCostDecisionNote(decision, info.amount, localDateStr())
    const patch: Partial<Repair> = { notes: appendExtraCostNote(selectedRepair.notes, line) }
    if (decision === "approved") {
      const net = selectedRepair.cost + info.amount
      patch.cost = net
      patch.remaining = selectedRepair.paymentType === "gift" ? 0 : net - selectedRepair.paid
    }
    try {
      const updated = await updateRepair(selectedRepair.id, patch)
      applyUpdated(updated)
      logActivity("Teknik Servis", "updated", `${selectedRepair.repairCode || ""} ${selectedRepair.customerName}: ek ücret ${decision === "approved" ? "ONAYLANDI" : "REDDEDİLDİ"} (${info.amount.toLocaleString("tr-TR")} TL)`.trim())
      showToast(decision === "approved" ? "Ek ücret onaylandı ve tamir ücretine eklendi." : "Ek ücret reddedildi olarak kaydedildi.", "success")
    } catch (e) {
      console.error(e)
      showToast("Karar kaydedilemedi.", "error")
    }
  }

  // İmza kayda hemen yazılır (Güncelle'ye basmayı beklemez)
  const saveSignature = async (url: string) => {
    if (!selectedRepair) return
    try {
      const updated = await updateRepair(selectedRepair.id, { signature: url })
      setSelectedRepair(updated)
      setRepairs(repairs.map(r => r.id === updated.id ? updated : r))
      showToast("İmza kaydedildi.", "success")
    } catch (e) {
      console.error(e)
      showToast("İmza kaydedilemedi (v5 SQL çalıştırıldı mı?).", "error")
    }
  }

  const sendWhatsApp = (repair: Repair) => {
    const cleanPhone = repair.phone1.replace(/\D/g, "")

    // İskonto yapıldıysa müşteriye de yazılır (cost net ücrettir)
    const iskontoSatiri = (repair.discount || 0) > 0 ? `\uD83D\uDCCB *Liste Ücreti:* ${formatCurrency(repair.cost + repair.discount)}\n\uD83C\uDFF7\uFE0F *İskonto:* -${formatCurrency(repair.discount)}\n` : ""
    const odemeDurumu = iskontoSatiri + (repair.remaining > 0
      ? `\uD83D\uDCB0 *Toplam Ücret:* ${formatCurrency(repair.cost)}\n\uD83D\uDCB5 *Alınan:* ${formatCurrency(repair.paid)}\n\u23F3 *Kalan Bakiye:* ${formatCurrency(repair.remaining)}\n\n\uD83D\uDE4F Lütfen kalan tutarı getirerek cihazınızı teslim alınız.`
      : repair.remaining < 0
        ? `\uD83C\uDF89 *Ücret tamamen ödenmiştir* (${formatCurrency(repair.cost)}).\n\uD83D\uDCB5 *Fazla Ödeme (Alacağınız):* ${formatCurrency(-repair.remaining)}\n\u2705 Hemen teslim alabilirsiniz.`
        : `\uD83C\uDF89 *Ücret tamamen ödenmiştir* (${formatCurrency(repair.cost)}).\n\u2705 Hemen teslim alabilirsiniz.`)

    // Mesaj tamirin gerçek durumuna göre hazırlanır (eskiden her zaman "tamamlandı" yazıyordu)
    const device = `${repair.brand} ${repair.model}`.trim()
    const baseMessage = repair.status === "completed"
      ? renderTemplate(getWhatsAppTemplates().repairs, {
          musteri: repair.customerName,
          cihaz: device,
          odeme_durumu: odemeDurumu,
        })
      : repair.status === "in_progress"
        ? `\uD83D\uDC4B Merhaba *${repair.customerName}*,\n\n\uD83D\uDD27 *${device}* cihazınızın tamir işlemi devam etmektedir. Tamamlandığında size haber vereceğiz.\n\n\uD83C\uDFEA *Yeşiltaş Teknoloji*`
        : `\uD83D\uDC4B Merhaba *${repair.customerName}*,\n\n\uD83D\uDCE5 *${device}* cihazınız teslim alınmıştır${repair.repairCode ? ` (Kayıt No: ${repair.repairCode})` : ""}. İnceleme sonrası size bilgi vereceğiz.\n\n\uD83C\uDFEA *Yeşiltaş Teknoloji*`

    // Servis sorgulama linki ARTIK HER DURUMDA (bekliyor/devam ediyor/tamamlandı) ekleniyor —
    // eskiden sadece "teslim alındı" mesajına ekleniyordu; müşteri hangi aşamada olursa olsun
    // tek tıkla gönderilen mesajda linki görsün diye tüm mesajlara eklendi.
    const takipLinki = `\uD83D\uDCF1 Durumu aramadan sorgulayabilirsiniz: ${typeof window !== "undefined" ? window.location.origin : ""}/servis-sorgula (Servis No: ${repair.repairCode || "-"}, telefon son 4 hane)`
    const message = `${baseMessage}\n\n${takipLinki}`

    openWhatsApp("90" + cleanPhone, message)
  }

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
      {deliveryChoiceNode}
      {numberPromptNode}
      <PartOrderDialog
        repair={partOrderRepair}
        onClose={() => setPartOrderRepair(null)}
        onSaved={(u, msg) => { setRepairs((prev) => prev.map((r) => (r.id === u.id ? u : r))); setPartOrderRepair(null); showToast(msg, "success") }}
      />
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-white">🔧 Teknik Servis</h1>
        <div className="flex gap-2 flex-wrap">
        <Button onClick={() => setBoardOpen(true)} variant="outline" className="border-slate-600 text-slate-300">
          📋 Pano
        </Button>
        <Button onClick={exportRepairs} variant="outline" className="border-slate-600 text-slate-300">
          <DownloadIcon className="h-4 w-4 mr-2" />Excel
        </Button>
        <Button onClick={() => setIsRepairScannerOpen(true)} variant="outline" className="border-slate-600 text-cyan-400">
          <QrCode className="h-4 w-4 mr-2" />QR Okut
        </Button>
        <Dialog open={isDialogOpen} onOpenChange={v => { if (!partBusy.current) setIsDialogOpen(v) }}>
          <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-700">
              <Plus className="h-4 w-4 mr-2" />Yeni Tamir
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 border-slate-700 text-white">
            <DialogHeader>
              <DialogTitle className="text-white">Yeni Tamir Kaydı</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Müşteri Seçimi</Label>
                <CustomerPicker
                  customers={customers as any}
                  value={customerId}
                  onChange={(id) => handleCustomerSelect(id)}
                  onNew={() => handleCustomerSelect("new")}
                  placeholder="Müşteri ara, listeden seç veya yeni ekle..."
                />
              </div>

              {isNewCustomer && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-emerald-400 font-semibold">Yeni Müşteri Bilgileri</Label>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => setIsNewCustomerDialogOpen(true)}
                      className="text-emerald-400 hover:text-emerald-300"
                    >
                      <Plus className="h-4 w-4 mr-1" />Detayli Ekle
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-slate-300 text-xs">Ad Soyad <span className="text-red-400">*</span></Label>
                      <Input 
                        value={customerName} 
                        onChange={(e) => setCustomerName(e.target.value)} 
                        className="bg-slate-800 border-slate-600 text-white"
                        placeholder="Örn: Ahmet Yılmaz"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-300 text-xs">Telefon 1 <span className="text-red-400">*</span></Label>
                      <PhoneInput 
                        value={phone1} 
                        onChange={(e) => setPhone1(e.target.value)} 
                        className="bg-slate-800 border-slate-600 text-white"
                        placeholder="0532 123 4567"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-300 text-xs">Telefon 2</Label>
                      <PhoneInput 
                        value={phone2} 
                        onChange={(e) => setPhone2(e.target.value)} 
                        className="bg-slate-800 border-slate-600 text-white"
                        placeholder="0544 987 6543"
                      />
                    </div>
                  </div>
                </div>
              )}

              {!isNewCustomer && customerName && (
                <div className="rounded-lg border border-slate-600 bg-slate-800/50 p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                    <div><span className="text-slate-400">Ad:</span> <span className="text-white">{customerName}</span></div>
                    <div><span className="text-slate-400">Tel 1:</span> <span className="text-white">{phone1 || "-"}</span></div>
                    {phone2 && <div><span className="text-slate-400">Tel 2:</span> <span className="text-white">{phone2}</span></div>}
                  </div>
                </div>
              )}

              {phone1.trim().length >= 6 && (() => {
                const pastRepairs = repairs.filter(r => r.phone1 && r.phone1.replace(/\D/g, "") === phone1.replace(/\D/g, ""))
                if (pastRepairs.length === 0) return null
                return (
                  <div className="rounded-lg border border-indigo-700/50 bg-indigo-900/10 p-3">
                    <div className="text-sm font-medium text-indigo-300 mb-2">🕘 Bu müşteri daha önce {pastRepairs.length} kez geldi</div>
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {pastRepairs.slice(0, 5).map(r => (
                        <div key={r.id} className="text-xs text-slate-400">
                          {r.createdAt} — {r.brand} {r.model} ({r.issue || "arıza belirtilmemiş"}) — {getStatusBadge(r.status)}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-300">Cihaz Türü <span className="text-red-400">*</span></Label>
                  <Select value={device} onValueChange={setDevice}>
                    <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                      <SelectValue placeholder="Seçin" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-600">
                      <SelectItem value="Telefon">Telefon</SelectItem>
                      <SelectItem value="Tablet">Tablet</SelectItem>
                      <SelectItem value="Laptop">Laptop</SelectItem>
                      <SelectItem value="Bilgisayar">Bilgisayar</SelectItem>
                      <SelectItem value="Monitor">Monitor</SelectItem>
                      <SelectItem value="Diger">Diger</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">Marka <span className="text-red-400">*</span></Label>
                  {device === "Telefon" || device === "Tablet" ? (
                    <SearchPicker options={PHONE_BRANDS} value={brand} onChange={(v) => { setBrand(v); if (v !== brand) setModel("") }} placeholder="Marka seçin ya da yazın (Apple, Samsung...)" />
                  ) : (
                    <Input value={brand} onChange={(e) => setBrand(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Örn: Lenovo" />
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-slate-300">Model</Label>
                {(device === "Telefon" || device === "Tablet") && (PHONE_CATALOG[brand] || []).length > 0 ? (
                  <SearchPicker options={PHONE_CATALOG[brand] || []} value={model} onChange={setModel} placeholder="Model seçin ya da yazın" />
                ) : (
                  <Input value={model} onChange={(e) => setModel(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Örn: iPhone 14 Pro" />
                )}
              </div>
              {formWarranty && (
                <div className="rounded-md border border-amber-600 bg-amber-900/20 p-2 text-xs text-amber-200">
                  ↩️ Bu cihaz <b>{formWarranty.daysSince} gün önce</b> {formWarranty.prev.repairCode || "önceki bir tamirle"} ile tamir edildi ({(formWarranty.prev as Repair).issue || "arıza"}). Tamir garantisi ({repairWarrantyDays} gün) içinde — garanti dönüşü olabilir.
                </div>
              )}

              <div className="space-y-3 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Label className="text-slate-300 flex items-center gap-2"><PackageIcon className="h-4 w-4" />Kullanılacak Parçalar</Label>
                  <div className="flex rounded-md overflow-hidden border border-slate-600">
                    {(["known", "unknown"] as const).map((m) => (
                      <button key={m} type="button" onClick={() => { if (m === "unknown" && formParts.length) { if (customPrice || !costAuto) setCost(String(partFeeChange(feeValue ?? 0, -partsSaleTotal, 0, 0, false).gross)); setFormParts([]) } setPartsMode(m) }} className={`px-3 py-1 text-sm ${partsMode === m ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-300"}`}>{m === "known" ? "Parça belli" : "Belirsiz"}</button>
                    ))}
                  </div>
                </div>
                {partsMode === "unknown" ? (
                  <p className="text-xs text-slate-400">Parça belirsiz: kayıt açıldıktan sonra tamir işleme alınınca, kaydın içinden <b>Kullanılan Parçalar</b>'dan parçayı ekleyin (stoktan düşer, ücret otomatik güncellenir). Ücreti şimdilik elle girebilirsiniz.</p>
                ) : (
                  <>
                    {formParts.length === 0 && <p className="text-xs text-slate-500">Parça ekleyin: kayıt açılırken seçilen parçalar stoktan otomatik düşer, ücret parçaların satış fiyatından hesaplanır.</p>}
                    {formParts.map((p, i) => (
                      <div key={`${p.productId}-${i}`} className="flex items-center justify-between gap-2 text-sm p-2 bg-slate-900 rounded border border-slate-700">
                        <span className="text-white truncate">{p.name} <span className="text-slate-500">x{p.quantity}</span></span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-emerald-300">{formatCurrency(p.salePrice * p.quantity)}</span>
                          <Button type="button" size="icon" variant="outline" className="h-6 w-6 text-red-400" onClick={() => { setFormParts(prev => prev.filter((_, idx) => idx !== i)); if (customPrice || !costAuto) setCost(String(partFeeChange(feeValue ?? 0, -p.salePrice * p.quantity, 0, 0, false).gross)) }}><TrashIcon className="h-3 w-3" /></Button>
                        </span>
                      </div>
                    ))}
                    <Input value={partSearch} onChange={e => setPartSearch(e.target.value)} placeholder="Parça / kod / barkod / uyumlu model" className="bg-slate-800 border-slate-600 text-white" />
                    <div className="flex gap-2">
                      <Select value={formPartId} onValueChange={setFormPartId}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 text-white flex-1 min-w-0">
                          <SelectValue placeholder="Parça seçin" />
                        </SelectTrigger>
                        <SelectContent className="bg-slate-800 border-slate-600 max-h-60">
                          {partItems.map((i) => (
                            <SelectItem key={i.id} value={i.id} className="text-white">{i.name}{i.supplierBarcode ? ` • ${i.supplierBarcode}` : ""} (stok {i.quantity}) • {formatCurrency(i.salePrice)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input type="number" inputMode="numeric" min={1} value={formPartQty} onChange={(e) => setFormPartQty(e.target.value)} className="w-16 bg-slate-800 border-slate-600 text-white" />
                      <Button type="button" aria-label="Parçayı ekle" onClick={addFormPart} className="bg-emerald-600 hover:bg-emerald-700"><Plus className="h-4 w-4" /></Button>
                    </div>
                    <button type="button" onClick={() => setShowAllParts((v) => !v)} className="text-xs text-slate-400 underline">{showAllParts ? "Sadece yedek parçaları göster" : `Listede yoksa tüm ürünleri göster (şu an ${partItems.length} yedek parça)`}</button>
                  </>
                )}
              </div>

              <div className="space-y-3 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
                <Label className="text-slate-300">Yapılacak İşlem</Label>
                <div className="flex flex-wrap gap-2">
                  {services.map((sv) => {
                    const on = selectedServices.includes(sv.name)
                    return (
                      <button
                        key={sv.name}
                        type="button"
                        onClick={() => {
                          setCustomPrice(false)
                          setCostAuto(true)
                          setSelectedServices((prev) => (prev.includes(sv.name) ? prev.filter((x) => x !== sv.name) : [...prev, sv.name]))
                        }}
                        className={`px-3 py-1.5 rounded-full text-sm border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-slate-800 border-slate-600 text-slate-300"}`}
                      >
                        {sv.name} • {formatCurrency(sv.price)}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !customPrice
                      setCustomPrice(next)
                      if (next) { setSelectedServices([]); setCostAuto(false); setCost("") } else setCostAuto(true)
                    }}
                    className={`px-3 py-1.5 rounded-full text-sm border ${customPrice ? "bg-amber-600 border-amber-600 text-white" : "bg-slate-800 border-amber-700 text-amber-300"}`}
                  >
                    ✏️ Özel fiyat
                  </button>
                </div>
                {customPrice && <p className="text-xs text-amber-300">Özel fiyat: aşağıdaki Ücret kutusuna tutarı kendiniz yazın. Parça ekleme ve çıkarma tutarı değiştirir; diğer ücretleri kendiniz belirleyin.</p>}
                {!customPrice && (formParts.length > 0 || selectedServices.length > 0) && (
                  <div className="space-y-1 text-sm pt-2 border-t border-slate-700">
                    {formParts.length > 0 && <div className="flex justify-between"><span className="text-slate-400">Parçaların satış toplamı</span><span className="text-white">{formatCurrency(partsSaleTotal)}</span></div>}
                    {selectedServices.length > 0 && <div className="flex justify-between"><span className="text-slate-400">İşlem ücreti ({selectedServices.length} işlem)</span><span className="text-white">{formatCurrency(servicesSum)}</span></div>}
                    {selectedServices.length === 0 && formParts.length > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Üzerine eklenecek % (işçilik)</span>
                        <Input type="number" min={0} value={markupPct} onChange={(e) => { setMarkupPct(e.target.value); setCostAuto(true) }} className="w-20 h-8 bg-slate-800 border-slate-600 text-white" />
                      </div>
                    )}
                    <div className="flex justify-between"><span className="text-slate-400">Önerilen ücret</span><span className="text-emerald-300 font-bold">{formatCurrency(autoPrice)}</span></div>
                    {/* bağlantı belirince sayfa kaymasın diye satır yüksekliği sabit */}
                    <div className="min-h-[1.25rem]">{!costAuto && <button type="button" onClick={() => { setCostAuto(true); setCost(String(autoPrice)) }} className="text-xs text-emerald-400 underline">↺ Ücreti otomatik hesaplanana döndür</button>}</div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-300">Ücret (TL)</Label>
                  <Input type="text" inputMode="decimal" aria-invalid={feeError !== null} value={cost} onChange={(e) => { setCost(e.target.value); setCostAuto(false) }} className={`bg-slate-800 text-white ${feeError ? "border-red-500" : "border-slate-600"}`} placeholder="Örn: 4500" />
                  {feeError && <p role="alert" className="text-xs text-red-400">{feeError}</p>}
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">İskonto (TL)</Label>
                  <Input type="text" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="0" />
                  {cost && (
                    <p className="text-xs text-slate-500">Maks. {formatCurrency(repairDiscountLimit(feeValue ?? 0))} (%{maxDiscountPercent})</p>
                  )}
                </div>
              </div>

              <div className="space-y-2"><Label className="text-slate-300">İşçilik maliyeti (TL)</Label><Input type="text" inputMode="decimal" value={laborCost} onChange={e => setLaborCost(e.target.value)} aria-invalid={laborCostInvalid} className={`bg-slate-800 text-white ${laborCostInvalid ? "border-red-500" : "border-slate-600"}`} placeholder="Boş = bilinmiyor" />{laborCostInvalid && <p role="alert" className="text-xs text-red-400">İşçilik maliyeti 0 ile 9.999.999.999 TL arasında, en fazla iki ondalık basamaklı olmalıdır.</p>}<p className="text-xs text-slate-400">Müşteri ücretini ve kasayı değiştirmez. 0 = maliyet yok.</p></div>
              {discount && (discountError !== null || (discountValue ?? 0) > 0) && (
                <div className={`rounded-lg border p-3 text-sm ${discountError !== null ? "border-red-500/30 bg-red-500/10" : "border-blue-500/30 bg-blue-500/10"}`}>
                  {discountError !== null ? (
                    <span className="text-red-400">{discountError}</span>
                  ) : (
                    <><span className="text-slate-400">Net Ücret:</span> <span className="text-blue-400 font-bold">{formatCurrency(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)))}</span></>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-slate-300">IMEI (opsiyonel)</Label>
                <Input
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                  className="bg-slate-800 border-slate-600 text-white font-mono"
                  inputMode="numeric" placeholder="15 haneli IMEI numarası"
                  maxLength={17}
                />
                {imei && !validateIMEI(imei) && (
                  <p className="text-xs text-red-400">IMEI 15 haneli olmalı.</p>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-slate-300">Arıza Açıklaması <span className="text-red-400">*</span></Label>
                <Textarea value={issue} onChange={(e) => setIssue(e.target.value)} className="bg-slate-800 border-slate-600 text-white min-h-[80px]" placeholder="Cihazda yaşanan sorunu detaylı açıklayın..." />
<div className="flex flex-wrap gap-1"><span className="text-xs text-slate-400">Hazır arıza:</span>{["Ekran kırık", "Şarj olmuyor", "Batarya hızlı bitiyor", "Cihaz açılmıyor", "Ses sorunu", "Sıvı teması"].map(v => <button key={v} type="button" className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300" onClick={() => setIssue(prev => appendPresetPreservingText(prev, v))}>{v}</button>)}</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-300">Ödeme Şekli</Label>
                  <Select value={paymentType} onValueChange={setPaymentType}>
                    <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                      <SelectValue placeholder="Seçin" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-600">
                      <SelectItem value="unpaid">Odenmedi</SelectItem>
                      <SelectItem value="cash">Nakit</SelectItem>
                      <SelectItem value="card">Kredi Karti</SelectItem>
                      <SelectItem value="transfer">Havale/EFT</SelectItem>
                      <SelectItem value="partial">Kismi Ödeme</SelectItem>
                      <SelectItem value="gift">🎁 Eşantiyon (Bedelsiz)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {paymentType === "partial" && (
                  <div className="space-y-2">
                    <Label className="text-slate-300">Alınan Tutar (TL)</Label>
                    <Input type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Örn: 2000" />
                  </div>
                )}
              </div>

              {paymentType === "gift" && (
                <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-3 text-sm text-purple-300">
                  🎁 Bu tamir bedelsiz (eşantiyon) olarak işaretlenecek. Müşteriden ücret alınmayacak, borç oluşmayacak — ancak ücret tutarı kasaya gider (zarar) olarak kaydedilecek.
                </div>
              )}

              {paymentType === "partial" && cost && paidAmount && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                    <div><span className="text-slate-400">Toplam:</span> <span className="text-white font-bold">{formatCurrency(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)))}</span></div>
                    <div><span className="text-slate-400">Alınan:</span> <span className="text-emerald-400 font-bold">{formatCurrency(parseFloat(paidAmount) || 0)}</span></div>
                    {calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0) >= 0 ? (
                      <div><span className="text-slate-400">Kalan:</span> <span className="text-amber-400 font-bold">{formatCurrency(calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0))}</span></div>
                    ) : (
                      <div><span className="text-slate-400">Fazla Ödeme:</span> <span className="text-cyan-400 font-bold">{formatCurrency(-calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0))}</span></div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-slate-300">Notlar</Label>
                <Textarea value={notesInput} onChange={(e) => setNotesInput(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Ekstra notlar..." />
<div className="flex flex-wrap gap-1"><span className="text-xs text-slate-400">Hazır işlem notu:</span>{["Ekran değişimi", "Batarya değişimi", "Şarj soketi değişimi", "Temizlik", "Yazılım işlemi"].map(v => <button key={v} type="button" className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300" onClick={() => setNotesInput(prev => appendPresetPreservingText(prev, v))}>{v}</button>)}</div>
              </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Tahmini Teslim Tarihi (opsiyonel)</Label>
              <Input type="date" value={newEstimated} onChange={(e) => setNewEstimated(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
            </div>

              <Button disabled={partsBusy || laborCostInvalid || feeError !== null || discountError !== null} onClick={handleAddRepair} className="w-full bg-blue-600 hover:bg-blue-700">
                <Plus className="h-4 w-4 mr-2" />Kaydet
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {(() => {
        const today = localDateStr()
        const summary = dailyRepairSummary(repairs, today)
        return <Card className="bg-slate-900 border-slate-700"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-300">Bugün açılan servisler · {today}</CardTitle></CardHeader><CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-slate-300"><span>Kayıt: {summary.count}</span><span>Güncel servis ücreti: {formatCurrency(summary.cost)}</span><span>Güncel kalan: {formatCurrency(summary.remaining)}</span><span className="text-xs text-slate-400 sm:col-span-3">Bugün açılan kayıtların mevcut durumudur; günlük kasa tahsilatı değildir.</span></CardContent></Card>
      })()}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card onClick={() => setStatDialog("all")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Toplam Tamir</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-white">{stats.total}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatDialog("waiting")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Bekleyen</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-400">{stats.waiting}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatDialog("in_progress")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Devam Eden</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-400">{stats.inProgress}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatDialog("completed")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Biten</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-emerald-400">{stats.completed}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatDialog("revenue")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Toplam Gelir</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-emerald-400">{formatCurrency(stats.totalRevenue)}</div>
          </CardContent>
        </Card>
        <Card onClick={() => setStatDialog("remaining")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-400">Bekleyen Tahsilat</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-400">{formatCurrency(stats.totalRemaining)}</div>
          </CardContent>
        </Card>
        {stats.totalCredit > 0 && (
          <Card onClick={() => setStatDialog("credit")} className="bg-slate-900 border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-slate-400">Müşterilerin Bizden Alacağı (Fazla Ödeme)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-cyan-400">{formatCurrency(stats.totalCredit)}</div>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input 
            placeholder="Müşteri, telefon, cihaz, kod, IMEI veya barkod..." 
            value={search} 
            onChange={(e) => setSearch(e.target.value)} 
            onKeyDown={(e) => {
              // Barkod okuyucu kodu yazıp Enter gönderir: kod/IMEI ise doğrudan ilgili kaydı aç
              if (e.key === "Enter" && /^(YT[MSTE]-\d+|\d{15})$/i.test(search.trim())) {
                e.preventDefault()
                handleRepairQrScan(search)
              }
            }}
            className="pl-10 pr-11 bg-slate-900 border-slate-700 text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={() => setIsRepairScannerOpen(true)}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 flex items-center justify-center rounded-md text-amber-400 hover:bg-slate-800"
            title="Barkod / karekod okut"
            aria-label="Barkod okut"
          >
            <ScanLine className="h-4 w-4" />
          </button>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px] bg-slate-900 border-slate-700 text-white">
            <SelectValue placeholder="Durum filtresi" />
          </SelectTrigger>
          <SelectContent className="bg-slate-900 border-slate-700">
            <SelectItem value="all">Tümü</SelectItem>
            <SelectItem value="waiting">Bekliyor</SelectItem>
            <SelectItem value="in_progress">Devam Ediyor</SelectItem>
            <SelectItem value="completed">Tamamlandı</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="bg-slate-900 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white flex items-center justify-between">
            <span>🔧 Tamir Listesi</span>
            <span className="text-sm text-slate-400">{filteredRepairs.length} kayıt</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredRepairs.length === 0 ? (
            <p className="text-slate-500 text-center py-8">📝 Kayıt bulunamadı.</p>
          ) : (
            <div className="space-y-2">
              {filteredRepairs.slice((listPage - 1) * PAGE_SIZE, listPage * PAGE_SIZE).map((repair) => (
                <div key={repair.id} className="p-3 bg-slate-800 rounded-lg border border-slate-700">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-white">{repair.customerName}</span>
                        {repair.repairCode && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-900/40 text-orange-300 border border-orange-800">{repair.repairCode}</span>
                        )}
                        {repair.customerCode && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 border border-slate-600">{repair.customerCode}</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        📱 {repair.phone1}{repair.phone2 ? ` / ${repair.phone2}` : ""} | 🔧 {repair.brand} {repair.model} | ⚠️ {repair.issue}
                      </div>
                      {repair.imei && (
                        <div className="text-xs text-slate-500 font-mono">IMEI: {repair.imei}</div>
                      )}
                      <div className="text-xs text-slate-500 mt-0.5">📅 {repair.createdAt}</div>
                      {warrantyHits.get(repair.id) && (
                        <div className="text-xs text-amber-300 mt-0.5">↩️ Garanti dönüşü: {warrantyHits.get(repair.id)!.prev.repairCode || "önceki tamir"} ({warrantyHits.get(repair.id)!.daysSince} gün sonra geldi)</div>
                      )}
                      {((repair.parts || []).length > 0 || /İşlemler:/.test(repair.notes || "")) && (
                        <div className="mt-1">
                          <button
                            type="button"
                            onClick={() => setOpenPartsId(openPartsId === repair.id ? null : repair.id)}
                            className="text-xs text-emerald-300 underline"
                          >
                            🔩 Kullanılan parçalar / işlemler{(repair.parts || []).length > 0 ? ` (${(repair.parts || []).length})` : ""} {openPartsId === repair.id ? "▲" : "▼"}
                          </button>
                          {openPartsId === repair.id && (
                            <div className="mt-1 p-2 rounded bg-slate-900 border border-slate-700 text-xs space-y-1 max-w-full">
                              {(repair.parts || []).map((pt, i) => (
                                <div key={`${pt.productId}-${i}`} className="flex justify-between gap-2">
                                  <span className="text-slate-200 min-w-0 break-words">{pt.name} <span className="text-slate-500">x{pt.quantity}</span></span>
                                  <span className="text-amber-300 shrink-0">{formatCurrency(pt.unitCost * pt.quantity)}</span>
                                </div>
                              ))}
                              {(repair.parts || []).length > 0 && (
                                <div className="flex justify-between gap-2 border-t border-slate-700 pt-1">
                                  <span className="text-slate-400">Parça maliyeti</span>
                                  <span className="text-amber-400 font-semibold">{formatCurrency(repair.partsCost || 0)}</span>
                                </div>
                              )}
                              {(repair.notes || "").split("\n").filter((ln) => ln.startsWith("İşlemler:")).map((ln, i) => (
                                <div key={i} className="text-slate-300 break-words">🛠️ {ln}</div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-emerald-400">
                        {formatCurrency(repair.cost)}
                        {repair.remaining > 0 && (
                          <span className="text-amber-400 text-xs font-normal ml-1">(Kalan: {formatCurrency(repair.remaining)})</span>
                        )}
                        {repair.remaining < 0 && (
                          <span className="text-cyan-400 text-xs font-normal ml-1">(Alacaklı: {formatCurrency(-repair.remaining)})</span>
                        )}
                      </div>
                      {repair.discount > 0 && (
                        <div className="text-xs text-blue-400">🏷️ İskonto: {formatCurrency(repair.discount)}</div>
                      )}
                      {repair.paymentType === "gift" && (
                        <div className="text-xs text-purple-400">🎁 Eşantiyon</div>
                      )}
                      <div className="flex gap-1 justify-end mt-1">
                        {repair.cancelledAt ? <span className="text-red-400">İptal edildi</span> : getStatusBadge(repair.status)}
                        {!repair.cancelledAt && getPaymentBadge(repair.paymentType, repair.remaining, repair.paid)}
                      </div>
                      <div className="text-[11px] text-slate-400 text-right mt-1">
                        {!repair.cancelledAt && <>{REPAIR_STAGES.find(x => x.key === stageOf(repair))?.icon} {stageLabel(stageOf(repair))}</>}
                        {repair.estimatedDelivery && (() => {
                          const d = deliveryState(repair.estimatedDelivery, repair.status, localDateStr())
                          return <span className={d === "late" ? "text-red-400" : d === "soon" ? "text-amber-400" : ""}> • ⏰ {repair.estimatedDelivery}{d === "late" ? " (geçti)" : ""}</span>
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-2 flex-wrap items-center">
                    {repair.cancelledAt ? <span className="text-red-400 text-xs">İptal edildi • kayıt korundu</span> : <>
                    {repair.status === "completed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-green-600 text-green-400 hover:text-green-300 hover:bg-green-500/10"
                        onClick={() => sendWhatsApp(repair)}
                      >
                        <MessageCircle className="w-3 h-3 mr-1" />WhatsApp
                      </Button>
                    )}
                    <Select
                      value={repair.status}
                      onValueChange={(v) => handleStatusChange(repair.id, v as Repair["status"])}
                    >
                      <SelectTrigger className="h-8 w-[140px] bg-slate-900 border-slate-600 text-xs text-slate-300">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-800 border-slate-600">
                        <SelectItem value="waiting">⏳ Bekliyor</SelectItem>
                        <SelectItem value="in_progress">🔧 Devam Ediyor</SelectItem>
                        <SelectItem value="completed">✅ Tamamlandı</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-600 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                      onClick={() => openNoteDialog(repair)}
                    >
                      <AlertCircle className="w-3 h-3 mr-1" />Not
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-cyan-600 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10"
                      onClick={() => openQrDialog(repair)}
                    >
                      <QrCode className="w-3 h-3 mr-1" />QR Kod
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-600 text-slate-300 hover:text-white hover:bg-slate-500/10"
                      onClick={() => printRepairReceipt(repair)}
                    >
                      <Printer className="w-3 h-3 mr-1" />Kabul belgesi
                    </Button>
                    {([58,80] as const).map(width => <Button key={width} size="sm" variant="outline" onClick={() => printThermalRepair(repair,width)}>{width} mm servis özeti</Button>)}
                    {repair.status === "completed" && <Button size="sm" variant="outline" className="border-slate-600 text-slate-300" onClick={() => printRepairDelivery(repair)}>Teslim belgesi</Button>}
                    {repair.status !== "completed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-600 text-amber-300 hover:text-amber-200 hover:bg-amber-500/10"
                        onClick={() => setPartOrderRepair(repair)}
                      >
                        📦 Parça sipariş
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-blue-600 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"
                      onClick={() => openEditDialog(repair)}
                    >
                      <Pencil className="w-3 h-3 mr-1" />Düzenle
                    </Button>
                    {isManager && repair.status !== "completed" && (repair.paid === 0 || (["cash","partial"].includes(repair.paymentType) && repair.remaining >= 0 && !(repair.laborCost || 0))) && <Button size="sm" variant="outline" onClick={() => handleCancelRepairRc9(repair)}>Servisi iptal et</Button>}
                    {isManager && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-600 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      onClick={() => handleDeleteRepair(repair.id)}
                    >
                      <Trash2 className="w-3 h-3 mr-1" />Sil
                    </Button>
                    )}
                    </>}
                  </div>
                </div>
              ))}
              <Pagination
                currentPage={listPage}
                totalPages={Math.ceil(filteredRepairs.length / PAGE_SIZE)}
                goToPage={(p) => setListPage(Math.max(1, Math.min(p, Math.ceil(filteredRepairs.length / PAGE_SIZE))))}
                goToNext={() => setListPage(p => Math.min(p + 1, Math.ceil(filteredRepairs.length / PAGE_SIZE)))}
                goToPrev={() => setListPage(p => Math.max(p - 1, 1))}
                totalItems={filteredRepairs.length}
                pageSize={PAGE_SIZE}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isEditDialogOpen} onOpenChange={v => { if (!partBusy.current) setIsEditDialogOpen(v) }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle className="text-white pr-6">Tamir Düzenle{selectedRepair?.repairCode ? ` • ${selectedRepair.repairCode}` : ""}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Müşteri Adi <span className="text-red-400">*</span></Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">Telefon 1 <span className="text-red-400">*</span></Label>
                <PhoneInput value={phone1} onChange={(e) => setPhone1(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Telefon 2</Label>
              <PhoneInput value={phone2} onChange={(e) => setPhone2(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Ikinci telefon (opsiyonel)" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Cihaz Türü <span className="text-red-400">*</span></Label>
                <Select value={device} onValueChange={setDevice}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-600">
                    <SelectItem value="Telefon">Telefon</SelectItem>
                    <SelectItem value="Tablet">Tablet</SelectItem>
                    <SelectItem value="Laptop">Laptop</SelectItem>
                    <SelectItem value="Bilgisayar">Bilgisayar</SelectItem>
                    <SelectItem value="Monitor">Monitor</SelectItem>
                    <SelectItem value="Diger">Diger</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">Marka <span className="text-red-400">*</span></Label>
                <Input value={brand} onChange={(e) => setBrand(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Model</Label>
                <Input value={model} onChange={(e) => setModel(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">Ücret (TL)</Label>
                <Input type="text" inputMode="decimal" aria-invalid={feeError !== null} value={cost} onChange={(e) => setCost(e.target.value)} className={`bg-slate-800 text-white ${feeError ? "border-red-500" : "border-slate-600"}`} />
                  {feeError && <p role="alert" className="text-xs text-red-400">{feeError}</p>}
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">İskonto (TL)</Label>
                <Input type="text" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="0" />
                {cost && (
                  <p className="text-xs text-slate-500">Maks. {formatCurrency(repairDiscountLimit(feeValue ?? 0))} (%{maxDiscountPercent})</p>
                )}
              </div>
            </div>

            <div className="space-y-2"><Label className="text-slate-300">İşçilik maliyeti (TL)</Label><Input type="text" inputMode="decimal" value={laborCost} onChange={e => setLaborCost(e.target.value)} aria-invalid={laborCostInvalid} className={`bg-slate-800 text-white ${laborCostInvalid ? "border-red-500" : "border-slate-600"}`} placeholder="Boş = bilinmiyor" />{laborCostInvalid && <p role="alert" className="text-xs text-red-400">İşçilik maliyeti 0 ile 9.999.999.999 TL arasında, en fazla iki ondalık basamaklı olmalıdır.</p>}<p className="text-xs text-slate-400">Müşteri ücretini ve kasayı değiştirmez. 0 = maliyet yok.</p></div>
            {discount && (discountError !== null || (discountValue ?? 0) > 0) && (
              <div className={`rounded-lg border p-3 text-sm ${discountError !== null ? "border-red-500/30 bg-red-500/10" : "border-blue-500/30 bg-blue-500/10"}`}>
                {discountError !== null ? (
                  <span className="text-red-400">{discountError}</span>
                ) : (
                  <><span className="text-slate-400">Net Ücret:</span> <span className="text-blue-400 font-bold">{formatCurrency(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)))}</span></>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label className="text-slate-300">IMEI (opsiyonel)</Label>
              <Input
                value={imei}
                onChange={(e) => setImei(e.target.value)}
                className="bg-slate-800 border-slate-600 text-white font-mono"
                inputMode="numeric" placeholder="15 haneli IMEI numarası"
                maxLength={17}
              />
              {imei && !validateIMEI(imei) && (
                <p className="text-xs text-red-400">IMEI 15 haneli olmalı.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Arıza Açıklaması <span className="text-red-400">*</span></Label>
              <Textarea value={issue} onChange={(e) => setIssue(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
<div className="flex flex-wrap gap-1"><span className="text-xs text-slate-400">Hazır arıza:</span>{["Ekran kırık", "Şarj olmuyor", "Batarya hızlı bitiyor", "Cihaz açılmıyor", "Ses sorunu", "Sıvı teması"].map(v => <button key={v} type="button" className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300" onClick={() => setIssue(prev => appendPresetPreservingText(prev, v))}>{v}</button>)}</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Ödeme Şekli</Label>
                <Select value={paymentType} onValueChange={setPaymentType}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-600">
                    <SelectItem value="unpaid">Odenmedi</SelectItem>
                    <SelectItem value="cash">Nakit</SelectItem>
                    <SelectItem value="card">Kredi Karti</SelectItem>
                    <SelectItem value="transfer">Havale/EFT</SelectItem>
                    <SelectItem value="partial">Kismi Ödeme</SelectItem>
                    <SelectItem value="gift">🎁 Eşantiyon (Bedelsiz)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {paymentType === "partial" && (
                <div className="space-y-2">
                  <Label className="text-slate-300">Alınan Tutar (TL)</Label>
                  <Input type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Ne kadar alindi?" />
                </div>
              )}
            </div>

            {paymentType === "gift" && (
              <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-3 text-sm text-purple-300">
                🎁 Bu tamir bedelsiz (eşantiyon) olarak işaretlenecek. Müşteriden ücret alınmayacak, borç oluşmayacak — ücret tutarı kasaya gider (zarar) olarak kaydedilecek.
              </div>
            )}

            {paymentType === "partial" && cost && paidAmount && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                  <div><span className="text-slate-400">Toplam:</span> <span className="text-white font-bold">{formatCurrency(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)))}</span></div>
                  <div><span className="text-slate-400">Alınan:</span> <span className="text-emerald-400 font-bold">{formatCurrency(parseFloat(paidAmount) || 0)}</span></div>
                  {calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0) >= 0 ? (
                    <div><span className="text-slate-400">Kalan:</span> <span className="text-amber-400 font-bold">{formatCurrency(calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0))}</span></div>
                  ) : (
                    <div><span className="text-slate-400">Fazla Ödeme:</span> <span className="text-cyan-400 font-bold">{formatCurrency(-calculateRemaining(Math.max(0, (feeValue ?? 0) - (discountValue ?? 0)), parseFloat(paidAmount) || 0))}</span></div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300">🧭 Servis Aşaması</Label>
              <Select value={selectedRepair ? stageOf(selectedRepair) : "received"} onValueChange={(v) => selectedRepair && changeStage(selectedRepair, v as RepairStage)}>
                <SelectTrigger className="bg-slate-800 border-slate-600 text-white"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-600">
                  {REPAIR_STAGES.map(st => <SelectItem key={st.key} value={st.key} className="text-white">{st.icon} {st.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Label className="text-slate-300">Tahmini Teslim Tarihi</Label>
              <Input type="date" value={estimatedInput} onChange={(e) => setEstimatedInput(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
              <p className="text-xs text-slate-500">Tarih "Güncelle" ile kaydedilir; aşama seçilince hemen kaydedilir.</p>
            </div>

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300">📝 Müşteri Onaylı Teklif</Label>
              {selectedRepair?.quote && (
                <div className={`text-xs px-2 py-1 rounded border ${selectedRepair.quote.status === "approved" ? "border-emerald-700 text-emerald-300 bg-emerald-900/20" : selectedRepair.quote.status === "rejected" ? "border-red-700 text-red-300 bg-red-900/20" : "border-amber-700 text-amber-300 bg-amber-900/20"}`}>
                  {QUOTE_LABELS[selectedRepair.quote.status]} — {formatCurrency(selectedRepair.quote.amount)} ({selectedRepair.quote.createdAt}{selectedRepair.quote.decidedAt ? ` → ${selectedRepair.quote.decidedAt}${selectedRepair.quote.decidedBy ? `, ${selectedRepair.quote.decidedBy}` : ""}` : ""})
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input type="number" inputMode="decimal" placeholder="Tutar (TL)" value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
                <Input placeholder="Teşhis / yapılacak işlem" value={quoteNote} onChange={(e) => setQuoteNote(e.target.value)} className="bg-slate-800 border-slate-600 text-white col-span-2" />
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button type="button" size="sm" variant="outline" className="border-blue-600 text-blue-400" onClick={saveQuote}>Teklifi Kaydet</Button>
                {selectedRepair?.quote && (
                  <>
                    <Button type="button" size="sm" variant="outline" className="border-green-600 text-green-400" onClick={sendQuoteWhatsApp}>WhatsApp ile Gönder</Button>
                    <Button type="button" size="sm" variant="outline" className="border-slate-600 text-slate-300" onClick={() => selectedRepair.quote && printRepairQuote(selectedRepair, selectedRepair.quote)}>Yazdır</Button>
                  </>
                )}
              </div>
              {selectedRepair?.quote && selectedRepair.quote.status === "pending" && (
                <div className="flex gap-2 pt-1">
                  <Button type="button" size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => decideQuote("approved")}>✅ Müşteri Onayladı</Button>
                  <Button type="button" size="sm" variant="outline" className="border-red-600 text-red-400" onClick={() => decideQuote("rejected")}>❌ Reddetti</Button>
                </div>
              )}
            </div>

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300">➕ Ek Ücret Onayı</Label>
              <p className="text-xs text-slate-500">Tamir sırasında beklenmeyen bir ek ücret çıktığında, müşteri WhatsApp'tan onaylamadan ücrete eklenmez.</p>
              {selectedRepair && lastExtraCost(selectedRepair.notes) && (() => {
                const info = lastExtraCost(selectedRepair.notes)!
                return (
                  <div className={`text-xs px-2 py-1 rounded border ${info.status === "approved" ? "border-emerald-700 text-emerald-300 bg-emerald-900/20" : info.status === "rejected" ? "border-red-700 text-red-300 bg-red-900/20" : "border-amber-700 text-amber-300 bg-amber-900/20"}`}>
                    {info.status === "approved" ? "Müşteri onayladı" : info.status === "rejected" ? "Müşteri reddetti" : "Müşteri yanıtı bekleniyor"} — {formatCurrency(info.amount)} ({info.note || "-"})
                  </div>
                )
              })()}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input type="number" inputMode="decimal" placeholder="Ek tutar (TL)" value={extraCostAmount} onChange={(e) => setExtraCostAmount(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
                <Input placeholder="Sebep (örn: anakart arızası çıktı)" value={extraCostNote} onChange={(e) => setExtraCostNote(e.target.value)} className="bg-slate-800 border-slate-600 text-white col-span-2" />
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button type="button" size="sm" variant="outline" className="border-blue-600 text-blue-400" onClick={requestExtraCost}>Talebi Kaydet</Button>
                {selectedRepair && lastExtraCost(selectedRepair.notes) && (
                  <Button type="button" size="sm" variant="outline" className="border-green-600 text-green-400" onClick={sendExtraCostWhatsApp}>WhatsApp ile Onay İste</Button>
                )}
              </div>
              {selectedRepair && lastExtraCost(selectedRepair.notes)?.status === "pending" && (
                <div className="flex gap-2 pt-1">
                  <Button type="button" size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => decideExtraCost("approved")}>✅ Müşteri Onayladı</Button>
                  <Button type="button" size="sm" variant="outline" className="border-red-600 text-red-400" onClick={() => decideExtraCost("rejected")}>❌ Reddetti</Button>
                </div>
              )}
            </div>

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300 flex items-center justify-between">
                <span>✅ Kalite Kontrol Listesi</span>
                <span className="text-xs text-slate-400">{qcProgress(selectedRepair?.qc).done}/{qcProgress(selectedRepair?.qc).total}</span>
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {QC_ITEMS.map(item => (
                  <label key={item.key} className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer py-1">
                    <input type="checkbox" checked={!!selectedRepair?.qc?.checks?.[item.key]} onChange={() => toggleQc(item.key)} className="h-4 w-4" />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button type="button" size="sm" variant="outline" className="border-slate-600 text-slate-300" onClick={() => toggleQc("", true)}>Hepsi tamam</Button>
                {selectedRepair?.qc?.by && <span className="text-xs text-slate-500">Son: {selectedRepair.qc.by}{selectedRepair.qc.at ? `, ${selectedRepair.qc.at}` : ""}</span>}
              </div>
              <p className="text-xs text-slate-500">Liste tamamlanmadan "Teslime Hazır / Teslim Edildi" aşamasına geçilirse uyarı çıkar.</p>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">Teknisyen</Label>
              <Select value={technicianInput || "__none__"} onValueChange={(v) => setTechnicianInput(v === "__none__" ? "" : v)}>
                <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                  <SelectValue placeholder="Teknisyen seçin" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-600">
                  <SelectItem value="__none__" className="text-slate-400">— Atanmadı —</SelectItem>
                  {staffList.filter(m => m.status !== "inactive").map(m => (
                    <SelectItem key={m.id} value={m.name} className="text-white">{m.name}</SelectItem>
                  ))}
                  {technicianInput && !staffList.some(m => m.name === technicianInput) && (
                    <SelectItem value={technicianInput} className="text-white">{technicianInput}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300 flex items-center gap-2"><PackageIcon className="h-4 w-4" />Kullanılan Parçalar</Label>
              {(selectedRepair?.parts || []).length === 0 && <p className="text-xs text-slate-500">Henüz parça eklenmedi. Eklenen parça stoktan otomatik düşer.</p>}
              {(selectedRepair?.parts || []).map((p, i) => (
                <div key={`${p.productId}-${i}`} className="flex items-center justify-between gap-2 text-sm p-2 bg-slate-900 rounded border border-slate-700">
                  <span className="text-white truncate">{p.name} <span className="text-slate-500">x{p.quantity}</span></span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-amber-400">{formatCurrency(p.unitCost * p.quantity)}</span>
                    <Button type="button" size="icon" variant="outline" className="h-6 w-6 text-red-400" disabled={partsBusy} onClick={() => removePart(i)}><TrashIcon className="h-3 w-3" /></Button>
                  </span>
                </div>
              ))}
              <Input value={partSearch} onChange={e => setPartSearch(e.target.value)} placeholder="Parça / kod / barkod / uyumlu model" className="bg-slate-800 border-slate-600 text-white" />
              <div className="flex gap-2">
                <Select value={partProductId} onValueChange={setPartProductId}>
                  <SelectTrigger className="bg-slate-800 border-slate-600 text-white flex-1 min-w-0">
                    <SelectValue placeholder="Parça seçin" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-600 max-h-60">
                    {partItems.map(i => (
                      <SelectItem key={i.id} value={i.id} className="text-white">{i.name}{i.supplierBarcode ? ` • ${i.supplierBarcode}` : ""} (stok {i.quantity})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="number" inputMode="numeric" min={1} value={partQty} onChange={(e) => setPartQty(e.target.value)} className="w-16 bg-slate-800 border-slate-600 text-white" />
                <Button type="button" disabled={partsBusy} onClick={addPart} className="bg-emerald-600 hover:bg-emerald-700"><Plus className="h-4 w-4" /></Button>
              </div>
              {selectedRepair && (() => {
                const m = repairMargin(selectedRepair)
                return <div className="text-sm pt-1 border-t border-slate-700 space-y-1">
                  {m ? <><div>Parça maliyeti: {formatCurrency(m.cost)}</div><div className={m.margin < 0 ? "text-red-400" : "text-emerald-400"}>Kayıtlı maliyetler sonrası katkı: {formatCurrency(m.margin)}</div><div className="text-xs text-slate-400">Kayıtlı işçilik maliyeti dahil; bilinmeyen maliyetler ve genel giderler hariç.</div></> : <div className="text-amber-400">Parça maliyeti doğrulanamadı; katkı hesaplanmadı.</div>}
                </div>
              })()}

            </div>

            <div className="space-y-2 p-3 rounded-lg border border-slate-700 bg-slate-800/50">
              <Label className="text-slate-300">✍️ Müşteri İmzası</Label>
              {selectedRepair?.signature ? (
                <div className="space-y-2">
                  <img src={selectedRepair.signature} alt="İmza" className="h-20 rounded border border-slate-600 bg-white" />
                  <Button type="button" size="sm" variant="outline" className="border-slate-600 text-slate-300" onClick={() => saveSignature("")}>İmzayı Sil</Button>
                </div>
              ) : (
                <SignaturePad onSaved={saveSignature} />
              )}
              <p className="text-xs text-slate-500">İmza, Kabul belgesi yazdırıldığında "Teslim Eden (Müşteri)" alanında görünür.</p>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">Notlar</Label>
              <Textarea value={notesInput} onChange={(e) => setNotesInput(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
<div className="flex flex-wrap gap-1"><span className="text-xs text-slate-400">Hazır işlem notu:</span>{["Ekran değişimi", "Batarya değişimi", "Şarj soketi değişimi", "Temizlik", "Yazılım işlemi"].map(v => <button key={v} type="button" className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300" onClick={() => setNotesInput(prev => appendPresetPreservingText(prev, v))}>{v}</button>)}</div>
            </div>
            <Button disabled={partsBusy || laborCostInvalid || feeError !== null || discountError !== null} onClick={handleUpdateRepair} className="w-full bg-blue-600 hover:bg-blue-700">
              <CheckCircle className="h-4 w-4 mr-2" />Güncelle
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <NoteDialog
        open={isNoteDialogOpen}
        onOpenChange={setIsNoteDialogOpen}
        customerName={selectedRepair?.customerName}
        notes={getRepairNotes(selectedRepair?.id || "")}
        noteText={noteText}
        onNoteTextChange={setNoteText}
        onAddNote={handleAddNote}
      />

      {/* Sayaç kutularına basınca açılan liste */}
      <Dialog open={statDialog !== null} onOpenChange={(o) => { if (!o) setStatDialog(null) }}>
        <DialogContent className="max-w-lg bg-slate-900 border-slate-700 text-white max-h-[90vh] overflow-y-auto">
          {(() => {
            const titles: Record<string, string> = { all: "Tüm Tamirler", waiting: "Bekleyen Tamirler", in_progress: "Devam Eden Tamirler", completed: "Biten Tamirler", revenue: "Gelir Getiren (Biten) Tamirler", remaining: "Tahsilatı Bekleyen Tamirler", credit: "Fazla Ödemesi Olan Tamirler" }
            const list = repairs.filter((r) =>
              statDialog === "all" ? true
              : statDialog === "waiting" ? r.status === "waiting"
              : statDialog === "in_progress" ? r.status === "in_progress"
              : statDialog === "completed" ? r.status === "completed"
              : statDialog === "revenue" ? r.status === "completed" && r.paid > 0
              : statDialog === "remaining" ? r.remaining > 0
              : statDialog === "credit" ? r.remaining < 0
              : false
            )
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-white">{statDialog ? titles[statDialog] : ""} ({list.length})</DialogTitle>
                </DialogHeader>
                <div className="space-y-2">
                  {list.length === 0 && <p className="text-sm text-slate-500">Kayıt yok.</p>}
                  {list.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => { setStatDialog(null); openEditDialog(r) }}
                      className="w-full text-left p-3 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-white truncate">{r.customerName}</span>
                        <span className="text-xs font-mono text-amber-400 shrink-0">{r.repairCode || r.id.slice(0, 8)}</span>
                      </div>
                      <div className="text-xs text-slate-400 truncate">{[r.brand, r.model].filter(Boolean).join(" ") || r.device} — {r.issue}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex justify-between gap-2">
                        <span>{REPAIR_STAGES.find(x => x.key === stageOf(r))?.icon} {stageLabel(stageOf(r))} • {r.createdAt}</span>
                        <span className={r.remaining > 0 ? "text-amber-400" : r.remaining < 0 ? "text-cyan-400" : "text-emerald-400"}>
                          {statDialog === "revenue" ? formatCurrency(r.paid) : statDialog === "remaining" ? `Kalan ${formatCurrency(r.remaining)}` : statDialog === "credit" ? `Fazla ${formatCurrency(-r.remaining)}` : formatCurrency(r.cost)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <RepairBoardDialog
        open={boardOpen}
        onOpenChange={setBoardOpen}
        repairs={repairs}
        onOpenRepair={(id) => { const r = repairs.find(x => x.id === id); if (r) { setBoardOpen(false); openEditDialog(r) } }}
        onMove={(id, stage) => { const r = repairs.find(x => x.id === id); if (r) changeStage(r, stage) }}
      />
      <QrDialog open={isQrDialogOpen} onOpenChange={setIsQrDialogOpen} repair={selectedRepair} />

      <BarcodeScannerDialog
        open={isRepairScannerOpen}
        onOpenChange={setIsRepairScannerOpen}
        title="Barkod / Karekod Okut"
        onScan={handleRepairQrScan}
      />

      <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
        <DialogContent className="max-w-md bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Yeni Müşteri Ekle</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-300">Ad Soyad <span className="text-red-400">*</span></Label>
              <Input value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} className="bg-slate-800 border-slate-600 text-white" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Telefon 1 <span className="text-red-400">*</span></Label>
              <PhoneInput value={newCustomerPhone1} onChange={(e) => setNewCustomerPhone1(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="0532 123 4567" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Telefon 2</Label>
              <PhoneInput value={newCustomerPhone2} onChange={(e) => setNewCustomerPhone2(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="0544 987 6543" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">E-posta</Label>
              <Input value={newCustomerEmail} onChange={(e) => setNewCustomerEmail(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="ornek@email.com" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Adres</Label>
              <Textarea value={newCustomerAddress} onChange={(e) => setNewCustomerAddress(e.target.value)} className="bg-slate-800 border-slate-600 text-white" placeholder="Adres..." />
            </div>
            <Button onClick={handleAddNewCustomer} className="w-full bg-emerald-600 hover:bg-emerald-700">
              <Plus className="h-4 w-4 mr-2" />Müşteri Ekle
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function RepairsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-[400px]"><div className="text-white">Yükleniyor...</div></div>}>
      <RepairsPageContent />
    </Suspense>
  )
}
