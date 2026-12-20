import { useMediaConsent } from '../components/MediaConsent';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useExpenses } from '../hooks/useExpenses';
import { useRecurring } from '../hooks/useRecurring';
import EntryModal, { FREQUENCIES } from '../components/EntryModal';
import RecurringList from '../components/RecurringList';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Icon from '../components/layout/Icon';
import { api } from '../lib/api';
import { prepareUpload } from '../lib/image';
import { findDuplicateExpense } from '../lib/duplicates';
import { ReviewModal } from './Inbox';
import { useT } from '../lib/i18n';

const DEFAULT_CATEGORIES = ['Software', 'Travel', 'Office', 'Meals', 'Marketing', 'Materials', 'Shipping', 'Other'];

function fmtMoney(amount, currency = 'EUR') {
  return new Intl.NumberFormat('de-AT', { style: 'currency', currency }).format(Number(amount) || 0);
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function Expenses({ business }) {
  const { t } = useT();
  const { expenses, loading, refetch, createExpense, updateExpense, deleteExpense } = useExpenses(business.id);
  const recurring = useRecurring(business.id, 'expense');
  const fileInput = useRef(null);
  const { guard, consentModal } = useMediaConsent();
  const [scanning, setScanning] = useState(false);
  const [queue, setQueue] = useState([]); // scanned receipts waiting for a check, one at a time
  const [queueTotal, setQueueTotal] = useState(0);
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('all'); // 'all' | 'repeating'
  const [sort, setSort] = useState('newest');
  const [editing, setEditing] = useState(null); // an expense
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  // Filter pills come from the categories actually present, so a new
  // business doesn't show empty pills for things it never spent on.
  const categories = useMemo(() => [...new Set(expenses.map((e) => e.category))], [expenses]);
  const rows = useMemo(() => {
    const list = expenses.filter((e) => filter === 'all' || e.category === filter);
    const by = {
      newest: (a, b) => (a.expense_date < b.expense_date ? 1 : -1),
      oldest: (a, b) => (a.expense_date > b.expense_date ? 1 : -1),
      highest: (a, b) => Number(b.amount) - Number(a.amount),
      lowest: (a, b) => Number(a.amount) - Number(b.amount),
    }[sort];
    return [...list].sort(by);
  }, [expenses, filter, sort]);
  const freqOf = useMemo(() => Object.fromEntries(recurring.items.map((r) => [r.id, r.frequency])), [recurring.items]);
  const freqLabel = (f) => t(FREQUENCIES.find((x) => x.value === f)?.label || f);

  // Create whatever repeating expenses became due, then show them.
  useEffect(() => { recurring.sync(refetch); }, [business.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleScanFiles(fileList) {
    const files = Array.from(fileList || []).slice(0, 10);
    if (!files.length) return;
    setError('');
    setScanning(true);
    const found = [];
    const failed = [];
    for (const file of files) {
      try {
        const prepared = await prepareUpload(file);
        const { documents } = await api.scanReceipt({ businessId: business.id, ...prepared });
        found.push(...documents);
      } catch (err) {
        failed.push(t('{name}: {message}', { name: file.name, message: err.message || t('could not be read') }));
      }
    }
    setScanning(false);
    if (failed.length) setError(failed.join(' '));
    if (found.length) { setQueue(found); setQueueTotal(found.length); } // straight to the check screen
  }

  async function openReceipt(e) {
    setError('');
    try {
      const { url } = await api.expenseReceiptLink(e.id);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      setError(err.message || t('Could not open the receipt'));
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    setError('');
    try {
      await deleteExpense(toDelete.id);
      setToDelete(null);
      if (filter !== 'all' && !expenses.some((e) => e.id !== toDelete.id && e.category === filter)) setFilter('all');
    } catch (err) {
      setError(err.message || t('Could not delete the expense'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Expenses')}</h1>
          <p className="page-sub">{t('Money going out. Everything you have spent on the business. Add one by hand, or scan a receipt in the Financial Inbox.')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => guard(() => fileInput.current?.click())} disabled={scanning}>
            <Icon name="camera" size={15} strokeWidth={2} />
            {scanning ? t('Reading receipt…') : t('Scan receipt')}
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Icon name="plus" size={15} strokeWidth={2} />
            {t('Add expense')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf"
            multiple
            hidden
            onClick={(e) => { e.target.value = ''; }}
            onChange={(e) => handleScanFiles(e.target.files)}
          />
        </div>
      </div>

      {consentModal}
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 0 }}>{error}</p>}

      <div className="panel">
        <div className="table-toolbar">
          <div className="filter-pills" style={{ marginBottom: 6 }}>
            <button className={`pill ${view === 'all' ? 'active' : ''}`} onClick={() => setView('all')}>{t('All expenses')}</button>
            <button className={`pill ${view === 'repeating' ? 'active' : ''}`} onClick={() => setView('repeating')}>{t('Repeating')}{recurring.items.length ? ` (${recurring.items.length})` : ''}</button>
            {view === 'all' && (
              <select className="sort-select" aria-label={t('Sort')} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="newest">{t('Newest first')}</option>
                <option value="oldest">{t('Oldest first')}</option>
                <option value="highest">{t('Highest amount')}</option>
                <option value="lowest">{t('Lowest amount')}</option>
              </select>
            )}
          </div>
          {view === 'all' && <div className="filter-pills">
            <button className={`pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
              {t('All categories')}
            </button>
            {categories.map((c) => (
              <button key={c} className={`pill ${filter === c ? 'active' : ''}`} onClick={() => setFilter(c)}>
                {t(c)}
              </button>
            ))}
          </div>}
        </div>

        {view === 'repeating' && (
          <RecurringList items={recurring.items} currency={business.currency} onEdit={setEditingTemplate} onChanged={async () => { await recurring.refetch(); }} />
        )}

        {view === 'all' && <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('Date')}</th>
                <th>{t('Merchant')}</th>
                <th>{t('Category')}</th>
                <th className="amt">{t('Amount')}</th>
                <th>{t('Bank match')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="empty-hint">{t('Loading…')}</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-hint">
                    {expenses.length === 0
                      ? t('No expenses yet. Add one here, or scan a receipt in the Financial Inbox.')
                      : t('No expenses in this category.')}
                  </td>
                </tr>
              )}
              {!loading && rows.map((e) => (
                <tr key={e.id}>
                  <td className="cell-soft">{fmtDate(e.expense_date)}</td>
                  <td className="cell-primary">
                    {e.merchant}
                    {e.recurring_id && freqOf[e.recurring_id] && (
                      <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>↻ {freqLabel(freqOf[e.recurring_id])}</div>
                    )}
                    {Number(e.vat_amount) > 0 && (
                      <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>
                        {t('incl. {amount} VAT', { amount: fmtMoney(e.vat_amount, e.currency) })}
                      </div>
                    )}
                  </td>
                  <td><span className="badge gray"><span className="dot" />{t(e.category)}</span></td>
                  <td className="amt cell-primary">
                    {fmtMoney(e.amount, e.currency)}
                    {e.currency && e.currency !== (business.currency || 'EUR') && e.amount_base != null && (
                      <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>≈ {fmtMoney(e.amount_base, business.currency)}</div>
                    )}
                  </td>
                  <td>
                    {e.bank_matched ? (
                      <span className="match-chip">
                        <Icon name="check" size={11} strokeWidth={3} />
                        {t('Matched to bank')}
                      </span>
                    ) : (
                      <span className="unmatched-chip">{t('Awaiting match')}</span>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      {e.receipt_provider !== 'none' && e.receipt_external_id && (
                        <button className="icon-btn" title={t('View receipt')} onClick={() => openReceipt(e)}>
                          <Icon name="eye" size={14} strokeWidth={2} />
                        </button>
                      )}
                      <button className="icon-btn" title={t('Edit expense')} onClick={() => setEditing(e)}>
                        <Icon name="edit" size={14} strokeWidth={2} />
                      </button>
                      <button className="icon-btn" title={t('Delete expense')} onClick={() => setToDelete(e)}>
                        <Icon name="trash" size={14} strokeWidth={2} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </div>

      {queue.length > 0 && (
        <ReviewModal
          key={queue[0].id}
          doc={queue[0]}
          business={business}
          title={queueTotal > 1 ? t('Review receipt {current} of {total}', { current: queueTotal - queue.length + 1, total: queueTotal }) : t('Review receipt')}
          onClose={() => setQueue([])}
          onDone={async () => { setQueue((q) => q.slice(1)); await refetch(); }}
        />
      )}

      {showCreate && (
        <EntryModal
          kind="expense"
          baseCurrency={business.currency || 'EUR'}
          categories={[...new Set([...DEFAULT_CATEGORIES, ...categories])]}
          onClose={() => setShowCreate(false)}
          onSave={async (v) => {
            if (v.repeat !== 'none') {
              await api.addRecurring({ businessId: business.id, kind: 'expense', name: v.name, category: v.category, amount: v.amount, currency: v.currency, vatAmount: v.vat, frequency: v.repeat, startDate: v.date, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
              await refetch(); await recurring.refetch();
              setShowCreate(false);
              return;
            }
            const fields = { merchant: v.name, category: v.category, amount: v.amount, currency: v.currency, exchange_rate: v.exchangeRate, amount_base: v.amountBase, vat_amount: v.vat, expense_date: v.date };
            const same = findDuplicateExpense(expenses, fields);
            if (same && !window.confirm(t('You already have an expense from {merchant} for {amount} on {date}. Add this one anyway?', { merchant: same.merchant, amount: fmtMoney(same.amount, same.currency), date: fmtDate(same.expense_date) }))) {
              return;
            }
            await createExpense(fields);
            setShowCreate(false);
          }}
        />
      )}

      {editing && (
        <EntryModal
          kind="expense"
          baseCurrency={business.currency || 'EUR'}
          initial={{ name: editing.merchant, category: editing.category, currency: editing.currency, exchangeRate: editing.exchange_rate, amount: editing.amount, vat: editing.vat_amount, date: String(editing.expense_date).slice(0, 10), recurringId: editing.recurring_id }}
          categories={[...new Set([...DEFAULT_CATEGORIES, ...categories])]}
          onClose={() => setEditing(null)}
          onSave={async (v) => {
            await updateExpense(editing.id, { merchant: v.name, category: v.category, amount: v.amount, currency: v.currency, exchange_rate: v.exchangeRate, amount_base: v.amountBase, vat_amount: v.vat, expense_date: v.date });
            if (v.repeat !== 'none') {
              // This expense becomes the first of a repeating series.
              await api.addRecurring({ businessId: business.id, kind: 'expense', sourceId: editing.id, name: v.name, category: v.category, amount: v.amount, currency: v.currency, vatAmount: v.vat, frequency: v.repeat, startDate: v.date, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
              await refetch(); await recurring.refetch();
            }
            setEditing(null);
          }}
        />
      )}

      {editingTemplate && (
        <EntryModal
          kind="expense"
          baseCurrency={business.currency || 'EUR'}
          mode="template"
          initial={{ name: editingTemplate.name, category: editingTemplate.category, currency: editingTemplate.currency || business.currency, amount: editingTemplate.amount, vat: editingTemplate.vat_amount, repeat: editingTemplate.frequency, endDate: editingTemplate.end_date ? String(editingTemplate.end_date).slice(0, 10) : '' }}
          categories={[...new Set([...DEFAULT_CATEGORIES, ...categories])]}
          onClose={() => setEditingTemplate(null)}
          onSave={async (v) => {
            await api.updateRecurring(editingTemplate.id, { name: v.name, category: v.category, amount: v.amount, currency: v.currency, vatAmount: v.vat, frequency: v.repeat, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
            await refetch(); await recurring.refetch();
            setEditingTemplate(null);
          }}
        />
      )}

      {toDelete && (
        <ConfirmModal
          title={t('Delete expense?')}
          message={t("Delete the {amount} expense from {merchant}? This can't be undone.", { amount: fmtMoney(toDelete.amount, toDelete.currency), merchant: toDelete.merchant })}
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
