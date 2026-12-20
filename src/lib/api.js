import { Capacitor } from '@capacitor/core';
import { supabase } from './supabaseClient';

const API_URL = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

// Every call to the Railway server (Dropbox connect, triggering
// jobs, anything that isn't a direct Supabase query) needs the
// user's current access token so the server's requireAuth
// middleware can identify them.
async function authedFetch(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not signed in');

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `Request to ${path} failed (${res.status})`);
    if (body.code) err.code = body.code;
    if (body.duplicate) err.duplicate = body.duplicate;
    if (body.missing) err.missing = body.missing;
    if (body.warnings) err.warnings = body.warnings;
    // A plan limit or a paid-only feature: show the upgrade screen from anywhere.
    if (res.status === 402 && (body.code === 'plan_limit' || body.code === 'plan_feature')) {
      err.code = body.code;
      window.dispatchEvent(new CustomEvent('handycfo:paywall', { detail: { code: body.code, kind: body.kind, feature: body.feature } }));
    }
    throw err;
  }
  return res.json();
}

// Downloads a file the server generates (like an invoice PDF) and saves it.
async function downloadFile(path, fallbackName) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not signed in');
  const res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${session.access_token}` } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = match ? match[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const usageChanged = (r) => { window.dispatchEvent(new Event('handycfo:usage-changed')); return r; };
const post = (path, body) => authedFetch(path, { method: 'POST', body: JSON.stringify(body || {}) });
const put = (path, body) => authedFetch(path, { method: 'PUT', body: JSON.stringify(body || {}) });
const del = (path) => authedFetch(path, { method: 'DELETE' });

export const api = {
  getPlan: () => authedFetch('/plan'),
  syncPlan: () => authedFetch('/plan/sync', { method: 'POST' }),
  startDropboxConnect: () => authedFetch('/auth/dropbox/start'),
  disconnectDropbox: () => authedFetch('/auth/dropbox/disconnect', { method: 'POST' }),

  // Financial Inbox
  scanReceipt: (payload) => post('/receipts/scan', payload).then(usageChanged),
  inboxFileLink: (docId) => authedFetch(`/inbox/${docId}/file`),
  confirmInboxDoc: (docId, fields, allowDuplicate = false) => post(`/inbox/${docId}/confirm`, allowDuplicate ? { ...fields, allowDuplicate: true } : fields),
  discardInboxDoc: (docId) => del(`/inbox/${docId}`),

  // Expenses
  expenseReceiptLink: (expenseId) => authedFetch(`/expenses/${expenseId}/receipt`),
  deleteExpense: (expenseId) => del(`/expenses/${expenseId}`),

  // Network, messages, invoices between users
  addContact: (fields) => post('/contacts', fields),
  updateContact: (id, fields) => put(`/contacts/${id}`, fields),
  deleteContact: (id) => del(`/contacts/${id}`),
  refreshNetwork: () => post('/network/refresh'),
  sendMessage: (contactId, body) => post('/messages', { contactId, body }),
  blockContact: (id, blocked) => post(`/contacts/${id}/block`, { blocked }),
  reportContact: (id, reason) => post(`/contacts/${id}/report`, { reason }),
  createInvoice: (fields) => post('/invoices', fields),
  saveInvoice: (id, fields) => put(`/invoices/${id}`, fields),
  checkInvoice: (id) => authedFetch(`/invoices/${id}/check`),
  sendInvoice: (invoiceId, channels) => post(`/invoices/${invoiceId}/send`, channels ? { channels } : {}).then(usageChanged),
  downloadInvoicePdf: async (invoiceId) => {
    // In the phone app a saved file has nowhere to go, so open a short-lived link in the in-app viewer.
    if (Capacitor.isNativePlatform()) {
      const { path } = await authedFetch(`/invoices/${invoiceId}/pdf-link`, { method: 'POST' });
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: `${API_URL}${path}` });
      return;
    }
    return downloadFile(`/invoices/${invoiceId}/pdf`, 'Invoice.pdf');
  },

  // Payment receipt for a paid invoice.
  downloadInvoiceReceipt: async (invoiceId) => {
    if (Capacitor.isNativePlatform()) {
      const { path } = await authedFetch(`/invoices/${invoiceId}/pdf-link`, { method: 'POST', body: JSON.stringify({ receipt: true }) });
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: `${API_URL}${path}` });
      return;
    }
    return downloadFile(`/invoices/${invoiceId}/receipt`, 'Receipt.pdf');
  },

  // Products and services
  addProduct: (fields) => post('/products', fields),
  updateProduct: (id, fields) => put(`/products/${id}`, fields),
  deleteProduct: (id) => del(`/products/${id}`),

  // Exchange rates (European Central Bank)
  fxRate: (from, to, date) => authedFetch(`/fx/rate?from=${from}&to=${to}&date=${date || ''}`),
  fxLatest: (to) => authedFetch(`/fx/latest?to=${to}`),

  // Repeating income and expenses
  addRecurring: (fields) => post('/recurring', fields),
  updateRecurring: (id, fields) => put(`/recurring/${id}`, fields),
  deleteRecurring: (id) => del(`/recurring/${id}`),
  runRecurring: (businessId) => post('/recurring/run', { businessId }),

  // Account
  deleteBusiness: (id) => del(`/businesses/${id}`),
  deleteAccount: (confirmEmail) => post('/account/delete', { confirmEmail }),
};
