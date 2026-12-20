import { useEffect, useState } from 'react';
import { api } from '../lib/api';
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
const CURRENCIES = ['EUR', 'USD', 'GBP'];

export default function EntryModal({ kind, mode = 'entry', initial, categories, baseCurrency = 'EUR', onClose, onSave }) {
  const { t } = useT();
  const isExpense = kind === 'expense';
  const editing = !!initial;
  const [name, setName] = useState(initial?.name || '');
  const [date, setDate] = useState(initial?.date || todayISO());
  const [amount, setAmount] = useState(initial?.amount != null ? String(Number(initial.amount)) : '');
  const [vat, setVat] = useState(initial?.vat ? String(Number(initial.vat)) : '');
  const [currency, setCurrency] = useState(initial?.currency || baseCurrency);
  const [rate, setRate] = useState(initial?.exchangeRate ? String(Number(initial.exchangeRate)) : '');
  const [rateState, setRateState] = useState(''); // '' | 'loading' | 'ok' | 'error'
  const [category, setCategory] = useState(initial?.category || categories[0]);
  const [repeat, setRepeat] = useState(initial?.repeat || 'none');
  const [endMode, setEndMode] = useState(initial?.endDate ? 'date' : 'never'); // never | date | count
  const [endDate, setEndDate] = useState(initial?.endDate || '');
  const [count, setCount] = useState('12');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const template = mode === 'template';
  // A one-time entry can be turned into a repeating one while editing; one that already belongs to a series cannot.
  const canRepeat = template || !initial?.recurringId;
  const repeating = repeat !== 'none';
  const foreign = currency !== baseCurrency;

  // Suggested rate (European Central Bank) for the entry's date. A rate that was already saved with the
  // entry is kept until the currency or the date is changed.
  useEffect(() => {
    if (template || !foreign || !date) return undefined;
    if (initial?.exchangeRate && currency === initial.currency && date === initial.date) return undefined;
    let cancelled = false;
    setRateState('loading');
    api.fxRate(currency, baseCurrency, date)
      .then((r) => { if (!cancelled) { setRate(String(r.rate)); setRateState('ok'); } })
      .catch(() => { if (!cancelled) setRateState('error'); });
    return () => { cancelled = true; };
  }, [currency, date, foreign, template]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setError('');
    const a = num(amount);
    const v = vat.trim() === '' ? 0 : num(vat);
    if (!name.trim()) return setError(isExpense ? t('Add a merchant name.') : t('Add a description.'));
    if (Number.isNaN(a) || a <= 0) return setError(t('Enter a valid amount.'));
    if (isExpense && (Number.isNaN(v) || v < 0)) return setError(t('Enter a valid VAT amount, or leave it empty.'));
    if (isExpense && v > a) return setError(t('VAT can not be more than the total amount.'));
    if (!template && !date) return setError(t('Choose a date.'));
    const r = num(rate);
    if (foreign && !template && !(r > 0)) return setError(t('Enter the exchange rate.'));
    const n = parseInt(count, 10);
    if (repeating && endMode === 'date' && !endDate) return setError(t('Choose the end date.'));
    if (repeating && endMode === 'date' && !template && endDate < date) return setError(t('The end date is before the start date.'));
    if (repeating && endMode === 'count' && !(n >= 1 && n <= 1000)) return setError(t('Enter a number of entries between 1 and 1000.'));
    setBusy(true);
    try {
      await onSave({ name: name.trim(), category, currency, exchangeRate: foreign && !template ? r : 1, amountBase: foreign && !template ? Math.round(a * r * 100) / 100 : a, amount: a, vat: isExpense ? v : 0, date, repeat, endDate: repeating && endMode === 'date' ? endDate : '', occurrences: repeating && endMode === 'count' ? n : 0 });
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
          <label>{isExpense ? t('Amount (total paid)') : t('Amount')}</label>
          <input type="text" inputMode="decimal" placeholder="45.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        {isExpense && (
          <div className="field">
            <label>{t('VAT included')}</label>
            <input type="text" inputMode="decimal" placeholder="7.50" value={vat} onChange={(e) => setVat(e.target.value)} />
          </div>
        )}
      </div>
      <div className="field">
        <label>{t('Currency')}</label>
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {[...new Set([...CURRENCIES, currency])].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {foreign && !template && (
        <div className="field">
          <label>{t('Exchange rate: 1 {from} = ? {to}', { from: currency, to: baseCurrency })}</label>
          <input type="text" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={rateState === 'loading' ? t('Getting the rate…') : '0.000000'} />
          <p className="sub-note" style={{ marginTop: 6 }}>
            {rateState === 'error' ? t('Could not get the rate. Enter it by hand, for example from your bank statement.')
              : num(rate) > 0 && num(amount) > 0 ? t('{amount} ≈ {converted}. The rate is the European Central Bank rate for the date; you can change it.', { amount: `${num(amount).toFixed(2)} ${currency}`, converted: `${(Math.round(num(amount) * num(rate) * 100) / 100).toFixed(2)} ${baseCurrency}` })
              : t('The European Central Bank rate for the date is filled in; you can change it.')}
          </p>
        </div>
      )}
      {foreign && template && <p className="sub-note" style={{ marginTop: 0 }}>{t('Each entry is converted at the rate of its own date.')}</p>}
      {canRepeat && (
        <div className="field-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>{t('Repeats')}</label>
            <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
              {!template && <option value="none">{t('Does not repeat')}</option>}
              {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{t(f.label)}</option>)}
            </select>
          </div>
          {repeating && (
            <div className="field" style={{ marginBottom: 0 }}>
              <label>{t('Ends')}</label>
              <select value={endMode} onChange={(e) => setEndMode(e.target.value)}>
                <option value="never">{t('Never')}</option>
                <option value="date">{t('On a date')}</option>
                <option value="count">{t('After a number of entries')}</option>
              </select>
            </div>
          )}
        </div>
      )}
      {canRepeat && repeating && endMode === 'date' && (
        <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
          <label>{t('Last date')}</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      )}
      {canRepeat && repeating && endMode === 'count' && (
        <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
          <label>{t('Number of entries (including the first)')}</label>
          <input type="text" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
      )}
      {repeating && !template && <p className="sub-note" style={{ marginTop: 8 }}>{editing ? t('From this entry on, a new one is added on each date automatically. You can pause or stop it under Repeating.') : t('The entry is added on each date automatically. You can pause or stop it under Repeating.')}</p>}
      {template && <p className="sub-note" style={{ marginTop: 8 }}>{t('Changes apply to the next entries. Entries already created stay as they are.')}</p>}
      {!template && initial?.recurringId && <p className="sub-note" style={{ marginTop: 8 }}>{t('This entry came from a repeating item. Changing it only changes this one entry.')}</p>}
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}
    </Modal>
  );
}
