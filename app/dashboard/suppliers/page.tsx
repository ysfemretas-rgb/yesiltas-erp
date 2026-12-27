"use client"

import { useNumberPrompt } from "@/components/NumberPrompt"
import { PhoneInput } from "@/components/PhoneInput"
import { SettleDialog } from "@/components/finance/SettleDialog"
import { supplierDebtInfo } from "@/lib/supplierDebt"
import { StatListDialog, StatRow } from "@/components/StatListDialog"
import { openWhatsApp } from "@/lib/whatsapp"
import { Toast, useToast } from "@/components/toast"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Truck, Search, Phone, Mail, MapPin, Star, Package, Save, CreditCard, Trash2, Edit3, X, ExternalLink, MessageCircle } from "lucide-react"
import { usePageAccess } from "@/hooks/usePageAccess"
import { useIsManager } from "@/hooks/useIsManager"
import { useExchangeRates } from "@/hooks/useExchangeRates"

import { Supplier, SupplierPayment, fetchSuppliers, createSupplier, updateSupplier, deleteSupplier, fetchSupplierPayments } from "@/lib/suppliers"
import { Purchase, fetchPurchases, paySupplierDebt } from "@/lib/purchases"
import { supplierNetDebt, legacyOutstandingQty } from "@/lib/purchaseMath"
import { SupplierProductsDialog } from "@/components/suppliers/SupplierProductsDialog"
import { CategoryMultiSelect } from "@/components/suppliers/CategoryMultiSelect"
import { parseCategories, allCategories } from "@/lib/supplierCategories"
import { InventoryItem, fetchInventory } from "@/lib/inventory"


