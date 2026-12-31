"use client"

import { appConfirm } from "@/lib/appDialogs"
import { fetchStockAlertOverrides, clearStockAlertOverrides } from "@/lib/stockAlertOverrides"
import { getLastBackup, recordBackup } from "@/lib/backupStatus"
import { backupAgeDays } from "@/lib/backupAge"
import TestCleanup from "@/components/settings/TestCleanup"
import { APP_VERSION, APP_VERSION_DATE } from "@/lib/version"
import { subscribeToPush, isPushSubscribed } from "@/lib/push"
import { applyStockAlertConfig } from "@/lib/inventory"
import { STOCK_GROUPS, DEFAULT_STOCK_ALERT_CONFIG, normalizeStockAlertConfig, type StockAlertConfig } from "@/lib/stockAlerts"
import { DEFAULT_REPAIR_SERVICES } from "@/lib/repairServices"
import { pushCompanySettings } from "@/lib/companySettings"
import { Toast, useToast } from "@/components/toast"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { SupabaseHealthCheck } from "@/components/SupabaseHealthCheck"
import { ActivityLogViewer } from "@/components/ActivityLogViewer"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Save, Building, Bell, Shield, Mail, Phone, MapPin, KeyRound, Eye, EyeOff, CheckCircle2, Download, Loader2 } from "lucide-react"
import { collectBackupData, downloadBackupFile } from "@/lib/backup"
import { useIsManager } from "@/hooks/useIsManager"
import { WhatsAppTemplates, DEFAULT_TEMPLATES as DEFAULT_WA_TEMPLATES, getWhatsAppTemplates, saveWhatsAppTemplates } from "@/lib/whatsappTemplates"

interface CompanySettings {
  name: string
  address: string
  phone: string
  email: string
  taxNumber: string
  iban: string
  accountName: string
  maxDiscountPercent: number
  minMarginPercent: number
  cardCommissionPercent: number
  stockAlertGroups?: StockAlertConfig // Envanter: grup bazında kritik stok uyarısı (açık/kapalı + minimum adet)
  repairServices?: { name: string; price: number }[] // hazır işlem fiyat listesi (Teknik Servis)
  repairWarrantyDays?: number // tamir garantisi (gün): bu süre içinde aynı cihaz tekrar gelirse "garanti dönüşü"
  pickupReminderDays?: number // tamiri bitip bu kadar gün teslim alınmayan cihazlar Bugün sayfasında hatırlatılır
  repairMarkupPercent: number // Teknik servis: parçaların satış fiyatı toplamının üzerine eklenen işçilik/kâr yüzdesi
}

const getInitialCompany = (): CompanySettings => ({
  name: "Yeşiltaş Teknik Servis",
  address: "İstanbul, Kadıköy, Caferağa Mah. Örnek Sok. No:15",
  phone: "0216 123 4567",
  email: "info@yesiltas.com",
  taxNumber: "123 456 7890",
  iban: "TR00 1234 5678 9012 3456 7890 12",
  accountName: "Yeşiltaş Teknik Servis",
  maxDiscountPercent: 20,
  minMarginPercent: 0,
  cardCommissionPercent: 0,
  repairMarkupPercent: 30,
  repairWarrantyDays: 90,
  pickupReminderDays: 3,
  stockAlertGroups: DEFAULT_STOCK_ALERT_CONFIG,
  repairServices: DEFAULT_REPAIR_SERVICES,
})

