/**
 * Dashboard API – stats for allowed wallets only.
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function getDashboardStats(period = 'monthly') {
  const { AuthService } = await import('./AuthService.js');
  const token = AuthService?.getToken?.();
  if (!token) return null;
  const res = await fetch(`${API_URL}/dashboard/stats?period=${encodeURIComponent(period)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function getDashboardOnchain() {
  const { AuthService } = await import('./AuthService.js');
  const token = AuthService?.getToken?.();
  if (!token) return null;
  const res = await fetch(`${API_URL}/dashboard/onchain`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

export const DASHBOARD_ALLOWED_WALLETS = [
  '0x63e7dfb5e96f3e3911110511a89ea072cd2c0030',
];

export function canAccessDashboard(walletAddress) {
  if (!walletAddress) return false;
  const w = String(walletAddress).toLowerCase();
  return DASHBOARD_ALLOWED_WALLETS.includes(w);
}