export default function SuppliersPage() {
  const { toast, showToast, hideToast } = useToast()
  const { ask: askNumber, node: numberPromptNode } = useNumberPrompt() // sayı girişi için uygulama içi pencere (telefonda sayı tuş takımı)
  const { authorized, checking } = usePageAccess("Tedarikçiler")
  const isManager = useIsManager()
  const { rates } = useExchangeRates()

  const [statKey, setStatKey] = useState<string | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [payments, setPayments] = useState<SupplierPayment[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [productsOf, setProductsOf] = useState<Supplier | null>(null)
  const [extraCats, setExtraCats] = useState<string[]>([])
  const [settleSupplier, setSettleSupplier] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterCategory, setFilterCategory] = useState("all")
  const [filterStatus, setFilterStatus] = useState("all")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null)
  const [newSupplier, setNewSupplier] = useState<Partial<Supplier>>({
    category: "",
    rating: 5,
    status: "active",
    totalOrders: 0,
  })

  // Supabase'den yükle (eski localStorage verisi varsa bir kere otomatik aktarılır)
  useEffect(() => {
    let cancelled = false
    fetchSuppliers()
      .then((data) => {
        if (!cancelled) setSuppliers(data)
      })
      .catch((err) => {
        console.error("Tedarikçiler yüklenemedi:", err)
        if (!cancelled) showToast("Tedarikçiler yüklenirken bir sorun oluştu.", "error")
      })
      .finally(() => {
        if (!cancelled) setIsLoaded(true)
      })
    // Envanterdeki alışlar tedarikçi borcunu ve sipariş sayısını otomatik
    // hesaplamak için gerekli — bkz. supplierStats aşağıda.
    fetchInventory()
      .then((data) => { if (!cancelled) setInventory(data) })
      .catch((err) => console.error("Envanter yüklenemedi:", err))
    fetchPurchases()
      .then((data) => { if (!cancelled) setPurchases(data) })
      .catch((e) => console.error("Alışlar yüklenemedi:", e))
    fetchSupplierPayments()
      .then((data) => { if (!cancelled) setPayments(data) })
    return () => { cancelled = true }
  }, [])

  // Her tedarikçi için: kaç ürün alındı, ödenmemiş/kısmi ödenmiş alışlardan
  // doğan borcumuz ne kadar, ve fazla ödeme yaptıysak tedarikçiden alacağımız
  // ne kadar — hepsi envanterdeki gerçek verilerden hesaplanıyor.
  // Borç artık "kalan stok" değil, bugüne kadar ALINAN toplam adet üzerinden hesaplanır
  // (ürün satıldıkça borç kendiliğinden azalmaz). Ürün formundaki ödemeler ve
  // "Ödeme Yap" ile girilen ödemeler borçtan düşülür.
  const supplierStats = (supplierName: string) => supplierDebtInfo(supplierName, inventory, purchases, payments, rates)

  const handleSupplierPayment = async (supplier: Supplier) => {
    const stats = supplierStats(supplier.name)
    const input = await askNumber(`${supplier.name}\nMevcut borcumuz: ${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(stats.debt)}\n\nÖdenen tutar (TL):`, String(Math.round(stats.debt * 100) / 100))
    if (input === null) return
    const amount = Number(String(input).replace(",", "."))
    if (!amount || amount <= 0) {
      showToast("Geçerli bir tutar girin.", "error")
      return
    }
    try {
      // Ödeme önce en eski alışlara dağıtılır; artan tutar genel ödeme olarak düşülür; kasaya tek gider yazılır
      await paySupplierDebt(supplier.name, amount)
      showToast("Ödeme kaydedildi ve kasaya gider olarak yazıldı.", "success")
      try {
        const [pay, pur] = await Promise.all([fetchSupplierPayments(), fetchPurchases()])
        setPayments(pay)
        setPurchases(pur)
      } catch (refreshError) {
        console.error(refreshError)
        showToast("Ödeme kaydedildi; bakiye yenilenemedi. Tekrar ödeme yapmadan sayfayı yenileyin.", "error")
      }
    } catch (err) {
      console.error(err)
      showToast(err instanceof Error ? err.message : "Ödeme sonucu doğrulanamadı. Tekrar ödeme yapmadan bakiyeyi kontrol edin.", "error")
    }
  }

  const getRatingStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <Star
        key={i}
        className={`h-4 w-4 ${i < rating ? "text-yellow-400 fill-yellow-400" : "text-slate-600"}`}
      />
    ))
  }

  const getStatusBadge = (status: string) => {
    return status === "active"
      ? <Badge className="bg-emerald-900/50 text-emerald-300 border-emerald-700">Aktif</Badge>
      : <Badge className="bg-slate-700 text-slate-300">Pasif</Badge>
  }

  const filteredSuppliers = suppliers.filter((s) => {
    const matchesSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.contactPerson || "").toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = filterCategory === "all" || parseCategories(s.category).includes(filterCategory)
    const matchesStatus = filterStatus === "all" || s.status === filterStatus
    return matchesSearch && matchesCategory && matchesStatus
  })

  const activeCount = suppliers.filter(s => s.status === "active").length
  const totalOrders = suppliers.reduce((sum, s) => sum + supplierStats(s.name).orderCount, 0)
  const totalSupplierDebt = suppliers.reduce((sum, s) => sum + supplierStats(s.name).debt, 0)
  const totalSupplierCredit = suppliers.reduce((sum, s) => sum + supplierStats(s.name).credit, 0)

  const handleAddSupplier = async () => {
    if (!newSupplier.name?.trim()) {
      showToast("Lütfen firma adını girin!", "error")
      return
    }
    try {
      const supplier = await createSupplier({
        name: newSupplier.name.trim(),
        contactPerson: newSupplier.contactPerson?.trim() || "",
        phone: newSupplier.phone?.trim() || "",
        email: newSupplier.email?.trim() || "",
        address: newSupplier.address?.trim() || "",
        notes: newSupplier.notes?.trim() || "",
        category: newSupplier.category || "Diğer",
        rating: Number(newSupplier.rating) || 5,
        status: "active",
        totalOrders: 0,
        lastOrderDate: "",
        balance: 0,
      })
      setSuppliers([supplier, ...suppliers])
      setNewSupplier({ category: "", rating: 5, status: "active", totalOrders: 0 })
      setIsDialogOpen(false)
      showToast("Tedarikçi eklendi.", "success")
    } catch (err) {
      console.error(err)
      showToast("Tedarikçi eklenirken bir sorun oluştu.", "error")
    }
  }

  const handleEditSupplier = async () => {
    if (!editingSupplier) return
    const name = newSupplier.name?.trim()
    const contactPerson = newSupplier.contactPerson?.trim() || ""
    if (!name) {
      showToast("Lütfen firma adını girin!", "error")
      return
    }
    try {
      const updated = await updateSupplier(editingSupplier.id, {
        name,
        contactPerson,
        phone: newSupplier.phone?.trim() || editingSupplier.phone,
        email: newSupplier.email?.trim() || editingSupplier.email,
        address: newSupplier.address?.trim() || editingSupplier.address,
        notes: newSupplier.notes?.trim() || "",
        category: newSupplier.category || editingSupplier.category,
        rating: Number(newSupplier.rating) || editingSupplier.rating,
        status: (newSupplier.status as "active" | "inactive") || editingSupplier.status,
      })
      setSuppliers(suppliers.map(s => s.id === updated.id ? updated : s))
      setIsEditOpen(false)
      setEditingSupplier(null)
      showToast("Tedarikçi güncellendi.", "success")
    } catch (err) {
      console.error(err)
      showToast("Tedarikçi güncellenirken bir sorun oluştu.", "error")
    }
  }

  const handleDeleteSupplier = async (id: string) => {
    const target = suppliers.find(s => s.id === id)
    const linked = target ? inventory.filter(i => i.supplier === target.name).length : 0
    if (linked > 0) {
      setShowDeleteConfirm(null)
      showToast(`Bu tedarikçiye bağlı ${linked} ürün var. Önce ürünlerin tedarikçisini değiştirin.`, "error")
      return
    }
    try {
      await deleteSupplier(id)
      setSuppliers(suppliers.filter(s => s.id !== id))
      setShowDeleteConfirm(null)
      showToast("Tedarikçi silindi.", "success")
    } catch (err) {
      console.error(err)
      showToast("Tedarikçi silinirken bir sorun oluştu.", "error")
    }
  }

  const openEdit = (supplier: Supplier) => {
    setEditingSupplier(supplier)
    setNewSupplier({
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      notes: supplier.notes || "",
      category: supplier.category,
      rating: supplier.rating,
      status: supplier.status,
    })
    setIsEditOpen(true)
  }

  const handleWhatsApp = (phone: string, name: string) => {
    const cleanPhone = phone.replace(/\s/g, "").replace(/^0/, "+90")
    const message = `Merhaba ${name}, 👋\n\n*Yeşiltaş Teknoloji*'den yazıyoruz.\n\nSipariş/tedarik konusunda görüşmek istiyoruz, müsait olduğunuzda dönüş yapabilir misiniz?\n\n🏪 *Yeşiltaş Teknoloji*`
    openWhatsApp(cleanPhone, message)
  }

  const handleCall = (phone: string) => {
    window.location.href = `tel:${phone.replace(/\s/g, "")}`
  }

  const handleMap = (address: string) => {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, "_blank")
  }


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

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">Yükleniyor...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-6">
      {numberPromptNode}
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Başlık */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">🚚 Tedarikçi Yönetimi</h1>
            <p className="text-slate-400 mt-1">Tedarikçi firmalarını yönetin</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={(open) => { if (open) setNewSupplier({ category: "", rating: 5, status: "active", totalOrders: 0 }); setIsDialogOpen(open) }}>
            <DialogTrigger asChild>
              <Button className="bg-blue-600 hover:bg-blue-700">
                <Plus className="mr-2 h-4 w-4" />
                Yeni Tedarikçi
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] bg-slate-800 border-slate-700 text-white max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="text-white text-xl">Yeni Tedarikçi Ekle</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Firma Adı <span className="text-red-400">*</span></label>
                  <Input
                    value={newSupplier.name || ""}
                    onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                    placeholder="Firma adı"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Yetkili Kişi</label>
                  <Input
                    value={newSupplier.contactPerson || ""}
                    onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                    placeholder="Ad Soyad"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">Telefon</label>
                    <PhoneInput
                      value={newSupplier.phone || ""}
                      onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                      placeholder="0212 123 4567"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">E-posta</label>
                    <Input
                      type="email"
                      value={newSupplier.email || ""}
                      onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                      placeholder="ornek@firma.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 col-span-2">
                    <label className="text-sm font-medium text-slate-300">Kategori</label>
                    <CategoryMultiSelect
                      value={newSupplier.category || ""}
                      onChange={(v) => setNewSupplier({ ...newSupplier, category: v })}
                      options={allCategories(suppliers, extraCats)}
                      onCreate={(c) => setExtraCats((prev) => [...prev, c])}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">Değerlendirme (1-5)</label>
                    <Select
                      value={String(newSupplier.rating)}
                      onValueChange={(value) => setNewSupplier({ ...newSupplier, rating: Number(value) })}
                    >
                      <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-slate-700 border-slate-600">
                        <SelectItem value="5" className="text-white">5 - Mükemmel</SelectItem>
                        <SelectItem value="4" className="text-white">4 - Çok İyi</SelectItem>
                        <SelectItem value="3" className="text-white">3 - İyi</SelectItem>
                        <SelectItem value="2" className="text-white">2 - Orta</SelectItem>
                        <SelectItem value="1" className="text-white">1 - Kötü</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Adres</label>
                  <Input
                    value={newSupplier.address || ""}
                    onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                    placeholder="Şehir, İlçe"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Not</label>
                  <textarea aria-label="Not" value={newSupplier.notes || ""} onChange={(e) => setNewSupplier({ ...newSupplier, notes: e.target.value })} className="w-full rounded-md border bg-slate-700 border-slate-600 text-white p-2 text-sm" rows={3} placeholder="Tedarikçi notu (isteğe bağlı)" />
                </div>
                <p className="text-xs text-slate-500">
                  ℹ️ Sipariş sayısı ve borç artık Envanter'deki alışlardan otomatik hesaplanıyor — burada elle girmenize gerek yok.
                </p>
                <Button onClick={handleAddSupplier} className="w-full bg-blue-600 hover:bg-blue-700">
                  <Save className="mr-2 h-4 w-4" />
                  Kaydet
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* İstatistik Kartları */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card onClick={() => setStatKey("all")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Toplam Tedarikçi</CardTitle>
              <Truck className="h-4 w-4 text-blue-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{suppliers.length}</div>
            </CardContent>
          </Card>
          <Card onClick={() => setStatKey("active")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Aktif Tedarikçi</CardTitle>
              <Truck className="h-4 w-4 text-emerald-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-400">{activeCount}</div>
            </CardContent>
          </Card>
          <Card onClick={() => setStatKey("orders")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Toplam Sipariş</CardTitle>
              <Package className="h-4 w-4 text-purple-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-400">{totalOrders}</div>
            </CardContent>
          </Card>
          <Card onClick={() => setStatKey("debt")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Toplam Borcumuz</CardTitle>
              <Package className="h-4 w-4 text-amber-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-amber-400">
                {new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(totalSupplierDebt)}
              </div>
            </CardContent>
          </Card>
          {totalSupplierCredit > 0 && (
            <Card onClick={() => setStatKey("credit")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-300">Tedarikçilerden Alacağımız (Fazla Ödeme)</CardTitle>
                <Package className="h-4 w-4 text-cyan-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-cyan-400">
                  {new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(totalSupplierCredit)}
                </div>
              </CardContent>
            </Card>
          )}
          <Card onClick={() => setStatKey("cats")} className="cursor-pointer hover:border-slate-500 transition-colors bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-300">Kategori</CardTitle>
              <Truck className="h-4 w-4 text-orange-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-400">{new Set(suppliers.flatMap((sp) => parseCategories(sp.category))).size}</div>
            </CardContent>
          </Card>
        </div>

{(() => {
  const money = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n)
  const defs: Record<string, { title: string; rows: StatRow[]; summary?: string }> = {}
  const rowOf = (sp: Supplier, right: string, rightClass: string): StatRow => ({
    id: sp.id,
    title: sp.name,
    subtitle: `${sp.category || ""}${sp.phone ? ` • ${sp.phone}` : ""}`,
    right,
    rightClass,
    onClick: () => { setStatKey(null); openEdit(sp) },
  })
  defs.all = { title: "Tüm Tedarikçiler", rows: suppliers.map(sp => rowOf(sp, "", "")) }
  defs.active = { title: "Aktif Tedarikçiler", rows: suppliers.filter(sp => sp.status === "active").map(sp => rowOf(sp, "", "")) }
  defs.orders = { title: "Tedarikçi Bazında Ürün/Sipariş", rows: suppliers.map(sp => rowOf(sp, `${supplierStats(sp.name).orderCount} ürün`, "text-purple-400")).filter(r => r.right !== "0 ürün") }
  const debtors = suppliers.filter(sp => supplierStats(sp.name).debt > 0).sort((a, b) => supplierStats(b.name).debt - supplierStats(a.name).debt)
  defs.debt = { title: "Tedarikçilere Borcumuz", summary: `Toplam: ${money(totalSupplierDebt)}`, rows: debtors.map(sp => rowOf(sp, money(supplierStats(sp.name).debt), "text-amber-400")) }
  defs.credit = { title: "Tedarikçilerden Alacağımız", summary: `Toplam: ${money(totalSupplierCredit)}`, rows: suppliers.filter(sp => supplierStats(sp.name).credit > 0).map(sp => rowOf(sp, money(supplierStats(sp.name).credit), "text-cyan-400")) }
  const usedCats = Array.from(new Set(suppliers.flatMap((sp) => parseCategories(sp.category)))).sort((a, b) => a.localeCompare(b, "tr"))
  defs.cats = { title: "Kategoriler (tedarikçi sayısı)", rows: usedCats.map((c) => ({ id: c, title: c, right: `${suppliers.filter((sp) => parseCategories(sp.category).includes(c)).length} tedarikçi`, rightClass: "text-orange-300", onClick: () => { setStatKey(null); setFilterCategory(c) } })) }
  const def = statKey ? defs[statKey] : null
  return <StatListDialog open={!!def} onOpenChange={(o) => { if (!o) setStatKey(null) }} title={def?.title || ""} rows={def?.rows || []} summary={def?.summary} />
})()}

        {/* Tedarikçi Listesi */}
        <Card className="bg-slate-800 border-slate-700">
          <CardHeader>
            <CardTitle className="text-white">Tedarikçi Listesi</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center mb-4">
              <div className="flex items-center gap-2 flex-1">
                <Search className="h-4 w-4 text-slate-500" />
                <Input
                  placeholder="Firma veya yetkili ara..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="max-w-sm bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                />
              </div>
              <div className="flex gap-2">
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger className="w-[150px] bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="Kategori" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-700 border-slate-600">
                    <SelectItem value="all" className="text-white">Tüm Kategoriler</SelectItem>
                    {allCategories(suppliers, extraCats).map((cat) => (
                      <SelectItem key={cat} value={cat} className="text-white">{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-[130px] bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="Durum" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-700 border-slate-600">
                    <SelectItem value="all" className="text-white">Tümü</SelectItem>
                    <SelectItem value="active" className="text-white">Aktif</SelectItem>
                    <SelectItem value="inactive" className="text-white">Pasif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => {
                  const stats = supplierStats(supplier.name)
                  return (
                  <div key={supplier.id} className="rounded-lg border border-slate-600 bg-slate-700/50 p-4 hover:bg-slate-700 transition-colors">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-semibold text-lg text-white">{supplier.name}</span>
                          {getStatusBadge(supplier.status)}
                          {parseCategories(supplier.category).map((c) => <Badge key={c} variant="outline" className="border-slate-500 text-slate-300 text-xs">{c}</Badge>)}
                        </div>
                        <div className="flex items-center gap-1 text-sm text-slate-400">
                          <span className="font-medium text-slate-300">Yetkili:</span> {supplier.contactPerson}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {getRatingStars(supplier.rating)}
                      </div>
                    </div>
                    {supplier.notes && <p className="text-sm text-slate-400 mb-2 break-words whitespace-pre-wrap">Not: {supplier.notes}</p>}
                    <div className="grid grid-cols-2 gap-2 text-sm text-slate-400 mb-2">
                      <div className="flex items-center gap-1 min-w-0">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 break-all">{supplier.phone}</span>
                      </div>
                      <div className="flex items-center gap-1 min-w-0">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 break-all">{supplier.email}</span>
                      </div>
                      <div className="flex items-center gap-1 min-w-0">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 break-all">{supplier.address}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Package className="h-3 w-3" />
                        <span className="text-slate-300">{stats.orderCount} sipariş (Envanter)</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-sm bg-slate-800 p-2 rounded border border-slate-600 mb-2 flex-wrap gap-2">
                      <span className="text-slate-400">Son Sipariş: <span className="font-semibold text-white">{supplier.lastOrderDate}</span></span>
                      {stats.debt > 0 ? (
                        <span className="text-amber-400 font-semibold">💳 Borcumuz: {new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(stats.debt)}</span>
                      ) : stats.credit > 0 ? (
                        <span className="text-cyan-400 font-semibold">💰 Alacağımız: {new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(stats.credit)}</span>
                      ) : (
                        <span className="text-emerald-400 text-xs">✓ Borç yok</span>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {stats.debt > 0 && (
                        <Button size="sm" variant="outline" className="border-amber-600 text-amber-400 hover:bg-amber-900/30" onClick={() => setSettleSupplier(supplier.name)}>
                          <CreditCard className="h-3 w-3 mr-1" />Ödeme Yap
                        </Button>
                      )}
                      <Button size="sm" variant="outline" className="border-slate-600 text-slate-300 hover:bg-slate-600" onClick={() => handleCall(supplier.phone)}>
                        <Phone className="h-3 w-3 mr-1" />Ara
                      </Button>
                      <Button size="sm" variant="outline" className="border-emerald-600 text-emerald-400 hover:bg-emerald-900/30" onClick={() => handleWhatsApp(supplier.phone, supplier.contactPerson || supplier.name)}>
                        <MessageCircle className="h-3 w-3 mr-1" />WhatsApp
                      </Button>
                      <Button size="sm" variant="outline" className="border-purple-600 text-purple-400 hover:bg-purple-900/30" onClick={() => setProductsOf(supplier)}>
                        <Package className="h-3 w-3 mr-1" />Ürünleri
                      </Button>
                      <Button size="sm" variant="outline" className="border-blue-600 text-blue-400 hover:bg-blue-900/30" onClick={() => handleMap(supplier.address)}>
                        <ExternalLink className="h-3 w-3 mr-1" />Harita
                      </Button>
                      <Button size="sm" variant="outline" className="border-blue-600 text-blue-400 hover:bg-blue-900/30" onClick={() => openEdit(supplier)}>
                        <Edit3 className="h-3 w-3 mr-1" />Düzenle
                      </Button>
                      {isManager && (
                      <Button size="sm" variant="outline" className="border-red-600 text-red-400 hover:bg-red-900/30" onClick={() => setShowDeleteConfirm(supplier.id)}>
                        <Trash2 className="h-3 w-3 mr-1" />Sil
                      </Button>
                      )}
                    </div>
                  </div>
                  )
                })
              ) : (
                <p className="text-slate-400 text-center py-8">Tedarikçi bulunamadı.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Düzenleme Dialog */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="sm:max-w-[500px] bg-slate-800 border-slate-700 text-white max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-white text-xl">Tedarikçi Düzenle</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Firma Adı <span className="text-red-400">*</span></label>
                <Input value={newSupplier.name || ""} onChange={(e) => setNewSupplier({...newSupplier, name: e.target.value})} className="bg-slate-700 border-slate-600 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Yetkili Kişi</label>
                <Input value={newSupplier.contactPerson || ""} onChange={(e) => setNewSupplier({...newSupplier, contactPerson: e.target.value})} className="bg-slate-700 border-slate-600 text-white" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Telefon</label>
                  <PhoneInput value={newSupplier.phone || ""} onChange={(e) => setNewSupplier({...newSupplier, phone: e.target.value})} className="bg-slate-700 border-slate-600 text-white" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">E-posta</label>
                  <Input value={newSupplier.email || ""} onChange={(e) => setNewSupplier({...newSupplier, email: e.target.value})} className="bg-slate-700 border-slate-600 text-white" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2 col-span-2">
                  <label className="text-sm font-medium text-slate-300">Kategori</label>
                  <CategoryMultiSelect
                    value={newSupplier.category || ""}
                    onChange={(v) => setNewSupplier({ ...newSupplier, category: v })}
                    options={allCategories(suppliers, extraCats)}
                    onCreate={(c) => setExtraCats((prev) => [...prev, c])}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Değerlendirme</label>
                  <Select value={String(newSupplier.rating)} onValueChange={(value) => setNewSupplier({...newSupplier, rating: Number(value)})}>
                    <SelectTrigger className="bg-slate-700 border-slate-600 text-white"><SelectValue /></SelectTrigger>
                    <SelectContent className="bg-slate-700 border-slate-600">
                      <SelectItem value="5" className="text-white">5 - Mükemmel</SelectItem>
                      <SelectItem value="4" className="text-white">4 - Çok İyi</SelectItem>
                      <SelectItem value="3" className="text-white">3 - İyi</SelectItem>
                      <SelectItem value="2" className="text-white">2 - Orta</SelectItem>
                      <SelectItem value="1" className="text-white">1 - Kötü</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Adres</label>
                <Input value={newSupplier.address || ""} onChange={(e) => setNewSupplier({...newSupplier, address: e.target.value})} className="bg-slate-700 border-slate-600 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Not</label>
                <textarea aria-label="Not" value={newSupplier.notes || ""} onChange={(e) => setNewSupplier({ ...newSupplier, notes: e.target.value })} className="w-full rounded-md border bg-slate-700 border-slate-600 text-white p-2 text-sm" rows={3} placeholder="Tedarikçi notu (isteğe bağlı)" />
              </div>
              <p className="text-xs text-slate-500">
                ℹ️ Sipariş sayısı ve borç Envanter'deki alışlardan otomatik hesaplanıyor.
              </p>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Durum</label>
                <Select value={newSupplier.status} onValueChange={(value: "active" | "inactive") => setNewSupplier({...newSupplier, status: value})}>
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white"><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-slate-700 border-slate-600">
                    <SelectItem value="active" className="text-white">Aktif</SelectItem>
                    <SelectItem value="inactive" className="text-white">Pasif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleEditSupplier} className="flex-1 bg-blue-600 hover:bg-blue-700">
                  <Save className="mr-2 h-4 w-4" />
                  Güncelle
                </Button>
                <Button onClick={() => setIsEditOpen(false)} variant="outline" className="border-slate-600 text-slate-300">
                  <X className="mr-2 h-4 w-4" />
                  İptal
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Silme Onay Dialog */}
        {showDeleteConfirm && (
          <Dialog open={!!showDeleteConfirm} onOpenChange={() => setShowDeleteConfirm(null)}>
            <DialogContent className="bg-slate-800 border-slate-700 text-white">
              <DialogHeader>
                <DialogTitle className="text-white">⚠️ Tedarikçi Sil</DialogTitle>
              </DialogHeader>
              <p className="text-slate-300 py-4">
                <strong>{suppliers.find(s => s.id === showDeleteConfirm)?.name}</strong> isimli tedarikçiyi silmek istediğinize emin misiniz?
                <br />
                <span className="text-red-400 text-sm">Bu işlem geri alınamaz!</span>
              </p>
              <div className="flex gap-2">
                <Button onClick={() => handleDeleteSupplier(showDeleteConfirm)} className="flex-1 bg-red-600 hover:bg-red-700">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Evet, Sil
                </Button>
                <Button onClick={() => setShowDeleteConfirm(null)} variant="outline" className="border-slate-600 text-slate-300">
                  İptal
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <SettleDialog
        open={settleSupplier !== null}
        kind="supplier"
        presetSupplierName={settleSupplier || undefined}
        onClose={() => setSettleSupplier(null)}
        onDone={async (msg) => {
          showToast(msg, "success")
          const [pay, pur] = await Promise.all([fetchSupplierPayments(), fetchPurchases()])
          setPayments(pay)
          setPurchases(pur)
        }}
      />
      <SupplierProductsDialog supplier={productsOf} inventory={inventory} onClose={() => setProductsOf(null)} />
    </div>
  )
}