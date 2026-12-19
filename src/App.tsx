import React, { useState, useEffect } from 'react';
import { 
  Search, Plus, Trash2, Copy, Printer, FileSpreadsheet, 
  AlertCircle, CheckCircle, ExternalLink, ShieldCheck, 
  MapPin, Phone, User, Calendar, Tag, Key, X, Check, Settings
} from 'lucide-react';

interface HouseAd {
  id: string;
  type: 'شراء' | 'بيع';
  advertiserName: string;
  contactInfo: string;
  regionAndGovernorate: string;
  area: string;
  price: string;
  snippet: string;
  sourceUrl: string;
  publishDate: string;
  manual?: boolean;
}

const STORAGE_KEY = 'real_estate_radar_ads_v1';
const GEMINI_KEY_STORAGE = 'real_estate_radar_gemini_key_v1';

export default function App() {
  const [ads, setAds] = useState<HouseAd[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'شراء' | 'بيع'>('all');
  const [loading, setLoading] = useState(false);
  const [searchTopic, setSearchTopic] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [is429Error, setIs429Error] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // Gemini API Key (BYOK) State
  const [geminiKey, setGeminiKey] = useState('');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [tempKey, setTempKey] = useState('');

  // Manual Add Form State
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualType, setManualType] = useState<'شراء' | 'بيع'>('بيع');
  const [manualAdvertiser, setManualAdvertiser] = useState('');
  const [manualContact, setManualContact] = useState('');
  const [manualRegion, setManualRegion] = useState('');
  const [manualArea, setManualArea] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualSnippet, setManualSnippet] = useState('');
  const [manualUrl, setManualUrl] = useState('');

  // Confirm Clear All Modal
  const [showClearModal, setShowClearModal] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const savedAds = localStorage.getItem(STORAGE_KEY);
      if (savedAds) {
        const parsed = JSON.parse(savedAds);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setAds(parsed);
        }
      }

      const savedKey = localStorage.getItem(GEMINI_KEY_STORAGE);
      if (savedKey) {
        setGeminiKey(savedKey);
        setTempKey(savedKey);
      }
    } catch (e) {
      console.error('Failed to load storage:', e);
    }
  }, []);

  // Save ads to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ads));
    } catch (e) {
      console.error('Failed to save ads:', e);
    }
  }, [ads]);

  // Handle saving Gemini API Key
  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tempKey.trim();
    if (!trimmed) {
      alert('يرجى إدخال مفتاح Gemini صالح.');
      return;
    }
    setGeminiKey(trimmed);
    localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    setShowKeyModal(false);
    setSuccessMsg('تم حفظ مفتاح Gemini API وتفعيله بنجاح.');
    setIs429Error(false);
    setErrorMsg(null);
  };

  // Search Now Action
  const handleSearchNow = async () => {
    if (!geminiKey.trim()) {
      setErrorMsg('يرجى أولاً إدخال مفتاح Gemini الخاص بك عبر زر "إدخال مفتاح Gemini" أعلى الشاشة.');
      setShowKeyModal(true);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setIs429Error(false);
    setSuccessMsg(null);

    try {
      const response = await fetch('/api/search-houses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          query: searchTopic || 'طلبات شراء منازل وعروض بيع منازل في مصر والدول العربية',
          apiKey: geminiKey.trim()
        })
      });

      const data = await response.json();

      if (data.success && Array.isArray(data.ads)) {
        if (data.ads.length === 0) {
          setErrorMsg('تعذر العثور على إعلانات جديدة مطابقة في المصادر العامة حالياً. يرجى المحاولة لاحقاً أو إضافة إعلان يدوياً.');
        } else {
          setAds(prev => {
            const existingUrls = new Set(prev.map(a => a.sourceUrl));
            const newAds = data.ads.filter((a: HouseAd) => !existingUrls.has(a.sourceUrl));
            const combined = [...newAds, ...prev];
            setSuccessMsg(`تم بنجاح رصد وجلب ${newAds.length} إعلان جديد من المصادر العامة بإشراف الأستاذ عطية الهلباوي.`);
            return combined;
          });
        }
      } else {
        const rawErr = data.error;
        let errText = 'حدث خطأ أثناء جلب النتائج.';
        if (typeof rawErr === 'string') {
          errText = rawErr;
        } else if (rawErr && typeof rawErr === 'object') {
          errText = rawErr.message || rawErr.error?.message || JSON.stringify(rawErr);
        } else if (rawErr != null) {
          errText = String(rawErr);
        }
        setErrorMsg(errText);
        if (data.is429 || errText.includes('حصة المفتاح') || errText.includes('429') || errText.includes('RESOURCE_EXHAUSTED')) {
          setIs429Error(true);
        }
      }
    } catch (err: any) {
      console.error('Search error:', err);
      setErrorMsg('تعذر الاتصال بخادم البحث. تأكد من اتصال الإنترنت وحاول مجدداً.');
    } finally {
      setLoading(false);
    }
  };

  // Add Manual Ad
  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSnippet || !manualRegion) {
      alert('يرجى على الأقل إدخال المنطقة ومختصر الإعلان.');
      return;
    }

    const newAd: HouseAd = {
      id: 'manual_' + Date.now(),
      type: manualType,
      advertiserName: manualAdvertiser.trim() || 'معلن يدوي',
      contactInfo: manualContact.trim() || 'غير منشور علناً',
      regionAndGovernorate: manualRegion.trim(),
      area: manualArea.trim() || 'غير معلنة',
      price: manualPrice.trim() || 'غير محدد',
      snippet: manualSnippet.trim(),
      sourceUrl: manualUrl.trim() || window.location.href,
      publishDate: new Date().toISOString().split('T')[0],
      manual: true
    };

    setAds(prev => [newAd, ...prev]);
    setShowManualModal(false);
    setSuccessMsg('تمت إضافة الإعلان يدوياً بنجاح وحفظه في القاعدة المحلية.');
    
    setManualAdvertiser('');
    setManualContact('');
    setManualRegion('');
    setManualArea('');
    setManualPrice('');
    setManualSnippet('');
    setManualUrl('');
  };

  const handleDeleteAd = (id: string) => {
    setAds(prev => prev.filter(ad => ad.id !== id));
  };

  const handleClearAll = () => {
    setAds([]);
    setShowClearModal(false);
    localStorage.removeItem(STORAGE_KEY);
    setSuccessMsg('تم مسح جميع النتائج بنجاح.');
  };

  const handleCopyCard = (ad: HouseAd) => {
    const text = `رادار طلبات المنازل (بإشراف الأستاذ عطية الهلباوي)
نوع الطلب: ${ad.type}
المعلن: ${ad.advertiserName}
التواصل: ${ad.contactInfo}
المنطقة والمحافظة: ${ad.regionAndGovernorate}
المساحة: ${ad.area}
السعر: ${ad.price}
التفاصيل: ${ad.snippet}
المصدر: ${ad.sourceUrl}
التاريخ: ${ad.publishDate}`;

    navigator.clipboard.writeText(text);
    setCopiedId(ad.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyAll = () => {
    const allText = filteredAds.map((ad, i) => `--- إعلان رقم ${i + 1} ---
نوع الطلب: ${ad.type}
المعلن: ${ad.advertiserName}
التواصل: ${ad.contactInfo}
المنطقة: ${ad.regionAndGovernorate}
المساحة: ${ad.area}
السعر: ${ad.price}
التفاصيل: ${ad.snippet}
المصدر: ${ad.sourceUrl}
التاريخ: ${ad.publishDate}`).join('\n\n');

    navigator.clipboard.writeText(allText);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleExportCSV = () => {
    if (filteredAds.length === 0) {
      alert('لا توجد نتائج للتصدير.');
      return;
    }

    const headers = ['نوع الطلب', 'اسم المعلن', 'بيانات الاتصال', 'المنطقة والمحافظة', 'المساحة', 'السعر', 'التفاصيل', 'رابط المصدر', 'تاريخ النشر'];
    const rows = filteredAds.map(ad => [
      ad.type,
      `"${ad.advertiserName.replace(/"/g, '""')}"`,
      `"${ad.contactInfo.replace(/"/g, '""')}"`,
      `"${ad.regionAndGovernorate.replace(/"/g, '""')}"`,
      `"${ad.area.replace(/"/g, '""')}"`,
      `"${ad.price.replace(/"/g, '""')}"`,
      `"${ad.snippet.replace(/"/g, '""')}"`,
      `"${ad.sourceUrl}"`,
      ad.publishDate
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `رادار_طلبات_المنازل_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredAds = ads.filter(ad => {
    const matchesType = filterType === 'all' || ad.type === filterType;
    if (!matchesType) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      ad.regionAndGovernorate.toLowerCase().includes(q) ||
      ad.advertiserName.toLowerCase().includes(q) ||
      ad.snippet.toLowerCase().includes(q) ||
      ad.price.toLowerCase().includes(q) ||
      ad.type.toLowerCase().includes(q) ||
      ad.contactInfo.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#1a0e0b] text-[#F5E5BD] font-cairo flex flex-col selection:bg-[#D4AF37]/30 selection:text-[#E7C779]">
      
      {/* Royal Header */}
      <header className="bg-[#2B1914] border-b border-[#D4AF37]/40 shadow-2xl sticky top-0 z-40 px-4 py-4">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-center sm:text-right">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#8c701e] flex items-center justify-center text-[#2B1914] font-bold text-2xl shadow-lg border border-[#E7C779] shrink-0">
              ⚖️
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold font-amiri text-[#F5E5BD] leading-tight">
                رادار طلبات وعروض المنازل
              </h1>
              <p className="text-xs text-[#D4AF37]">
                إشراف: <span className="text-[#F5E5BD] font-semibold">الأستاذ عطية الهلباوي</span> (المنصة الملكية الذكية)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            {/* BYOK Button */}
            <button
              onClick={() => setShowKeyModal(true)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer ${
                geminiKey 
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50 hover:bg-emerald-900' 
                  : 'bg-[#3A241B] text-[#D4AF37] border-[#D4AF37]/60 hover:bg-[#D4AF37] hover:text-[#2B1914]'
              }`}
            >
              <Key className="w-4 h-4" />
              {geminiKey ? 'مفتاح API مفعل ✓' : 'إدخال مفتاح Gemini'}
            </button>

            <button
              onClick={() => setShowManualModal(true)}
              className="px-3.5 py-2 rounded-xl bg-[#3A241B] hover:bg-[#D4AF37] text-[#D4AF37] hover:text-[#2B1914] border border-[#D4AF37]/50 text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" /> إضافة إعلان يدوياً
            </button>
            <button
              onClick={handleCopyAll}
              disabled={filteredAds.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#3A241B] hover:bg-[#D4AF37] text-[#F5E5BD] hover:text-[#2B1914] border border-[#D4AF37]/40 text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              {copiedAll ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />} نسخ الكل
            </button>
            <button
              onClick={handleExportCSV}
              disabled={filteredAds.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#3A241B] hover:bg-[#D4AF37] text-[#F5E5BD] hover:text-[#2B1914] border border-[#D4AF37]/40 text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> تصدير CSV
            </button>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-[#3A241B] hover:bg-[#D4AF37] text-[#F5E5BD] hover:text-[#2B1914] border border-[#D4AF37]/40 text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> طباعة
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">

        {/* Supervisor Note Banner */}
        <div className="bg-[#2B1914]/80 border border-[#D4AF37]/30 rounded-2xl p-4 shadow-lg flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#F5E5BD]/90 leading-relaxed">
            <span className="font-bold text-[#D4AF37] block mb-1">تعليمات الأستاذ عطية الهلباوي للصدق والأمان:</span>
            البحث يتم حصراً في المصادر العامة المسموح دخولها على شبكة الويب ووسائل التواصل باستخدام مفتاحك الشخصي (BYOK). ممنوع منعاً باتاً فبركة أي أسماء أو أرقام هواتف أو روابط وهمية. كل نتيجة تتضمن رابط مصدر حقيقي للتأكد.
          </div>
        </div>

        {/* Big Search Section */}
        <div className="bg-gradient-to-br from-[#2B1914] to-[#24140f] border-2 border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl text-center space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold font-amiri text-[#D4AF37]">
              ابحث عن طلبات شراء وعروض بيع المنازل فوراً
            </h2>
            <p className="text-xs text-[#F5E5BD]/70">
              اضغط على الزر أدناه ليقوم النظام بالبحث الذكي وجلب أحدث الإعلانات الحقيقية المتاحة علناً
            </p>
          </div>

          <div className="max-w-md mx-auto flex gap-2">
            <input
              type="text"
              value={searchTopic}
              onChange={(e) => setSearchTopic(e.target.value)}
              placeholder="اكتب كلمة مفتاحية اختيارية (مثال: القاهرة، المعادي، منزل للبيع)..."
              className="flex-1 bg-[#1a0e0b] border border-[#D4AF37]/40 rounded-2xl px-4 py-3 text-sm text-[#F5E5BD] placeholder-[#F5E5BD]/40 focus:outline-none focus:border-[#D4AF37] shadow-inner"
            />
          </div>

          <div>
            <button
              onClick={handleSearchNow}
              disabled={loading}
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#E7C779] hover:from-[#E7C779] hover:to-[#D4AF37] text-[#2B1914] font-bold text-base sm:text-lg shadow-xl border border-[#F5E5BD] transition transform active:scale-95 disabled:opacity-60 cursor-pointer flex items-center justify-center gap-3 mx-auto"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-[#2B1914] border-t-transparent rounded-full animate-spin" />
                  جاري البحث والتحقق من المصادر العامة...
                </>
              ) : (
                <>
                  <Search className="w-5 h-5" /> ابحث الآن (بحث حي من الويب)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Success / Error Banners */}
        {successMsg && (
          <div className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 p-3.5 rounded-xl text-xs sm:text-sm flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-950/80 border border-rose-500/40 text-rose-200 p-4 rounded-2xl text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
              <span>{is429Error ? 'حصة المفتاح انتهت مؤقتاً، انتظر أو أدخل مفتاحاً آخر' : errorMsg}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {is429Error && (
                <button
                  onClick={() => setShowKeyModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition shadow cursor-pointer flex items-center gap-1"
                >
                  <Key className="w-3.5 h-3.5" /> إدخال مفتاح جديد
                </button>
              )}
              <button onClick={() => setErrorMsg(null)} className="text-rose-200 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Smart Filtering and Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#2B1914]/60 p-3.5 rounded-2xl border border-[#D4AF37]/20">
          <div className="w-full sm:w-64 relative">
            <Search className="absolute right-3.5 top-3 w-4 h-4 text-[#D4AF37]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث ذكي فوري في النتائج..."
              className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl pr-10 pl-3 py-2 text-xs text-[#F5E5BD] placeholder-[#F5E5BD]/40 focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1 bg-[#1a0e0b] p-1 rounded-xl border border-[#D4AF37]/30 text-xs">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1 rounded-lg transition ${filterType === 'all' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
              >
                الكل ({ads.length})
              </button>
              <button
                onClick={() => setFilterType('بيع')}
                className={`px-3 py-1 rounded-lg transition ${filterType === 'بيع' ? 'bg-emerald-600 text-white font-bold' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
              >
                عروض البيع
              </button>
              <button
                onClick={() => setFilterType('شراء')}
                className={`px-3 py-1 rounded-lg transition ${filterType === 'شراء' ? 'bg-amber-600 text-white font-bold' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
              >
                طلبات الشراء
              </button>
            </div>

            {ads.length > 0 && (
              <button
                onClick={() => setShowClearModal(true)}
                className="px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-500/40 text-xs transition flex items-center gap-1 cursor-pointer"
                title="مسح جميع النتائج"
              >
                <Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">مسح الكل</span>
              </button>
            )}
          </div>
        </div>

        {/* Results Cards List */}
        <div className="space-y-4">
          {filteredAds.length === 0 ? (
            <div className="bg-[#2B1914]/40 border border-[#D4AF37]/20 rounded-3xl p-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#3A241B] flex items-center justify-center text-[#D4AF37] text-2xl mx-auto border border-[#D4AF37]/30">
                📭
              </div>
              <h3 className="text-base font-bold text-[#F5E5BD]">لا توجد نتائج مطابقة حالياً</h3>
              <p className="text-xs text-[#F5E5BD]/60 max-w-md mx-auto">
                 تأكد من إدخال مفتاح Gemini الخاص بك ثم اضغط على زر <span className="text-[#D4AF37] font-semibold">"ابحث الآن"</span> للبحث في شبكة الويب عن أحدث طلبات وعروض المنازل.
              </p>
            </div>
          ) : (
            filteredAds.map((ad) => (
              <div 
                key={ad.id} 
                className="bg-[#24140f] border border-[#D4AF37]/30 hover:border-[#D4AF37] rounded-2xl p-5 shadow-lg transition space-y-3 relative group"
              >
                {/* Top Row: Type Badge & Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      ad.type === 'شراء' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}>
                      {ad.type === 'شراء' ? '📥 طلب شراء منزل' : '📤 عرض بيع منزل'}
                    </span>
                    {ad.manual && (
                      <span className="text-[10px] bg-[#3A241B] text-[#D4AF37] px-2 py-0.5 rounded border border-[#D4AF37]/30">
                        إضافة يدوية
                      </span>
                    )}
                    <span className="text-xs text-[#F5E5BD]/50 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {ad.publishDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleCopyCard(ad)}
                      className="p-2 rounded-lg bg-[#3A241B] hover:bg-[#D4AF37] text-[#D4AF37] hover:text-[#2B1914] border border-[#D4AF37]/30 text-xs transition flex items-center gap-1 cursor-pointer"
                      title="نسخ بيانات البطاقة"
                    >
                      {copiedId === ad.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline text-[11px]">نسخ</span>
                    </button>
                    <button
                      onClick={() => handleDeleteAd(ad.id)}
                      className="p-2 rounded-lg bg-rose-950/40 hover:bg-rose-900 text-rose-300 border border-rose-500/30 text-xs transition cursor-pointer"
                      title="حذف هذه النتيجة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs bg-[#1a0e0b]/60 p-3.5 rounded-xl border border-[#D4AF37]/10">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <div>
                      <span className="text-[#F5E5BD]/60 block text-[10px]">اسم المعلن</span>
                      <span className="font-semibold text-[#F5E5BD]">{ad.advertiserName}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <div>
                      <span className="text-[#F5E5BD]/60 block text-[10px]">بيانات الاتصال العلنية</span>
                      <span className="font-semibold text-emerald-300 dir-ltr">{ad.contactInfo}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <div>
                      <span className="text-[#F5E5BD]/60 block text-[10px]">المنطقة والمحافظة</span>
                      <span className="font-semibold text-[#F5E5BD]">{ad.regionAndGovernorate}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <div>
                      <span className="text-[#F5E5BD]/60 block text-[10px]">المساحة</span>
                      <span className="font-semibold text-[#F5E5BD]">{ad.area}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[#D4AF37] font-bold text-sm shrink-0">💰</span>
                    <div>
                      <span className="text-[#F5E5BD]/60 block text-[10px]">السعر</span>
                      <span className="font-semibold text-[#E7C779]">{ad.price}</span>
                    </div>
                  </div>
                </div>

                {/* Snippet Text */}
                <p className="text-xs sm:text-sm text-[#F5E5BD]/90 leading-relaxed bg-[#2B1914]/40 p-3 rounded-xl border border-[#D4AF37]/20">
                  {ad.snippet}
                </p>

                {/* Source Link */}
                <div className="flex items-center justify-between text-xs pt-1 border-t border-[#D4AF37]/10">
                  <a
                    href={ad.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#D4AF37] hover:text-[#E7C779] underline flex items-center gap-1 font-semibold truncate max-w-[80%]"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ad.sourceUrl}</span>
                  </a>
                  <span className="text-[10px] text-[#F5E5BD]/40">مصدراً حقيقياً معتمداً</span>
                </div>

              </div>
            ))
          )}
        </div>

      </main>

      {/* Footer */}
      <footer className="bg-[#2B1914] border-t border-[#D4AF37]/30 py-4 px-4 text-center text-xs text-[#F5E5BD]/70 mt-auto">
        <p>رادار طلبات وعروض المنازل — المنصة الملكية الذكية بإشراف الأستاذ عطية الهلباوي © 2026</p>
      </footer>

      {/* Gemini API Key Modal (BYOK) */}
      {showKeyModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-3">
              <h3 className="text-lg font-bold font-amiri text-[#D4AF37] flex items-center gap-2">
                <Key className="w-5 h-5" /> إدخال مفتاح Gemini API
              </h3>
              <button onClick={() => setShowKeyModal(false)} className="text-[#F5E5BD]/60 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveApiKey} className="space-y-4 text-xs">
              <p className="text-[#F5E5BD]/80 leading-relaxed">
                أدخل مفتاح Google Gemini API الخاص بك. سيتم حفظ المفتاح محلياً في متصفحك واستخدامه في جميع طلبات البحث الحية.
              </p>

              <div>
                <input
                  type="password"
                  required
                  value={tempKey}
                  onChange={e => setTempKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full bg-[#1a0e0b] border border-[#D4AF37]/40 rounded-xl px-4 py-3 text-sm text-[#F5E5BD] placeholder-[#F5E5BD]/30 focus:outline-none focus:border-[#D4AF37] dir-ltr text-right"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#D4AF37]/20">
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#3A241B] text-[#F5E5BD] hover:bg-[#2B1914] transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E7C779] text-[#2B1914] font-bold transition cursor-pointer"
                >
                  حفظ وتفعيل المفتاح
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Add Modal */}
      {showManualModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-3">
              <h3 className="text-lg font-bold font-amiri text-[#D4AF37]">إضافة إعلان منزل يدوياً</h3>
              <button onClick={() => setShowManualModal(false)} className="text-[#F5E5BD]/60 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddManual} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">نوع الإعلان:</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="manualType"
                      checked={manualType === 'بيع'}
                      onChange={() => setManualType('بيع')}
                      className="accent-[#D4AF37]"
                    />
                    عرض بيع منزل
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="manualType"
                      checked={manualType === 'شراء'}
                      onChange={() => setManualType('شراء')}
                      className="accent-[#D4AF37]"
                    />
                    طلب شراء منزل
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">اسم المعلن / الجهة:</label>
                  <input
                    type="text"
                    value={manualAdvertiser}
                    onChange={e => setManualAdvertiser(e.target.value)}
                    placeholder="مثال: أحمد محمد"
                    className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">بيانات الاتصال (هاتف / واتساب):</label>
                  <input
                    type="text"
                    value={manualContact}
                    onChange={e => setManualContact(e.target.value)}
                    placeholder="مثال: 01012345678"
                    className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37] dir-ltr text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">المنطقة والمحافظة *:</label>
                  <input
                    type="text"
                    required
                    value={manualRegion}
                    onChange={e => setManualRegion(e.target.value)}
                    placeholder="مثال: التجمع الخامس، القاهرة"
                    className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">المساحة:</label>
                  <input
                    type="text"
                    value={manualArea}
                    onChange={e => setManualArea(e.target.value)}
                    placeholder="مثال: 200 متر"
                    className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">السعر:</label>
                  <input
                    type="text"
                    value={manualPrice}
                    onChange={e => setManualPrice(e.target.value)}
                    placeholder="مثال: 3 مليون ج.م"
                    className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">مختصر نص الإعلان *:</label>
                <textarea
                  required
                  rows={3}
                  value={manualSnippet}
                  onChange={e => setManualSnippet(e.target.value)}
                  placeholder="اكتب تفاصيل الإعلان هنا..."
                  className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[#F5E5BD]/80 mb-1 font-semibold">رابط المصدر (إن وُجد):</label>
                <input
                  type="url"
                  value={manualUrl}
                  onChange={e => setManualUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-[#1a0e0b] border border-[#D4AF37]/30 rounded-xl px-3 py-2 text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37] dir-ltr text-right"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#D4AF37]/20">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#3A241B] text-[#F5E5BD] hover:bg-[#2B1914] transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E7C779] text-[#2B1914] font-bold transition cursor-pointer"
                >
                  حفظ وإضافة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-rose-500 rounded-3xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-950/80 text-rose-400 flex items-center justify-center mx-auto text-xl border border-rose-500/40">
              ⚠️
            </div>
            <h3 className="text-base font-bold text-[#F5E5BD]">تأكيد مسح جميع النتائج</h3>
            <p className="text-xs text-[#F5E5BD]/70">
              هل أنت متأكد من رغبتك في حذف جميع الإعلانات المحفوظة؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                onClick={() => setShowClearModal(false)}
                className="px-4 py-2 rounded-xl bg-[#3A241B] text-[#F5E5BD] hover:bg-[#2B1914] text-xs transition cursor-pointer"
              >
                تراجع
              </button>
              <button
                onClick={handleClearAll}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
              >
                نعم، مسح الكل
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
