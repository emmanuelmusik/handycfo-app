import { useState } from 'react';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import ConfirmModal from './ConfirmModal';
import Icon from './layout/Icon';
import { FREQUENCIES } from './EntryModal';

function fmtMoney(amount, currency = 'EUR') {
  return new Intl.NumberFormat('de-AT', { style: 'currency', currency }).format(Number(amount) || 0);
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// The repeating items of one kind: pause, resume, edit, stop.
export default function RecurringList({ items, currency, onEdit, onChanged }) {
  const { t } = useT();
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = (f) => t(FREQUENCIES.find((x) => x.value === f)?.label || f);

  async function toggle(item) {
    setError('');
    try { await api.updateRecurring(item.id, { active: !item.active }); await onChanged(); } catch (err) { setError(err.message || t('Could not save')); }
  }
  async function remove() {
    setBusy(true); setError('');
    try { await api.deleteRecurring(toDelete.id); await onChanged(); setToDelete(null); } catch (err) { setError(err.message || t('Could not delete')); }
    setBusy(false);
  }

  if (items.length === 0) {
    return <p className="empty-hint" style={{ padding: 20 }}>{t('Nothing repeats yet. When you add an entry, choose how often it repeats.')}</p>;
  }
  return (
    <div className="table-wrap">
      {error && <p style={{ color: 'var(--red)', fontSize: 13, margin: '8px 12px' }}>{error}</p>}
      <table>
        <thead>
          <tr><th>{t('Name')}</th><th>{t('Category')}</th><th>{t('Repeats')}</th><th>{t('Next')}</th><th className="amt">{t('Amount')}</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} style={it.active ? undefined : { opacity: 0.6 }}>
              <td className="cell-primary">{it.name}</td>
              <td><span className="badge gray"><span className="dot" />{t(it.category)}</span></td>
              <td className="cell-soft">{label(it.frequency)}{it.end_date ? ` · ${t('until {date}', { date: fmtDate(it.end_date) })}` : ''}</td>
              <td className="cell-soft">{it.active ? fmtDate(it.next_date) : t('Paused')}</td>
              <td className="amt cell-primary">{fmtMoney(it.amount, it.currency || currency)}</td>
              <td>
                <div className="row-actions" style={{ gap: 6, alignItems: 'center' }}>
                  <button className="btn btn-sm" onClick={() => onEdit(it)}>{t('Edit')}</button>
                  <button className="btn btn-sm" onClick={() => toggle(it)}>{it.active ? t('Pause') : t('Resume')}</button>
                  <button className="icon-btn" title={t('Stop and delete')} onClick={() => setToDelete(it)}><Icon name="trash" size={14} strokeWidth={2} /></button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {toDelete && (
        <ConfirmModal
          title={t('Stop this repeating item?')}
          message={t('"{name}" will stop repeating. Entries it already created stay in your list.', { name: toDelete.name })}
          busy={busy} onConfirm={remove} onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
