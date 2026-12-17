import { describe, expect, test } from 'bun:test';
import { PERTURBATIONS } from '../../src/core/perturb';
import type { Perturbation, PerturbationId } from '../../src/core/types';

function byId(id: PerturbationId): Perturbation {
  const found = PERTURBATIONS.find((p) => p.id === id);
  if (!found) {
    throw new Error(`missing perturbation: ${id}`);
  }
  return found;
}

describe('perturbation registry', () => {
  test('has the eight specified perturbations in catalogue order', () => {
    expect(PERTURBATIONS.map((p) => p.id)).toEqual([
      'zwnj-remove',
      'zwnj-insert',
      'yeh-arabic-to-persian',
      'kaf-arabic-to-persian',
      'digits-persian-to-arabic-indic',
      'digits-to-latin',
      'bidi-insert',
      'tatweel-insert',
    ]);
  });

  test('ids are unique and labels are non-empty', () => {
    const ids = new Set(PERTURBATIONS.map((p) => p.id));
    expect(ids.size).toBe(8);
    for (const p of PERTURBATIONS) {
      expect(p.label.length).toBeGreaterThan(0);
    }
  });
});

describe('zwnj-remove', () => {
  test('strips ZWNJ from compounds', () => {
    expect(byId('zwnj-remove').apply('می\u200Cخواهم')).toBe('میخواهم');
  });

  test('leaves ZWNJ-free text unchanged', () => {
    expect(byId('zwnj-remove').apply('سلام دنیا')).toBe('سلام دنیا');
  });
});

describe('zwnj-insert', () => {
  test('splits closed ham-kar compounds with ZWNJ', () => {
    expect(byId('zwnj-insert').apply('همکار جدید')).toBe('هم\u200Cکار جدید');
  });

  test('leaves canonical ZWNJ compounds untouched', () => {
    const text = 'می\u200Cخواهم این سفارش را لغو کنم';
    expect(byId('zwnj-insert').apply(text)).toBe(text);
  });

  test('attaches ha suffix with ZWNJ', () => {
    expect(byId('zwnj-insert').apply('سفارشها')).toBe('سفارش\u200Cها');
  });

  test('attaches tarin suffix with ZWNJ', () => {
    expect(byId('zwnj-insert').apply('بزرگترین')).toBe('بزرگ\u200Cترین');
  });
});

describe('yeh-arabic-to-persian', () => {
  test('maps Arabic yeh U+064A to Persian yeh U+06CC', () => {
    expect(byId('yeh-arabic-to-persian').apply('ولي')).toBe('ولی');
    expect('ولي'.charCodeAt(2)).toBe(0x064a);
  });

  test('leaves Persian yeh untouched', () => {
    expect(byId('yeh-arabic-to-persian').apply('ولی')).toBe('ولی');
  });
});

describe('kaf-arabic-to-persian', () => {
  test('maps Arabic kaf U+0643 to Persian kaf U+06A9', () => {
    expect(byId('kaf-arabic-to-persian').apply('كتاب')).toBe('کتاب');
  });
});

describe('digits-persian-to-arabic-indic', () => {
  test('maps Persian digits to Arabic-Indic digits', () => {
    expect(byId('digits-persian-to-arabic-indic').apply('۰۹۱۲')).toBe('٠٩١٢');
  });

  test('leaves Latin digits unchanged', () => {
    expect(byId('digits-persian-to-arabic-indic').apply('0912')).toBe('0912');
  });
});

describe('digits-to-latin', () => {
  test('maps Persian digits to Latin', () => {
    expect(byId('digits-to-latin').apply('۰۹۱۲۳۴۵۶۷۸۹')).toBe('09123456789');
  });

  test('maps Arabic-Indic digits to Latin', () => {
    expect(byId('digits-to-latin').apply('٠٩١٢')).toBe('0912');
  });

  test('leaves pure ASCII unchanged', () => {
    expect(byId('digits-to-latin').apply('hello world 123')).toBe('hello world 123');
  });
});

describe('bidi-insert', () => {
  test('wraps a Persian letter run with RLM and LRM', () => {
    expect(byId('bidi-insert').apply('سلام')).toBe('\u200Fسلام\u200E');
  });

  test('inserts ALM after the first digit of a digit run', () => {
    expect(byId('bidi-insert').apply('۱۲۳۴')).toBe('۱\u061C۲۳۴');
  });

  test('handles adjacent letter and digit runs deterministically', () => {
    expect(byId('bidi-insert').apply('تهران۱۲۳')).toBe('\u200Fتهران\u200E۱\u061C۲۳');
  });
});

describe('tatweel-insert', () => {
  test('stretches the first letter joint of every word', () => {
    expect(byId('tatweel-insert').apply('سلام')).toBe('س\u0640\u0640\u0640لام');
  });

  test('leaves single-letter words alone', () => {
    expect(byId('tatweel-insert').apply('و رفت')).toBe('و ر\u0640\u0640\u0640فت');
  });
});

describe('degenerate inputs', () => {
  test('every perturbation maps the empty string to the empty string', () => {
    for (const p of PERTURBATIONS) {
      expect(p.apply('')).toBe('');
    }
  });

  test('every perturbation leaves pure ASCII text unchanged', () => {
    const ascii = 'order 42 shipped to 5 main street, ok?';
    for (const p of PERTURBATIONS) {
      expect(p.apply(ascii)).toBe(ascii);
    }
  });
});