export default function SettingsPage() {
  const { toast, showToast, hideToast } = useToast()

  const [backupLoading, setBackupLoading] = useState(false)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const isManager = useIsManager()
  const [isLoaded, setIsLoaded] = useState(false)
  const [applyingMin, setApplyingMin] = useState(false)
  const [overrideCount, setOverrideCount] = useState<number | null>(null) // stok uyarısı elle ayarlanmış ürün sayısı
  const [company, setCompany] = useState<CompanySettings>(getInitialCompany())
  const [waTemplates, setWaTemplates] = useState<WhatsAppTemplates>(DEFAULT_WA_TEMPLATES)
  const [saved, setSaved] = useState(false)
  const [serverDiscount, setServerDiscount] = useState<number | null>(null)
  const [savingCompany, setSavingCompany] = useState(false)
  const [isPasswordOpen, setIsPasswordOpen] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  })

  // localStorage'dan yükle
  useEffect(() => {
    getLastBackup().then(setLastBackupAt).catch(() => undefined)
    isPushSubscribed().then(setPushEnabled).catch(() => undefined)
  }, [])

  useEffect(() => {
    try {
      const companySaved = localStorage.getItem("yt_company")
      if (companySaved) setCompany({ ...getInitialCompany(), ...JSON.parse(companySaved) })

      setWaTemplates(getWhatsAppTemplates())

    } catch (e) {
      console.error("Yükleme hatası:", e)
    }
    setIsLoaded(true)
  }, [])

  // İskonto için sunucu tek yetkili kaynaktır.
  useEffect(() => {
    let active = true
    async function loadDiscount() {
      const { data, error } = await supabase.from("sale_discount_policy_v88").select("max_percent").eq("id", 1).single()
      if (!active) return
      const value = Number(data?.max_percent)
      if (error || !data || !Number.isFinite(value) || value < 0 || value > 100) {
        showToast("Sunucu iskonto ayarı okunamadı. Sayfayı yenileyin.", "error")
        return
      }
      setServerDiscount(value)
      setCompany(prev => ({ ...prev, maxDiscountPercent: value }))
    }
    void loadDiscount()
    return () => { active = false }
  }, [])

  // localStorage'a kaydet
  useEffect(() => {
    if (isLoaded && serverDiscount !== null) {
      localStorage.setItem("yt_company", JSON.stringify({ ...company, maxDiscountPercent: serverDiscount }))
    }
  }, [company, isLoaded, serverDiscount])


  // Stok uyarısı grup ayarını envanterdeki TÜM ürünlere uygular (uyarı açık gruplarda min. adet, kapalı gruplarda 0)
  const handleApplyMinStock = async () => {
    const cfg = normalizeStockAlertConfig(company.stockAlertGroups)
    const keep = await fetchStockAlertOverrides()
    if (!(await appConfirm(`Stok uyarısı ayarı envanterdeki ürünlere uygulanacak.${keep.length ? ` Elle ayarladığınız ${keep.length} ürün (istisna) KORUNACAK.` : ""} Devam edilsin mi?`))) return
    setApplyingMin(true)
    try {
      const r = await applyStockAlertConfig(cfg, keep)
      handleSaveCompany()
      setOverrideCount(keep.length)
      showToast(`Uygulandı: ${r.on} üründe uyarı açık, ${r.off} üründe kapalı (${r.changed} ürün güncellendi${r.kept ? `, ${r.kept} istisna korundu` : ""}).`, "success")
    } catch (e: any) {
      console.error(e)
      showToast(e?.message || "Stok uyarısı ayarı uygulanamadı.", "error")
    } finally {
      setApplyingMin(false)
    }
  }

  // Stok uyarısı istisnalarını siler: sonraki "Gruplara uygula" bütün ürünleri gruba göre ayarlar
  const handleClearOverrides = async () => {
    if (!(await appConfirm("Elle ayarlanmış stok uyarısı istisnaları silinecek. Bir sonraki \"Gruplara uygula\" bütün ürünleri gruplarına göre ayarlar. Devam edilsin mi?"))) return
    const ok = await clearStockAlertOverrides()
    if (ok) {
      setOverrideCount(0)
      showToast("İstisnalar silindi.", "success")
    } else showToast("İstisnalar silinemedi.", "error")
  }

  useEffect(() => {
    fetchStockAlertOverrides().then((l) => setOverrideCount(l.length)).catch(() => undefined)
  }, [])

  const handleSaveCompany = async () => {
    if (savingCompany || serverDiscount === null) return
    const value = company.maxDiscountPercent
    if (!Number.isFinite(value) || value < 0 || value > 100 || Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) {
      showToast("İskonto oranı 0–100 arasında ve en fazla iki ondalıklı olmalı.", "error")
      return
    }
    setSavingCompany(true)
    setSaved(false)
    try {
      if (value !== serverDiscount) {
        const { data, error } = await supabase.rpc("set_discount_limit_v103", { p_max_percent: value })
        if (error) throw error
        if (Number(data) !== value) throw new Error("Sunucu iskonto ayarını doğrulamadı.")
        setServerDiscount(value)
      }
      localStorage.setItem("yt_company", JSON.stringify(company))
      const ok = await pushCompanySettings(company)
      if (!ok) {
        showToast("İskonto sınırı sunucuda doğrulandı; diğer şirket ayarları eşitlenemedi.", "error")
        return
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      console.error(e)
      showToast("Ayarlar kaydedilemedi. Bağlantıyı kontrol edin.", "error")
    } finally {
      setSavingCompany(false)
    }
  }

  const handleChangePassword = async () => {
    if (passwordData.newPassword.length < 6) {
      showToast("Şifre en az 6 karakter olmalı!", "error")
      return
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      showToast("Şifreler eşleşmiyor!", "error")
      return
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordData.newPassword })
      if (error) throw error
      showToast("Şifreniz başarıyla değiştirildi!", "success")
      setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" })
      setIsPasswordOpen(false)
    } catch (e) {
      console.error(e)
      showToast("Şifre değiştirilirken bir sorun oluştu.", "error")
    }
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
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Başlık */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">⚙️ Ayarlar</h1>
            <p className="text-slate-400 mt-1">Sistem ve şirket ayarlarını yönetin</p>
          </div>
          <Button onClick={handleSaveCompany} disabled={savingCompany || serverDiscount === null} className="bg-blue-600 hover:bg-blue-700">
            <Save className="mr-2 h-4 w-4" />
            Kaydet
          </Button>
        </div>

        {saved && (
          <div className="bg-emerald-900/50 border border-emerald-700 text-emerald-200 p-3 rounded-lg text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            Ayarlar başarıyla kaydedildi!
          </div>
        )}

        <Tabs defaultValue="company">
          <TabsList className="flex w-full gap-1 overflow-x-auto bg-slate-800 p-1">
            <TabsTrigger value="company" className="flex-shrink-0 data-[state=active]:bg-blue-600 data-[state=active]:text-white">Şirket</TabsTrigger>
            <TabsTrigger value="whatsapp" className="flex-shrink-0 data-[state=active]:bg-blue-600 data-[state=active]:text-white">WhatsApp Mesajları</TabsTrigger>
            <TabsTrigger value="system" className="flex-shrink-0 data-[state=active]:bg-blue-600 data-[state=active]:text-white">Sistem</TabsTrigger>
            <TabsTrigger value="status" className="flex-shrink-0 data-[state=active]:bg-blue-600 data-[state=active]:text-white">Bağlantı Durumu</TabsTrigger>
            <TabsTrigger value="activity" className="flex-shrink-0 data-[state=active]:bg-blue-600 data-[state=active]:text-white">Aktivite Logu</TabsTrigger>
          </TabsList>

          {/* Şirket Bilgileri */}
          <TabsContent value="company" className="space-y-4">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <Building className="h-5 w-5 text-blue-400" />
                  Şirket Bilgileri
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">Şirket Adı <span className="text-red-400">*</span></label>
                    <Input
                      value={company.name}
                      onChange={(e) => setCompany({ ...company, name: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">Vergi Numarası</label>
                    <Input
                      value={company.taxNumber}
                      onChange={(e) => setCompany({ ...company, taxNumber: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Adres</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    <Input
                      className="pl-9 bg-slate-700 border-slate-600 text-white"
                      value={company.address}
                      onChange={(e) => setCompany({ ...company, address: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">Telefon</label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                      <Input
                        className="pl-9 bg-slate-700 border-slate-600 text-white"
                        value={company.phone}
                        onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">E-posta</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                      <Input
                        className="pl-9 bg-slate-700 border-slate-600 text-white"
                        type="email"
                        value={company.email}
                        onChange={(e) => setCompany({ ...company, email: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <Separator className="bg-slate-600" />
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">IBAN</label>
                  <Input
                    value={company.iban}
                    onChange={(e) => setCompany({ ...company, iban: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Hesap Adı</label>
                  <Input
                    value={company.accountName}
                    onChange={(e) => setCompany({ ...company, accountName: e.target.value })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Maksimum İskonto Oranı (%)</label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    disabled={serverDiscount === null || savingCompany}
                    value={company.maxDiscountPercent}
                    onChange={(e) => setCompany({ ...company, maxDiscountPercent: Number(e.target.value) })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">Teknik Servis ve Satışlar için sunucuda saklanan ortak sınır. %100 tam indirime izin verir.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Minimum Kâr Oranı (%) — maliyet üzerine</label>
                  <Input
                    type="number"
                    min={0}
                    value={company.minMarginPercent ?? 0}
                    onChange={(e) => setCompany({ ...company, minMarginPercent: Math.max(0, Number(e.target.value) || 0) })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">0 = kontrol yok. Satış bu orandan düşük kârla (ya da maliyetin altında) yapılırsa sadece Yönetici onaylayabilir.</p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-medium text-slate-300">Stok Uyarısı (ürün grubuna göre)</label>
                  <div className="space-y-2">
                    {STOCK_GROUPS.map((g) => {
                      const cfg = normalizeStockAlertConfig(company.stockAlertGroups)
                      const set = (patch: Partial<{ enabled: boolean; min: number }>) => setCompany({ ...company, stockAlertGroups: { ...cfg, [g.key]: { ...cfg[g.key], ...patch } } })
                      return (
                        <div key={g.key} className="flex items-center gap-3 p-2 rounded-md bg-slate-700/40 border border-slate-600">
                          <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                            <input type="checkbox" checked={cfg[g.key].enabled} onChange={(e) => set({ enabled: e.target.checked })} className="h-5 w-5 accent-emerald-500 shrink-0" />
                            <span className="min-w-0">
                              <span className="block text-sm text-white">{g.label} <span className={cfg[g.key].enabled ? "text-amber-400" : "text-slate-500"}>{cfg[g.key].enabled ? "• uyarı açık" : "• uyarı kapalı"}</span></span>
                              <span className="block text-xs text-slate-500 break-words">{g.hint}</span>
                            </span>
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            <Input type="number" inputMode="numeric" min={1} value={cfg[g.key].min} onChange={(e) => set({ min: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="w-16 h-9 bg-slate-700 border-slate-600 text-white" />
                            <span className="text-xs text-slate-400">adet</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {isManager && (
                    <button type="button" disabled={applyingMin} onClick={handleApplyMinStock} className="px-3 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-sm disabled:opacity-50">
                      {applyingMin ? "Uygulanıyor..." : "Gruplara göre tüm ürünlere uygula"}
                    </button>
                  )}
                  {overrideCount !== null && (
                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                      <span>Elle ayarlanmış (istisna) ürün: <b className="text-slate-200">{overrideCount}</b> — "Gruplara uygula" bunlara dokunmaz.</span>
                      {isManager && overrideCount > 0 && (
                        <button type="button" onClick={handleClearOverrides} className="underline text-slate-300 hover:text-white">İstisnaları sıfırla</button>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-slate-500">Uyarısı <b className="text-slate-300">açık</b> grupta stoğu belirtilen adede ya da altına düşen ürünler Envanter'de <b className="text-amber-400">sarı (kritik)</b> görünür ve uyarı listesine girer. <b className="text-slate-300">Kapalı</b> gruptaki ürünler uyarı listesine girmez (telefonlar, hiç gelmeyen yedek parçalar gibi); stoğu 0 olunca kartta yine kırmızı "Tükendi" görünür. Bu ayar yeni eklenen ürünlerin varsayılanıdır. Tek bir ürünü istisna yapmak için Envanter'de kartındaki <b className="text-slate-300">🔔 / 🔕</b> düğmesine dokunun. "Gruplara uygula" mevcut ürünleri bu ayara çeker; kartta 🔔/🔕 ile ya da ürün düzenlemede minimum stoğu elle değiştirilen ürünler istisnadır ve korunur.</p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-medium text-slate-300">Teknik Servis Hazır İşlem Fiyatları (başlangıç fiyatı)</label>
                  <div className="space-y-2">
                    {(company.repairServices || DEFAULT_REPAIR_SERVICES).map((sv, i) => (
                      <div key={i} className="flex gap-2">
                        <Input value={sv.name} onChange={(e) => setCompany({ ...company, repairServices: (company.repairServices || DEFAULT_REPAIR_SERVICES).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} className="bg-slate-700 border-slate-600 text-white" />
                        <Input type="number" min={0} value={sv.price} onChange={(e) => setCompany({ ...company, repairServices: (company.repairServices || DEFAULT_REPAIR_SERVICES).map((x, j) => (j === i ? { ...x, price: Math.max(0, Number(e.target.value) || 0) } : x)) })} className="w-28 bg-slate-700 border-slate-600 text-white" />
                        <button type="button" onClick={() => setCompany({ ...company, repairServices: (company.repairServices || DEFAULT_REPAIR_SERVICES).filter((_, j) => j !== i) })} className="px-3 rounded-md border border-red-700 text-red-400">Sil</button>
                      </div>
                    ))}
                    <button type="button" onClick={() => setCompany({ ...company, repairServices: [...(company.repairServices || DEFAULT_REPAIR_SERVICES), { name: "Yeni işlem", price: 0 }] })} className="px-3 py-1.5 rounded-md border border-emerald-600 text-emerald-400 text-sm">+ İşlem ekle</button>
                  </div>
                  <p className="text-xs text-slate-500">Yeni tamir kaydında bu işlemler seçilir ve fiyatlar toplanır. "Özel fiyat" seçilirse tutarı kendiniz yazarsınız. Fiyatlar marka/modele göre değişir; kendi piyasanıza göre düzenleyin.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Tamir Garantisi (gün)</label>
                  <Input type="number" inputMode="numeric" min={0} value={company.repairWarrantyDays ?? 90} onChange={(e) => setCompany({ ...company, repairWarrantyDays: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="bg-slate-700 border-slate-600 text-white" />
                  <p className="text-xs text-slate-500">Aynı cihaz bu süre içinde tekrar gelirse "↩️ Garanti dönüşü" olarak işaretlenir; Raporlar'da hangi tedarikçinin parçasının geri geldiği görünür. 0 = kapalı.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Teslim Hatırlatma (gün)</label>
                  <Input type="number" inputMode="numeric" min={1} value={company.pickupReminderDays ?? 3} onChange={(e) => setCompany({ ...company, pickupReminderDays: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="bg-slate-700 border-slate-600 text-white" />
                  <p className="text-xs text-slate-500">Tamiri biten cihaz bu kadar gün teslim alınmazsa "Bugün" sayfasında müşteriye hatırlatma olarak çıkar.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Teknik Servis İşçilik Yüzdesi (%)</label>
                  <Input
                    type="number"
                    min={0}
                    value={company.repairMarkupPercent ?? 30}
                    onChange={(e) => setCompany({ ...company, repairMarkupPercent: Math.max(0, Number(e.target.value) || 0) })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">Yeni tamir kaydında seçilen parçaların SATIŞ fiyatları toplamının üzerine bu yüzde eklenerek ücret otomatik hesaplanır (kayıtta değiştirilebilir).</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">Kredi Kartı Komisyonu (%)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={company.cardCommissionPercent ?? 0}
                    onChange={(e) => setCompany({ ...company, cardCommissionPercent: Math.max(0, Number(e.target.value) || 0) })}
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                  <p className="text-xs text-slate-500">Kartla alınan tutarın bu oranı satışın "ek maliyeti" olarak otomatik hesaplanır (sadece gerçek kâr hesabında; kasayı etkilemez).</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* WhatsApp Mesajları */}
          <TabsContent value="whatsapp" className="space-y-4">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white">💬 WhatsApp Mesaj Şablonları</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <p className="text-sm text-slate-400">
                  Satışlar, Teknik Servis ve Müşteriler sayfalarındaki "WhatsApp" butonlarının gönderdiği mesajı buradan düzenleyebilirsiniz. Üçü birbirinden bağımsızdır.
                </p>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white">🛒 Satış Mesajı</label>
                  <p className="text-xs text-slate-500">
                    Kullanılabilir alanlar: <code className="text-emerald-400">{"{musteri}"}</code> <code className="text-emerald-400">{"{urunler}"}</code> <code className="text-emerald-400">{"{toplam}"}</code> <code className="text-emerald-400">{"{odeme_durumu}"}</code> <code className="text-emerald-400">{"{tarih}"}</code>
                  </p>
                  <textarea
                    value={waTemplates.sales}
                    onChange={(e) => setWaTemplates({ ...waTemplates, sales: e.target.value })}
                    rows={8}
                    className="w-full rounded-md bg-slate-900 border border-slate-600 text-white text-sm p-3 font-mono"
                  />
                  <Button size="sm" variant="outline" onClick={() => setWaTemplates({ ...waTemplates, sales: DEFAULT_WA_TEMPLATES.sales })} className="border-slate-600 text-slate-300">
                    Varsayılana Döndür
                  </Button>
                </div>

                <div className="space-y-2 border-t border-slate-700 pt-4">
                  <label className="text-sm font-medium text-white">🔧 Teknik Servis Mesajı</label>
                  <p className="text-xs text-slate-500">
                    Kullanılabilir alanlar: <code className="text-emerald-400">{"{musteri}"}</code> <code className="text-emerald-400">{"{cihaz}"}</code> <code className="text-emerald-400">{"{odeme_durumu}"}</code>
                  </p>
                  <textarea
                    value={waTemplates.repairs}
                    onChange={(e) => setWaTemplates({ ...waTemplates, repairs: e.target.value })}
                    rows={6}
                    className="w-full rounded-md bg-slate-900 border border-slate-600 text-white text-sm p-3 font-mono"
                  />
                  <Button size="sm" variant="outline" onClick={() => setWaTemplates({ ...waTemplates, repairs: DEFAULT_WA_TEMPLATES.repairs })} className="border-slate-600 text-slate-300">
                    Varsayılana Döndür
                  </Button>
                </div>

                <div className="space-y-2 border-t border-slate-700 pt-4">
                  <label className="text-sm font-medium text-white">👥 Müşteri Borç Hatırlatma Mesajı</label>
                  <p className="text-xs text-slate-500">
                    Kullanılabilir alanlar: <code className="text-emerald-400">{"{musteri}"}</code> <code className="text-emerald-400">{"{odeme_bilgisi}"}</code>
                  </p>
                  <textarea
                    value={waTemplates.customerDebt}
                    onChange={(e) => setWaTemplates({ ...waTemplates, customerDebt: e.target.value })}
                    rows={6}
                    className="w-full rounded-md bg-slate-900 border border-slate-600 text-white text-sm p-3 font-mono"
                  />
                  <Button size="sm" variant="outline" onClick={() => setWaTemplates({ ...waTemplates, customerDebt: DEFAULT_WA_TEMPLATES.customerDebt })} className="border-slate-600 text-slate-300">
                    Varsayılana Döndür
                  </Button>
                </div>

                <Button
                  onClick={() => {
                    saveWhatsAppTemplates(waTemplates)
                    showToast("WhatsApp mesaj şablonları kaydedildi.", "success")
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 w-full"
                >
                  <Save className="mr-2 h-4 w-4" />Şablonları Kaydet
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Sistem Ayarları */}
          <TabsContent value="system" className="space-y-4">
            <TestCleanup />
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <Shield className="h-5 w-5 text-cyan-400" />
                  Sistem Ayarları
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg border border-slate-600 bg-slate-700/50">
                  <div className="flex items-center gap-3">
                    <KeyRound className="h-5 w-5 text-purple-400" />
                    <div>
                      <div className="font-medium text-white">Şifreniz</div>
                      <div className="text-sm text-slate-400">Kendi giriş şifrenizi değiştirin</div>
                    </div>
                  </div>
                  <Button size="sm" onClick={() => setIsPasswordOpen(true)} className="bg-blue-600 hover:bg-blue-700">
                    Değiştir
                  </Button>
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border border-slate-600 bg-slate-700/50 flex-wrap gap-2">
                  <div className="flex items-center gap-3">
                    <Bell className="h-5 w-5 text-blue-400" />
                    <div>
                      <div className="font-medium text-white">Bildirimler</div>
                      <div className="text-sm text-slate-400">Uygulama açıkken zil ikonundan görünür. Aşağıdaki düğmeyle, günde bir kez telefonunuza da gerçek bildirim düşer.</div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={pushBusy}
                    onClick={async () => {
                      setPushBusy(true)
                      const r = await subscribeToPush()
                      setPushBusy(false)
                      setPushEnabled(r.ok)
                      showToast(r.message, r.ok ? "success" : "error")
                    }}
                    className={pushEnabled ? "bg-emerald-700 hover:bg-emerald-700" : "bg-blue-600 hover:bg-blue-700"}
                  >
                    {pushBusy ? "Açılıyor..." : pushEnabled ? "✅ Telefon Bildirimi Açık" : "📱 Telefonuma Bildirim Aç"}
                  </Button>
                </div>
                <div className="text-xs text-slate-500 px-1">
                  iPhone'da çalışması için önce bu uygulamayı Paylaş menüsünden "Ana Ekrana Ekle" ile eklemeniz, sonra Safari sekmesi yerine ana ekrandaki simgeden açmanız gerekir. Bildirimler günde bir kez (o gün için hatırlatma varsa) gönderilir, anlık değildir.
                </div>

                <Separator className="bg-slate-600" />

                <div className="space-y-2">
                  <h3 className="font-medium text-white">Sistem Bilgileri</h3>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-slate-500">Versiyon:</div>
                    <div className="text-slate-300">{APP_VERSION}</div>
                    <div className="text-slate-500">Son Güncelleme:</div>
                    <div className="text-slate-300">{APP_VERSION_DATE}</div>
                    <div className="text-slate-500">Son Yedek:</div>
                    <div className="text-slate-300">
                      {lastBackupAt
                        ? `${new Date(lastBackupAt).toLocaleDateString("tr-TR")} ${new Date(lastBackupAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} (${backupAgeDays(lastBackupAt) || 0} gün önce)`
                        : "Hiç yedek alınmadı"}
                    </div>
                    <div className="text-slate-500">Lisans:</div>
                    <div className="text-slate-300">Yeşiltaş ERP Pro</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  💾 Yedekleme
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-400">
                  Tüm verinizi (müşteriler, tamirler, satışlar, envanter, garantiler, finans, tedarikçiler, personel, randevular, görevler) tek bir dosyaya indirin — kayıt/referans amaçlıdır.
                </p>
                <div className="p-3 rounded-lg border border-amber-700/50 bg-amber-900/10 text-sm text-amber-300">
                  💡 JSON dosyasını güvenli bir yerde saklayın. Bu dışa aktarım atomik veritabanı yedeği değildir. Tarayıcıdan geri yükleme güvenlik nedeniyle kapalıdır.
                </div>
                <Button
                  onClick={async () => {
                    setBackupLoading(true)
                    try {
                      // Önce tüm tablolar Supabase'den çekilir. Bir tablo çekilemezse
                      // yedek EKSİK kabul edilir, ne kayıt ne indirme yapılır (bkz. v60).
                      const collected = await collectBackupData()
                      if (!collected.ok || !collected.backup) {
                        showToast(`Yedek alınamadı, şu tablolar okunamadı: ${collected.failedTables.join(", ")}. İnternet bağlantınızı kontrol edip tekrar deneyin.`, "error")
                        return
                      }
                      // SONRA son yedek tarihi kaydedilir, EN SON dosya indirilir: dosya indirme
                      // iPhone'da "Dosyalara Kaydet" ekranını açıp sayfayı arka plana atabiliyor —
                      // bu sırada ağ isteği kesiliyordu ("Load failed"). Sıra bu yüzden önemli.
                      const r = await recordBackup() // son yedek tarihi (hatırlatma şeridi + Sistem Bilgileri için)
                      downloadBackupFile(collected.backup)
                      if (r.ok) {
                        setLastBackupAt(new Date().toISOString())
                        showToast("✅ Yedek indirildi ve kaydedildi.", "success")
                      } else {
                        showToast(`Yedek indirildi, ama son yedek tarihi kaydedilemedi. Hata: ${r.error || "bilinmeyen"}`, "error")
                      }
                    } catch (err) {
                      console.error(err)
                      showToast("Yedek indirilirken bir sorun oluştu.", "error")
                    } finally {
                      setBackupLoading(false)
                    }
                  }}
                  disabled={backupLoading}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  {backupLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                  {backupLoading ? "Hazırlanıyor..." : "Yedeği İndir"}
                </Button>
                {isManager && (
                  <div className="space-y-2 pt-3 border-t border-slate-700">
                    <p className="text-sm text-amber-300">Geri yükleme kapalıdır. Atomik kurtarma ayrı ortamda doğrulanmadan etkinleştirilmeyecektir.</p>
                    <Button variant="outline" disabled className="border-slate-600 text-slate-300">
                      Yedekten Geri Yükle (kapalı)
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="status" className="space-y-4">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  🔌 Supabase Bağlantı Durumu
                </CardTitle>
              </CardHeader>
              <CardContent>
                <SupabaseHealthCheck />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity" className="space-y-4">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  📋 Aktivite Logu
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ActivityLogViewer />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Şifre Değiştir Dialog */}
        <Dialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen}>
          <DialogContent className="sm:max-w-[400px] bg-slate-800 border-slate-700 text-white">
            <DialogHeader>
              <DialogTitle className="text-white text-xl">Şifre Değiştir</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Yeni Şifre</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={passwordData.newPassword}
                    onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})}
                    className="pl-9 pr-10 bg-slate-700 border-slate-600 text-white"
                    placeholder="En az 6 karakter"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Şifre Tekrar</label>
                <Input
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})}
                  className="bg-slate-700 border-slate-600 text-white"
                  placeholder="Yeni şifreyi tekrar girin"
                />
              </div>
              <Button onClick={handleChangePassword} disabled={!passwordData.newPassword || !passwordData.confirmPassword} className="bg-blue-600 hover:bg-blue-700">
                <KeyRound className="mr-2 h-4 w-4" />
                Şifreyi Değiştir
              </Button>
            </div>
          </DialogContent>
        </Dialog>

      </div>
    </div>
  )
}
