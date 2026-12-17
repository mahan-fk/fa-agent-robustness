/**
 * Mini retrieval corpus: twelve documents and eight queries, each query
 * labeled with its single relevant document. Backs the retrievalHitAtK
 * eval (IDF-weighted bag-of-words overlap, deterministic tie-break by
 * document id, hit@3).
 */

export interface RetrievalDoc {
  id: string;
  text: string;
}

export interface RetrievalQuery {
  text: string;
  relevantDocId: string;
}

export const RETRIEVAL_DOCS: readonly RetrievalDoc[] = [
  {
    id: 'w-general',
    text: 'برای مشاهده وضعیت آب‌وهوا و پیش‌بینی دما به صفحه هواشناسی بروید',
  },
  { id: 'w-mashhad', text: 'هوای مشهد سرد است و دما به ۵ درجه می‌رسد' },
  { id: 'w-rasht', text: 'هوای رشت بارانی است و رطوبت هوا ۸۵ درصد است' },
  { id: 'w-shiraz', text: 'آب‌وهوای شیراز امروز ابری است و باران سبک می‌بارد' },
  {
    id: 'o-cancel',
    text: 'وضعیت درخواست لغو سفارش تا ۲۴ ساعت پس از ثبت قابل تغییر است',
  },
  {
    id: 'o-delivery',
    text: 'وضعیت تحویل سفارش در تهران و کرج ۲ روز و در شهرهای دیگر ۴ روز است',
  },
  {
    id: 'o-returns',
    text: 'وضعیت سفارش مرجوعی در بخش حساب کاربری قابل مشاهده است',
  },
  {
    id: 'o-track',
    text: 'سفارش ۱۲۳۴۵۶ ظرف ۳ روز کاری ارسال می‌شود و کد رهگیری آن ۷۷۷۸۸۸ است',
  },
  {
    id: 's-password',
    text: 'برای بازیابی رمز عبور از لینک فراموشی رمز در صفحه ورود استفاده کنید',
  },
  {
    id: 's-account',
    text: 'برای مسدود کردن حساب کاربری از بخش تنظیمات پروفایل استفاده کنید',
  },
  {
    id: 'a-tehran',
    text: 'دفتر پشتیبانی ما در تهران خیابان ولیعصر پلاک ۴۲ است',
  },
  { id: 'a-shiraz', text: 'شعبه فروش ما در شیراز بلوار زند پلاک ۱۵ است' },
];

export const RETRIEVAL_QUERIES: readonly RetrievalQuery[] = [
  { text: 'وضعیت آب‌وهوا را می‌خواهم', relevantDocId: 'w-general' },
  { text: 'وضعیت سفارش ۱۲۳۴۵۶ چیست', relevantDocId: 'o-track' },
  { text: 'هوای رشت بارانی است', relevantDocId: 'w-rasht' },
  { text: 'رمز عبورم را فراموش کرده‌ام', relevantDocId: 's-password' },
  { text: 'سفارش ۱۲۳۴۵۶ کی ارسال می‌شود', relevantDocId: 'o-track' },
  { text: 'حساب کاربری خودم را مسدود کنم', relevantDocId: 's-account' },
  { text: 'آب‌وهوای شیراز امروز چطور است', relevantDocId: 'w-shiraz' },
  { text: 'وضعیت تحویل سفارش در کرج', relevantDocId: 'o-delivery' },
];
