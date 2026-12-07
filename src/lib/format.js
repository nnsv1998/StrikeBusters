export function formatINR(paise, { showDecimals = false } = {}) {
  const value = (Number(paise) || 0) / 100;
  const hasCents = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals || hasCents ? 2 : 0,
    maximumFractionDigits: showDecimals || hasCents ? 2 : 0,
  }).format(value);
}

export function formatSignedINR(paise) {
  const num = Number(paise) || 0;
  if (num > 0) return `+${formatINR(num)}`;
  if (num < 0) return `-${formatINR(Math.abs(num))}`;
  return formatINR(0);
}

export function buildUpiLink({ upiId, name, amountPaise, note }) {
  if (!upiId) return '';
  const params = new URLSearchParams({
    pa: upiId,
    pn: name || 'Cricket Teammate',
    am: ((Number(amountPaise) || 0) / 100).toFixed(2),
    cu: 'INR',
    tn: note || 'StrikeBusters Cricket Split',
  });
  return `upi://pay?${params.toString()}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function timeAgo(isoStr) {
  if (!isoStr) return '';
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(isoStr);
}

export function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
