/**
 * The weather tool: its schema (used as the schema corpus for token tax)
 * and eight clean tool-argument calls (the corpus for the toolArgMatch
 * eval). All Persian text is real and correct, with canonical ZWNJ forms.
 */

export interface ToolParameter {
  name: string;
  type: 'string';
  description: string;
  required: boolean;
}

export interface ToolSchema {
  name: string;
  description: string;
  parameters: ToolParameter[];
}

export const WEATHER_TOOL: ToolSchema = {
  name: 'get_weather',
  description: 'وضعیت هوای فعلی و پیش‌بینی دما را برای شهرهای ایران برمی‌گرداند',
  parameters: [
    { name: 'city', type: 'string', description: 'نام شهر، مثلا تهران یا شیراز', required: true },
    { name: 'date', type: 'string', description: 'تاریخ شمسی به شکل ۱۴۰۴/۰۹/۱۵', required: false },
    {
      name: 'unit',
      type: 'string',
      description: 'واحد دما که پیش‌فرض آن سانتی‌گراد است',
      required: false,
    },
  ],
};

export interface WeatherArguments {
  city: string;
  date?: string;
  unit?: string;
}

export const TOOL_CALLS: readonly WeatherArguments[] = [
  { city: 'تهران', date: '۱۴۰۴/۰۹/۱۵' },
  { city: 'شیراز', date: '۱۴۰۴/۰۹/۱۶', unit: 'سانتی‌گراد' },
  { city: 'مشهد' },
  { city: 'تبریز', date: '۱۴۰۴/۰۹/۲۰' },
  { city: 'بندرعباس', unit: 'سانتی‌گراد' },
  { city: 'رشت', date: '۱۴۰۴/۰۹/۱۸' },
  { city: 'اصفهان' },
  { city: 'کرج', unit: 'سانتی‌گراد' },
];
