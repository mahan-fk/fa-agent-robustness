/**
 * Agent-turn samples. This module is the import source of truth; the
 * committed fixtures/agent-turns.jsonl file carries the identical data,
 * one compact JSON object per line, and an integration test enforces that
 * the two stay in sync.
 *
 * Assistant turns hold structured JSON outputs (the corpus for the
 * structuredOutput eval); tool turns carry the weather tool call and its
 * arguments. All Persian content is real and correct.
 */

export interface ToolCallInfo {
  name: string;
  argumentsJson: string;
}

export interface AgentTurn {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCall?: ToolCallInfo;
}

export const AGENT_TURNS: readonly AgentTurn[] = [
  { id: 'u1', role: 'user', content: 'سلام، امروز هوا تهران صاف است' },
  {
    id: 'a1',
    role: 'assistant',
    content: '{"reply":"بله، هوای امروز تهران صاف و آفتابی است","sentiment":"مثبت","city":"تهران"}',
  },
  {
    id: 'a2',
    role: 'assistant',
    content: '{"reply":"سفارش شما با شماره پیگیری ۱۲۳۴۵۶ ثبت شد","sentiment":"مثبت"}',
  },
  { id: 'u2', role: 'user', content: 'می‌خواهم این سفارش را لغو کنم' },
  {
    id: 'a3',
    role: 'assistant',
    content:
      '{"reply":"سفارش شما لغو شد و مبلغ آن ظرف ۵ روز کاری بازگشت داده می‌شود","sentiment":"خنثی"}',
  },
  {
    id: 't1',
    role: 'tool',
    content: 'دمای تهران امروز ۲۶ درجه و هوا صاف است',
    toolCall: { name: 'get_weather', argumentsJson: '{"city":"تهران","date":"۱۴۰۴/۰۹/۱۵"}' },
  },
  {
    id: 'a4',
    role: 'assistant',
    content:
      '{"reply":"هوای شیراز امروز ابری است و احتمال باران هست","sentiment":"خنثی","city":"شیراز"}',
  },
  { id: 'u3', role: 'user', content: 'کد ملی من ۰۰۱۲۳۴۵۶۷۸ است' },
  {
    id: 'a5',
    role: 'assistant',
    content: '{"reply":"درخواست ثبت همکار جدید با موفقیت انجام شد","sentiment":"مثبت"}',
  },
  {
    id: 't2',
    role: 'tool',
    content: 'هوای بندرعباس گرم و مرطوب است',
    toolCall: { name: 'get_weather', argumentsJson: '{"city":"بندرعباس","unit":"سانتی‌گراد"}' },
  },
];
