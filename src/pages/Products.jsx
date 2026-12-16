import { useState } from 'react';
import { api } from '../lib/api';
import Icon from '../components/layout/Icon';
import ConfirmModal from '../components/ConfirmModal';
import ProductModal from '../components/ProductModal';
import { useProducts } from '../hooks/useProducts';
import { useT } from '../lib/i18n';
import { setupFor } from '../lib/countries';

export default function Products({ business }) {
  const { t } = useT();
  const { products, refetch } = useProducts(business.id);
  const [editing, setEditing] = useState(null); // {} for new, or a product
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const taxEnabled = business.tax_mode === 'vat' || business.tax_mode === 'sales_tax';
  const setup = setupFor(business.country);
  const defaultRate = Number(business.default_tax_rate) || 0;
  const rates = [...new Set([...(setup.rates || []), defaultRate])];
  const money = (v) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: business.currency || 'EUR' }).format(Number(v) || 0);

  async function remove() {
    setBusy(true); setError('');
    try { await api.deleteProduct(toDelete.id); await refetch(); setToDelete(null); } catch (err) { setError(err.message || t('Could not delete the product')); }
    setBusy(false);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Products')}</h1>
          <p className="page-sub">{t('Keep what you sell here and pick it when you write an invoice. An invoice line keeps its own copy, so changing a product never changes an invoice you already made.')}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({})}><Icon name="plus" size={15} strokeWidth={2} />{t('New product or service')}</button>
      </div>
      <div className="panel settings-card">
      {products.length === 0 && <p className="cell-soft" style={{ fontSize: 13, margin: 0 }}>{t('No products yet.')}</p>}
      {error && <p style={{ color: 'var(--red)', fontSize: 13 }}>{error}</p>}
      <div className="product-list">
        {products.map((p) => (
          <div className="product-item" key={p.id}>
            <div className="product-thumb">{p.image_thumb ? <img src={p.image_thumb} alt="" /> : null}</div>
            <button type="button" className="product-main" onClick={() => setEditing(p)}>
              <span className="product-name">{p.name}</span>
              <span className="product-sub">{money(p.unit_price)}{taxEnabled && Number(p.tax_rate) > 0 ? ` · ${Number(p.tax_rate)}%` : ''}</span>
            </button>
            <button className="icon-btn" title={t('Delete')} onClick={() => setToDelete(p)}><Icon name="close" size={14} strokeWidth={2} /></button>
          </div>
        ))}
      </div>
      {editing && (
        <ProductModal businessId={business.id} product={editing.id ? editing : null} taxEnabled={taxEnabled} rates={rates} defaultRate={defaultRate}
          onClose={() => setEditing(null)} onSaved={async () => { await refetch(); setEditing(null); }} />
      )}
      {toDelete && (
        <ConfirmModal title={t('Delete product')} message={t('Delete "{name}" from your products? Invoices you already made are not changed.', { name: toDelete.name })}
          confirmLabel={t('Delete')} busy={busy} onCancel={() => setToDelete(null)} onConfirm={remove} />
      )}
    </div>
    </div>
  );
}
