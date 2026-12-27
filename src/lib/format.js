import { intlLocale } from './i18n.js';

export const formatNumber = (value, locale) => new Intl.NumberFormat(intlLocale(locale)).format(value);

// 20,000 is "20 rb" in Indonesian.
export const formatShort = (value, locale) =>
  new Intl.NumberFormat(intlLocale(locale), { notation: value < 10_000 ? 'standard' : 'compact' }).format(value);

export const formatBytes = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KiB` : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
