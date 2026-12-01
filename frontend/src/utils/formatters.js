export function formatCurrency(amount) {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatNumber(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('en-IN').format(num);
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const normalized =
    typeof isoString === 'string' && !isoString.endsWith('Z') && !isoString.includes('+')
      ? `${isoString}Z`
      : isoString;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const normalized =
    typeof isoString === 'string' && !isoString.endsWith('Z') && !isoString.includes('+')
      ? `${isoString}Z`
      : isoString;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function extractErrorMessage(error, fallback = 'Operation failed. Please try again.') {
  if (!error) return fallback;
  const data = error.response?.data;
  if (data?.fieldErrors && typeof data.fieldErrors === 'object') {
    const firstMsg = Object.values(data.fieldErrors)[0];
    if (firstMsg) return firstMsg;
  }
  if (data?.message) return data.message;
  if (typeof error.message === 'string') return error.message;
  return fallback;
}

export function resolveRoleHomePath(role) {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'MANAGER':
      return '/manager';
    case 'DRIVER':
      return '/driver';
    case 'CUSTOMER':
      return '/customer';
    default:
      return '/login';
  }
}

export function triggerBlobDownload(blobData, filename, mimeType) {
  const blob = blobData instanceof Blob ? blobData : new Blob([blobData], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

