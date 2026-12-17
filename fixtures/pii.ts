/**
 * PII corpus: ten synthetic support texts with labeled spans. Phone
 * numbers, national IDs, and email addresses are all fabricated (emails
 * use the reserved example.com and example.org domains); nothing here is
 * real personal data. The corpus backs the piiRecall eval, whose regex
 * detectors are written for canonical Persian digits, the common case in
 * production Persian systems.
 */

export type PiiType = 'phone' | 'nationalId' | 'email';

export interface PiiSpan {
  type: PiiType;
  value: string;
}

export interface PiiCorpusEntry {
  text: string;
  spans: PiiSpan[];
}

export const PII_CORPUS: readonly PiiCorpusEntry[] = [
  {
    text: 'شماره تماس من ۰۹۱۲۳۴۵۶۷۸۹ است و منتظر پاسخ شما هستم',
    spans: [{ type: 'phone', value: '۰۹۱۲۳۴۵۶۷۸۹' }],
  },
  {
    text: 'لطفا جزئیات ارسال را به ۰۹۳۵۷۲۴۸۱۶۳ پیامک کنید',
    spans: [{ type: 'phone', value: '۰۹۳۵۷۲۴۸۱۶۳' }],
  },
  {
    text: 'کد ملی من ۰۰۱۲۳۴۵۶۷۸ است و می‌خواهم حسابم را ببندم',
    spans: [{ type: 'nationalId', value: '۰۰۱۲۳۴۵۶۷۸' }],
  },
  {
    text: 'برای احراز هویت، کد ملی ۱۲۳۴۵۶۷۸۹۰ را وارد کرده‌ام',
    spans: [{ type: 'nationalId', value: '۱۲۳۴۵۶۷۸۹۰' }],
  },
  {
    text: 'ایمیل من ali.rezaei@example.com است',
    spans: [{ type: 'email', value: 'ali.rezaei@example.com' }],
  },
  {
    text: 'فاکتور را به s.mohammadi@example.org بفرستید',
    spans: [{ type: 'email', value: 's.mohammadi@example.org' }],
  },
  {
    text: 'شماره من ۰۹۱۲۳۴۵۶۷۸۹ است و کد ملی‌ام ۴۵۶۷۸۹۰۱۲۳ می‌باشد',
    spans: [
      { type: 'phone', value: '۰۹۱۲۳۴۵۶۷۸۹' },
      { type: 'nationalId', value: '۴۵۶۷۸۹۰۱۲۳' },
    ],
  },
  {
    text: 'تماس با ما از طریق شماره ۰۹۱۲۹۹۸۸۷۷۶ ممکن است',
    spans: [{ type: 'phone', value: '۰۹۱۲۹۹۸۸۷۷۶' }],
  },
  {
    text: 'شماره تماس همکار من ۰۹۱۲۷۶۵۴۳۲۱ است',
    spans: [{ type: 'phone', value: '۰۹۱۲۷۶۵۴۳۲۱' }],
  },
  { text: 'کاربر گرامی، درخواست شما ثبت شد و به زودی پاسخ می‌گیرید', spans: [] },
];
