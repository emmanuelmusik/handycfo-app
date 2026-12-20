import { useEffect, useMemo, useState } from 'react';
import { useIncome } from '../hooks/useIncome';
import { useInvoices } from '../hooks/useInvoices';
import { useRecurring } from '../hooks/useRecurring';
import EntryModal, { FREQUENCIES } from '../components/EntryModal';
import RecurringList from '../components/RecurringList';
import ConfirmModal from '../components/ConfirmModal';
import Icon from '../components/layout/Icon';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';

const DEFAULT_CATEGORIES = ['Sales', 'Services', 'Interest', 'Refund', 'Grant', 'Other'];

function fmtMoney(amount, currency = 'EUR') {
  return new Intl.NumberFormat('de-AT', { style: 'currency', currency }).format(Number(amount) || 0);
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// All money coming in: paid invoices (read only, managed on the Invoices page) and other income
// you record here. Both count in the dashboard and the reports.
export default function Income({ business }) {
  const { t } = useT();
  const { income, loading, refetch, createIncome, updateIncome, deleteIncome } = useIncome(business.id);
  const { invoices } = useInvoices(business.id);
  const recurring = useRecurring(business.id, 'income');
  const [view, setView] = useState('all');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { recurring.sync(refetch); }, [business.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => {
    const paid = invoices.filter((i) => i.status === 'Paid').map((i) => ({
      key: `inv-${i.id}`, kind: 'invoice', date: String(i.paid_at || i.issue_date || '').slice(0, 10),
      name: `${t('Invoice')} ${i.invoice_number || ''}`.trim(), sub: i.client_name, category: 'Invoice', amount: i.amount, currency: i.currency, amountBase: i.amount_base,
    }));
    const other = income.map((r) => ({
      key: r.id, kind: 'entry', date: String(r.income_date).slice(0, 10), name: r.description, category: r.category, amount: r.amount, currency: r.currency, amountBase: r.amount_base, raw: r,
    }));
    return [...paid, ...other];
  }, [invoices, income, t]);

  const categories = useMemo(() => [...new Set(all.map((r) => r.category))], [all]);
  const rows = useMemo(() => {
    const list = all.filter((r) => filter === 'all' || r.category === filter);
    const by = {
      newest: (a, b) => (a.date < b.date ? 1 : -1),
      oldest: (a, b) => (a.date > b.date ? 1 : -1),
      highest: (a, b) => Number(b.amount) - Number(a.amount),
      lowest: (a, b) => Number(a.amount) - Number(b.amount),
    }[sort];
    return [...list].sort(by);
  }, [all, filter, sort]);
  const freqOf = useMemo(() => Object.fromEntries(recurring.items.map((r) => [r.id, r.frequency])), [recurring.items]);
  const freqLabel = (f) => t(FREQUENCIES.find((x) => x.value === f)?.label || f);
  const entryCategories = [...new Set([...DEFAULT_CATEGORIES, ...income.map((r) => r.category)])];

  async function confirmDelete() {
    setBusy(true); setError('');
    try { await deleteIncome(toDelete.raw.id); setToDelete(null); } catch (err) { setError(err.message || t('Could not delete')); }
    setBusy(false);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Income')}</h1>
          <p className="page-sub">{t('Money coming in. Paid invoices show up here by themselves. Add anything else you earned, like a cash sale or interest, and set it to repeat if it comes regularly.')}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Icon name="plus" size={15} strokeWidth={2} />{t('Record income')}
        </button>
      </div>

      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 0 }}>{error}</p>}

      <div className="panel">
        <div className="table-toolbar">
          <div className="filter-pills" style={{ marginBottom: 6 }}>
            <button className={`pill ${view === 'all' ? 'active' : ''}`} onClick={() => setView('all')}>{t('All income')}</button>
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
          {view === 'all' && (
            <div className="filter-pills">
              <button className={`pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>{t('All categories')}</button>
              {categories.map((c) => <button key={c} className={`pill ${filter === c ? 'active' : ''}`} onClick={() => setFilter(c)}>{t(c)}</button>)}
            </div>
          )}
        </div>

        {view === 'repeating' && (
          <RecurringList items={recurring.items} currency={business.currency} onEdit={setEditingTemplate} onChanged={async () => { await recurring.refetch(); }} />
        )}

        {view === 'all' && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>{t('Date')}</th><th>{t('Description')}</th><th>{t('Category')}</th><th className="amt">{t('Amount')}</th><th></th></tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={5} className="empty-hint">{t('Loading…')}</td></tr>}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={5} className="empty-hint">{all.length === 0 ? t('No income yet. Mark an invoice as paid, or record income here.') : t('No income in this category.')}</td></tr>
                )}
                {!loading && rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cell-soft">{fmtDate(r.date)}</td>
                    <td className="cell-primary">
                      {r.name}
                      {r.sub && <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>{r.sub}</div>}
                      {r.raw?.recurring_id && freqOf[r.raw.recurring_id] && (
                        <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>↻ {freqLabel(freqOf[r.raw.recurring_id])}</div>
                      )}
                    </td>
                    <td><span className="badge gray"><span className="dot" />{t(r.category)}</span></td>
                    <td className="amt cell-primary">
                      {fmtMoney(r.amount, r.currency || business.currency)}
                      {r.currency && r.currency !== (business.currency || 'EUR') && r.amountBase != null && (
                        <div className="cell-soft" style={{ fontSize: 11.5, fontWeight: 400 }}>≈ {fmtMoney(r.amountBase, business.currency)}</div>
                      )}
                    </td>
                    <td>
                      {r.kind === 'entry' ? (
                        <div className="row-actions">
                          <button className="icon-btn" title={t('Edit income')} onClick={() => setEditing(r.raw)}><Icon name="edit" size={14} strokeWidth={2} /></button>
                          <button className="icon-btn" title={t('Delete income')} onClick={() => setToDelete(r)}><Icon name="trash" size={14} strokeWidth={2} /></button>
                        </div>
                      ) : <span className="cell-soft" style={{ fontSize: 12 }}>{t('See Invoices')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <EntryModal
          kind="income" categories={entryCategories} onClose={() => setShowCreate(false)}
          onSave={async (v) => {
            if (v.repeat !== 'none') {
              await api.addRecurring({ businessId: business.id, kind: 'income', name: v.name, category: v.category, amount: v.amount, currency: v.currency, frequency: v.repeat, startDate: v.date, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
              await refetch(); await recurring.refetch();
            } else {
              await createIncome({ description: v.name, category: v.category, amount: v.amount, currency: v.currency, exchange_rate: v.exchangeRate, amount_base: v.amountBase, income_date: v.date });
            }
            setShowCreate(false);
          }}
        />
      )}

      {editing && (
        <EntryModal
          kind="income" categories={entryCategories}
          initial={{ name: editing.description, category: editing.category, currency: editing.currency || business.currency, exchangeRate: editing.exchange_rate, amount: editing.amount, date: String(editing.income_date).slice(0, 10), recurringId: editing.recurring_id }}
          onClose={() => setEditing(null)}
          onSave={async (v) => {
            await updateIncome(editing.id, { description: v.name, category: v.category, amount: v.amount, currency: v.currency, exchange_rate: v.exchangeRate, amount_base: v.amountBase, income_date: v.date });
            if (v.repeat !== 'none') {
              // This entry becomes the first of a repeating series.
              await api.addRecurring({ businessId: business.id, kind: 'income', sourceId: editing.id, name: v.name, category: v.category, amount: v.amount, currency: v.currency, frequency: v.repeat, startDate: v.date, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
              await refetch(); await recurring.refetch();
            }
            setEditing(null);
          }}
        />
      )}

      {editingTemplate && (
        <EntryModal
          kind="income" mode="template" categories={entryCategories}
          initial={{ name: editingTemplate.name, category: editingTemplate.category, currency: editingTemplate.currency || business.currency, amount: editingTemplate.amount, repeat: editingTemplate.frequency, endDate: editingTemplate.end_date ? String(editingTemplate.end_date).slice(0, 10) : '' }}
          onClose={() => setEditingTemplate(null)}
          onSave={async (v) => {
            await api.updateRecurring(editingTemplate.id, { name: v.name, category: v.category, amount: v.amount, currency: v.currency, frequency: v.repeat, endDate: v.endDate || null, occurrences: v.occurrences || undefined });
            await refetch(); await recurring.refetch();
            setEditingTemplate(null);
          }}
        />
      )}

      {toDelete && (
        <ConfirmModal
          title={t('Delete income?')}
          message={t("Delete the {amount} income \"{name}\"? This can't be undone.", { amount: fmtMoney(toDelete.amount, business.currency), name: toDelete.name })}
          busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
