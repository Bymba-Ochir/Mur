// Districts and provinces are stored, filtered and sent in Mongolian. These
// names are only for showing to people who use the site in English.
export const AREA_NAMES_EN: Record<string, string> = {
  'Баянзүрх': 'Bayanzurkh', 'Хан-Уул': 'Khan-Uul', 'Сүхбаатар': 'Sukhbaatar', 'Чингэлтэй': 'Chingeltei',
  'Баянгол': 'Bayangol', 'Сонгинохайрхан': 'Songinokhairkhan', 'Налайх': 'Nalaikh', 'Багануур': 'Baganuur',
  'Багахангай': 'Bagakhangai',
  'Улаанбаатар': 'Ulaanbaatar', 'Баянхонгор': 'Bayankhongor', 'Дархан-Уул': 'Darkhan-Uul', 'Дорноговь': 'Dornogovi',
  'Дорнод': 'Dornod', 'Сэлэнгэ': 'Selenge', 'Ховд': 'Khovd', 'Хэнтий': 'Khentii', 'Хөвсгөл': 'Khuvsgul',
  'Өмнөговь': 'Umnugovi',
};

/** The name to show. Keep the Mongolian value in `value`, URLs and requests. */
export function areaName(name: string, lang?: string): string {
  return lang === 'en' ? AREA_NAMES_EN[name] ?? name : name;
}
