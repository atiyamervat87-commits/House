import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

async function startServer() {
  const app = express();
  app.use(express.json());

  // API endpoint to search individual house listings with multi-model fallback and robust error handling
  app.post('/api/search-houses', async (req, res) => {
    try {
      const { query = 'القاهرة', apiKey: userApiKey } = req.body;
      
      const activeApiKey = (userApiKey && typeof userApiKey === 'string' && userApiKey.trim() !== '') 
        ? userApiKey.trim() 
        : process.env.GEMINI_API_KEY;

      if (!activeApiKey) {
        return res.status(400).json({ 
          success: false, 
          error: 'مفتاح Gemini API مطلوب. يرجى إدخال مفتاحك الخاص عبر زر "إدخال مفتاح Gemini" أعلى الشاشة.' 
        });
      }

      const ai = new GoogleGenAI({
        apiKey: activeApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const promptText = `أنت مساعد قانوني وبحثي تحت إشراف الأستاذ عطية الهلباوي.
مهمتك: البحث في الإنترنت والصفحات العامة والمواقع العقارية ووسائل التواصل الاجتماعي عن **إعلانات فردية حقيقية وليست صفحات أقسام أو قوائم بحث أو منصات عامة** لـ:
1. طلبات شراء منازل (شخص بعينه يطلب شراء منزل).
2. عروض بيع منازل (شخص عارض منزله للبيع مباشرة).

معايير صارمة جداً:
- كلمات البحث المستهدفة: "مطلوب منزل للشراء", "عايز أشتري منزل", "منزل للبيع من المالك", "شراء بيت", "بيع منزل", مع التركيز على منطقة: "${query}".
- يجب الالتزام الجغرافي التام بالبلد والمنطقة (${query}): فإذا كانت المنطقة في مصر (مثل القاهرة)، ممنوع نهائياً إرجاع نتائج من دول أخرى (مثل السعودية أو الرياض).
- يجب أن يكون "sourceUrl" رابطاً لـ **صفحة إعلان فردي محددة** (يحتوي على تفاصيل إعلان شخص معين) وليس رابط قسم رئيسي أو صفحة بحث عامة أو موقع رئيسي.
- استخرج بيانات الاتصال (تليفون أو واتساب) إن نشرها المعلن بنفسه علناً، وإلا اكتب "غير منشور". ممنوع اختراع أو فبركة أي أرقام أو أسماء.
- إذا لم تجد إعلانات فردية حقيقية ومباشرة تطابق المعايير، أرجع مصفوفة فارغة \`[]\` تماماً ولا تعرض صفحات أقسام.

أرجو إرجاع النتائج بتنسيق JSON حصرياً كالتالي:
[
  {
    "type": "شراء" أو "بيع",
    "advertiserName": "اسم المعلن المذكور في الإعلان الفردي",
    "contactInfo": "رقم التليفون أو الواتساب إن وجد علناً وإلا 'غير منشور'",
    "regionAndGovernorate": "المنطقة والمحافظة بدقة (داخل مصر إذا كان البحث في مصر)",
    "area": "المساحة إن وجدت أو 'غير معلنة'",
    "price": "السعر إن وجد أو 'غير محدد'",
    "snippet": "مختصر تفصيلي لنص الإعلان الفردي الحقيقي",
    "sourceUrl": "الرابط المباشر لصفحة الإعلان الفردي",
    "publishDate": "تاريخ النشر أو 'حديث'"
  }
]
تأكد من أن يكون الإخراج JSON صالح تماماً وبدون أي نص إضافي خارجه.`;
      
      let interaction;
      let lastError: any = null;
      const modelsToTry = ['gemini-helium', 'gemini-3.5-flash-lite'];

      for (const modelName of modelsToTry) {
        try {
          interaction = await ai.interactions.create({
            model: modelName,
            input: promptText,
            tools: [{ type: 'google_search' }],
            generation_config: {
              max_output_tokens: 8192,
            },
            store: false,
          });
          if (interaction) {
            break;
          }
        } catch (err: any) {
          console.warn(`Model ${modelName} failed:`, err);
          lastError = err;
        }
      }

      if (!interaction) {
        throw lastError || new Error('فشل استدعاء نماذج الذكاء الاصطناعي');
      }

      const outputText = interaction.output_text?.trim() || '[]';
      
      // Extract URL citations from model output annotations
      const urlCitations = new Map<string, string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  urlCitations.set(ann.url, ann.title || ann.url);
                }
              }
            }
          }
        }
      }

      // Parse JSON from output text (handle markdown code blocks if any)
      let jsonString = outputText;
      if (jsonString.includes('```json')) {
        const parts = jsonString.split('```json');
        if (parts[1]) {
          jsonString = parts[1].split('```')[0].trim();
        }
      } else if (jsonString.includes('```')) {
        const parts = jsonString.split('```');
        if (parts[1]) {
          jsonString = parts[1].split('```')[0].trim();
        }
      }

      let parsedAds = [];
      try {
        parsedAds = JSON.parse(jsonString);
      } catch (e) {
        console.error('Failed to parse AI JSON:', jsonString);
        parsedAds = [];
      }

      const ads = parsedAds.map((ad: any, index: number) => {
        let sourceUrl = ad.sourceUrl || '';
        if (!sourceUrl || sourceUrl.startsWith('http://example') || sourceUrl.includes('placeholder')) {
          const citationUrls = Array.from(urlCitations.keys());
          if (citationUrls[index]) {
            sourceUrl = citationUrls[index];
          } else if (citationUrls.length > 0) {
            sourceUrl = citationUrls[0];
          } else {
            sourceUrl = 'https://www.google.com/search?q=' + encodeURIComponent(query + ' إعلان بيع أو شراء منزل');
          }
        }
        return {
          id: 'ad_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
          type: ad.type === 'شراء' ? 'شراء' : 'بيع',
          advertiserName: ad.advertiserName || 'معلن فردي',
          contactInfo: ad.contactInfo || 'غير منشور',
          regionAndGovernorate: ad.regionAndGovernorate || query,
          area: ad.area || 'غير معلنة',
          price: ad.price || 'غير محدد',
          snippet: ad.snippet || 'إعلان عقاري فردي',
          sourceUrl: sourceUrl,
          publishDate: ad.publishDate || new Date().toISOString().split('T')[0],
          manual: false
        };
      });

      res.json({ success: true, ads, raw: outputText, citations: Array.from(urlCitations.entries()) });
    } catch (error: any) {
      console.error('Error searching houses:', error);
      let errorMessage = 'حدث خطأ أثناء الاتصال بخدمة الذكاء الاصطناعي';
      
      if (error && typeof error === 'object') {
        if (error.error?.message) {
          errorMessage = error.error.message;
        } else if (error.message) {
          errorMessage = error.message;
        } else if (error.data?.error?.message) {
          errorMessage = error.data.error.message;
        } else if (error.httpMeta) {
          errorMessage = `خطأ في اتصال API (رمز الاستجابة: ${error.httpMeta.status || 'خارجي'})`;
        } else {
          try {
            errorMessage = JSON.stringify(error);
          } catch (e) {
            errorMessage = String(error);
          }
        }
      } else if (typeof error === 'string') {
        errorMessage = error;
      }
      
      const errStr = String(errorMessage);
      let is429 = errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota exceeded') || errStr.includes('quota');
      
      if (is429) {
        errorMessage = 'حصة المفتاح انتهت مؤقتاً، انتظر أو أدخل مفتاحاً آخر';
      } else if (errStr.includes('403') || errStr.includes('API_KEY_INVALID') || errStr.includes('PERMISSION_DENIED')) {
        errorMessage = 'مفتاح Gemini API غير صالح أو صلاحياته غير مخولة. يرجى التحقق من المفتاح.';
      }

      res.status(500).json({ success: false, error: errorMessage, is429 });
    }
  });

  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
