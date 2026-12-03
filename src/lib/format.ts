export function formatIDR(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  const abs = Math.abs(Math.trunc(num));
  const formatted = abs.toLocaleString('id-ID');
  return num < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getCountryFlag(countryCode: string): string {
  const code = (countryCode || '').toUpperCase().slice(0, 2);
  if (code.length !== 2) return '🌐';
  const offset = 127397;
  return String.fromCodePoint(...[...code].map((c) => c.charCodeAt(0) + offset));
}

export const COUNTRIES_PRESET = [
  { name: 'Indonesia', code: 'ID' },
  { name: 'Amerika Serikat', code: 'US' },
  { name: 'Brasil', code: 'BR' },
  { name: 'Kanada', code: 'CA' },
  { name: 'Malaysia', code: 'MY' },
  { name: 'Arab Saudi', code: 'SA' },
  { name: 'China', code: 'CN' },
  { name: 'Jepang', code: 'JP' },
];

export function getOrderStatusMeta(status: string): { label: string; bg: string; text: string } {
  switch (status) {
    case 'success':
      return { label: 'Sukses', bg: 'bg-[#B8E8BD]', text: 'text-[#183B1D]' };
    case 'processing':
      return { label: 'Diproses', bg: 'bg-[#A9CEFF]', text: 'text-[#142D4C]' };
    case 'pending':
      return { label: 'Menunggu', bg: 'bg-[#F6D84A]', text: 'text-[#252525]' };
    case 'refunded':
      return { label: 'Dikembalikan', bg: 'bg-[#E5E0D5]', text: 'text-[#252525]' };
    case 'cancelled':
      return { label: 'Dibatalkan', bg: 'bg-[#E5E0D5]', text: 'text-[#55524C]' };
    case 'failed':
      return { label: 'Gagal', bg: 'bg-[#FF9EBA]', text: 'text-[#4D1426]' };
    default:
      return { label: status, bg: 'bg-[#E5E0D5]', text: 'text-[#252525]' };
  }
}

export function getDepositStatusMeta(status: string): { label: string; bg: string; text: string } {
  switch (status) {
    case 'approved':
      return { label: 'Disetujui', bg: 'bg-[#B8E8BD]', text: 'text-[#183B1D]' };
    case 'pending':
      return { label: 'Menunggu Pembayaran', bg: 'bg-[#F6D84A]', text: 'text-[#252525]' };
    case 'rejected':
      return { label: 'Ditolak', bg: 'bg-[#FF9EBA]', text: 'text-[#4D1426]' };
    case 'expired':
      return { label: 'Kedaluwarsa', bg: 'bg-[#E5E0D5]', text: 'text-[#55524C]' };
    case 'cancelled':
      return { label: 'Dibatalkan', bg: 'bg-[#E5E0D5]', text: 'text-[#55524C]' };
    default:
      return { label: status, bg: 'bg-[#E5E0D5]', text: 'text-[#252525]' };
  }
}
