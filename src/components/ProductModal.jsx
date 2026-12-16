import { useState } from 'react';
import Modal from './Modal';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { makeProductThumb } from '../lib/logo';

const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isNaN(n) ? 0 : n; };

// Add or edit one product or service. `product` may be a partial starting point (no id) when a line
// from an invoice is saved as a product. Calls onSaved(product) with the saved row.
export default function ProductModal({ businessId, product, taxEnabled, rates = [], defaultRate = 0, onClose, onSaved }) {
  const { t } = useT();
  const edit = !!product?.id;
  const [f, setF] = useState({
    name: product?.name || '', description: product?.description || '',
    unitPrice: product?.unit_price != null && product.unit_price !== '' ? String(Number(product.unit_price)) : '',
    taxRate: String(product?.tax_rate != null ? Number(product.tax_rate) : defaultRate),
  });
  const [image, setImage] = useState(product?.image_thumb || null);
  const [imageChanged, setImageChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try { setImage(await makeProductThumb(file)); setImageChanged(true); } catch (err) { setError(err.message || t('That picture could not be used.')); }
  }

  async function save() {
    setError('');
    if (!f.name.trim()) return setError(t('Give the product a name.'));
    if (num(f.unitPrice) < 0) return setError(t('Enter a valid price.'));
    setBusy(true);
    try {
      const body = { name: f.name.trim(), description: f.description.trim(), unitPrice: num(f.unitPrice), taxRate: taxEnabled ? num(f.taxRate) : 0 };
      if (!edit || imageChanged) body.imageThumb = image;
      const { product: saved } = edit ? await api.updateProduct(product.id, body) : await api.addProduct({ ...body, businessId });
      onSaved(saved);
    } catch (err) {
      setError(err.message || t('Could not save the product'));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={edit ? t('Edit product') : t('New product or service')}
      onClose={onClose}
      maxWidth={480}
      footer={<>
        <button className="btn" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
        <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
      </>}
    >
      <div className="field"><label>{t('Name')}</label><input type="text" autoFocus maxLength={120} placeholder={t('e.g. Lavender candle 200 g')} value={f.name} onChange={set('name')} /></div>
      <div className="field"><label>{t('Description (optional)')}</label><textarea rows={3} maxLength={1000} placeholder={t('Printed under the name on the invoice')} value={f.description} onChange={set('description')} /></div>
      <div className="field-row">
        <div className="field"><label>{t('Unit price')}</label><input type="text" inputMode="decimal" placeholder="0.00" value={f.unitPrice} onChange={set('unitPrice')} /></div>
        {taxEnabled && (
          <div className="field"><label>{t('Tax %')}</label>
            {rates.length ? (
              <select value={f.taxRate} onChange={set('taxRate')}>
                {[...new Set([...rates, num(f.taxRate)])].map((r) => <option key={r} value={r}>{r}%</option>)}
              </select>
            ) : <input type="text" inputMode="decimal" value={f.taxRate} onChange={set('taxRate')} />}
          </div>
        )}
      </div>
      <div className="field">
        <label>{t('Picture (optional)')}</label>
        <div className="logo-row" style={{ marginBottom: 0 }}>
          <div className="logo-preview product-preview">{image ? <img src={image} alt="" /> : <span>{t('No picture')}</span>}</div>
          <div className="logo-actions">
            <label className="btn logo-pick">{image ? t('Change picture') : t('Add picture')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} hidden /></label>
            {image && <button type="button" className="btn btn-ghost" onClick={() => { setImage(null); setImageChanged(true); }}>{t('Remove')}</button>}
          </div>
        </div>
        <p className="sub-note" style={{ marginTop: 6 }}>{t('Only a small copy is saved. You can show pictures on an invoice with a switch in the invoice form.')}</p>
      </div>
      {error && <p style={{ color: 'var(--red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}
    </Modal>
  );
}
