import { useState } from 'react';
import Modal from './Modal';
import { useT } from '../lib/i18n';

const num = (v) => parseFloat(String(v).replace(',', '.'));
const todayISO = () => new Date().toISOString().slice(0, 10);

export const FREQUENCIES = [
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];

// One dialog for income and expenses.
//   mode 'entry'    : a single entry (add, or edit with `initial`). When adding, it can repeat.
//   mode 'template' : edits a repeating item (changes apply to future entries only).
// onSave(values) gets { name, category, amount, vat, date, repeat, endDate }; it may throw.
export default function EntryModal({ kind, mode = 'entry', initial, categories, onClose, onSave }) {
  const { t } = useT();
  const isExpense = kind === 'expense';
  const editing = !!initial;
  const [name, setName] = useState(initial?.name || '');
  const [date, setDate] = useState(initial?.date || todayISO());
  const [amount, setAmount] = useState(initial?.amount != null ? String(Number(initial.amount)) : '');
  const [vat, setVat] = useState(initial?.vat ? String(Number(initial.vat)) : '');
  const [category, setCategory] = useState(initial?.category || categories[0]);
  const [repeat, setRepeat] = useState(initial?.repeat || 'none');
  const [endDate, setEndDate] = useState(initial?.endDate || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const template = mode === 'template';
  const canRepeat = template || !editing;
  const repeating = repeat !== 'none';

  async function submit() {
    setError('');
    const a = num(amount);
    const v = vat.trim() === '' ? 0 : num(vat);
    if (!name.trim()) return setError(isExpense ? t('Add a merchant name.') : t('Add a description.'));
    if (Number.isNaN(a) || a <= 0) return setError(t('Enter a valid amount.'));
    if (isExpense && (Number.isNaN(v) || v < 0)) return setError(t('Enter a valid VAT amount, or leave it empty.'));
    if (isExpense && v > a) return setError(t('VAT can not be more than the total amount.'));
    if (!template && !date) return setError(t('Choose a date.'));
    if (repeating && endDate && !template && endDate < date) return setError(t('The end date is before the start date.'));
    setBusy(true);
    try {
      await onSave({ name: name.trim(), category, amount: a, vat: isExpense ? v : 0, date, repeat, endDate: repeating || template ? endDate : '' });
    } catch (err) {
      setError(err.message || t('Could not save'));
      setBusy(false);
    }
  }

  const title = template ? t('Edit repeating item') : editing ? (isExpense ? t('Edit expense') : t('Edit income')) : (isExpense ? t('Add expense') : t('Record income'));
  const options = [...new Set([...categories, ...(initial?.category ? [initial.category] : [])])];

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
        <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
      </>}
    >
      <div className="field">
        <label>{isExpense ? t('Merchant') : t('Description')}</label>
        <input type="text" autoFocus maxLength={200} placeholder={isExpense ? t('e.g. Figma Inc.') : t('e.g. Cash sale at the market')} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field-row">
        {!template && (
          <div className="field">
            <label>{repeating ? t('First date') : t('Date')}</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        )}
        <div className="field">
          <label>{t('Category')}</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {options.map((c) => <option key={c} value={c}>{t(c)}</option>)}
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>{isExpense ? t('Amount (€, total paid)') : t('Amount (€)')}</label>
          <input type="text" inputMode="decimal" placeholder="45.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        {isExpense && (
          <div className="field">
            <label>{t('VAT included (€)')}</label>
            <input type="text" inputMode="decimal" placeholder="7.50" value={vat} onChange={(e) => setVat(e.target.value)} />
          </div>
        )}
      </div>
      {canRepeat && (
        <div className="field-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>{t('Repeats')}</label>
            <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
              {!template && <option value="none">{t('Does not repeat')}</option>}
              {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{t(f.label)}</option>)}
            </select>
          </div>
          {(repeating || template) && (
            <div className="field" style={{ marginBottom: 0 }}>
              <label>{t('Ends on (optional)')}</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          )}
        </div>
      )}
      {repeating && !template && <p className="sub-note" style={{ marginTop: 8 }}>{t('The entry is added on each date automatically. You can pause or stop it under Repeating.')}</p>}
      {template && <p className="sub-note" style={{ marginTop: 8 }}>{t('Changes apply to the next entries. Entries already created stay as they are.')}</p>}
      {editing && !template && initial?.recurringId && <p className="sub-note" style={{ marginTop: 8 }}>{t('This entry came from a repeating item. Changing it only changes this one entry.')}</p>}
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}
    </Modal>
  );
}
