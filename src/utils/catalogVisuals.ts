import heroPhonesImg from '../assets/images/catalog_hero_phones_1798847518717.jpg';
import { getAppleColorHex } from './appleImages';

export const CATALOG_HERO_IMAGE = heroPhonesImg;

export function extractDeviceLine(model: string): string {
  const clean = (model || '').trim();
  const iphoneMatch = clean.match(/iphone\s+(\d{1,2}|se|xr|xs|x|air|duo)/i);
  if (iphoneMatch) {
    const token = iphoneMatch[1].toUpperCase();
    return token === 'AIR' ? 'iPhone Air' : token === 'DUO' ? 'iPhone Duo' : `iPhone ${token}`;
  }
  if (/samsung|galaxy/i.test(clean)) return 'Samsung';
  if (/xiaomi|redmi|poco/i.test(clean)) return 'Xiaomi';
  if (/motorola|moto\s/i.test(clean)) return 'Motorola';
  if (/ipad/i.test(clean)) return 'iPad';
  if (/macbook/i.test(clean)) return 'MacBook';
  if (/watch/i.test(clean)) return 'Apple Watch';
  return 'Outros';
}

export function buildInstagramUrl(raw?: string): { href: string; handle: string } | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    const match = value.match(/instagram\.com\/([^/?#]+)/i);
    return { href: value, handle: match ? `@${match[1]}` : 'Instagram' };
  }
  const cleanHandle = value.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  if (!cleanHandle) return null;
  return { href: `https://instagram.com/${cleanHandle}`, handle: `@${cleanHandle}` };
}

export function buildMapsSearchUrl(address?: string): string | null {
  const clean = (address || '').trim();
  if (!clean) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}

export function getColorSwatchHex(color: string, model?: string): string {
  const exact = getAppleColorHex(color || '', model);
  if (exact) return exact;
  const c = (color || '').toLocaleLowerCase('pt-BR');
  if (/(preto|black|meia[\s-]*noite|midnight|grafite|graphite|obsidiana|chumbo)/.test(c)) {
    return '#27272A';
  }
  if (/(dourad|ouro|gold|desert|deserto|champagne|bronze)/.test(c)) {
    return '#C8A96B';
  }
  if (/(natural|titânio\s*natural|areia|bege)/.test(c)) {
    return '#A8A29E';
  }
  if (/(branc|white|estelar|starlight|gelo)/.test(c)) {
    return '#F4F4F5';
  }
  if (/(prata|silver|cinza)/.test(c)) {
    return '#A1A1AA';
  }
  if (/(azul|blue|sierra|pacífico|pacific|ultramarino)/.test(c)) {
    return '#3B5998';
  }
  if (/(verde|green|alpino|menta)/.test(c)) {
    return '#3F6A58';
  }
  if (/(rosa|pink|rose)/.test(c)) {
    return '#D8A7B1';
  }
  if (/(roxo|purple|lilás|lavender|lavanda)/.test(c)) {
    return '#7C6D9B';
  }
  if (/(vermelh|red|vinho|burgundy)/.test(c)) {
    return '#9F3434';
  }
  if (/(amarel|yellow|laranja|orange|coral)/.test(c)) {
    return '#D49A4A';
  }
  return '#71717A';
}
