import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { readCache, writeCache } from '../lib/offlineCache';

// Income that is not an invoice (invoices are read through useInvoices).
export function useIncome(businessId) {
  const cacheKey = `income:${businessId}`;
  const [income, setIncome] = useState(() => readCache(cacheKey)?.data || []);
  const [loading, setLoading] = useState(() => !readCache(cacheKey));
  const byDate = (a, b) => (a.income_date < b.income_date ? 1 : -1);

  const refetch = useCallback(async () => {
    if (!businessId) return;
    const { data, error } = await supabase.from('income_entries').select('*').eq('business_id', businessId).order('income_date', { ascending: false });
    if (error) {
      console.error('Failed to load income:', error);
    } else {
      setIncome(data || []);
      writeCache(cacheKey, data || []);
    }
    setLoading(false);
  }, [businessId, cacheKey]);

  useEffect(() => { refetch(); }, [refetch]);

  async function createIncome(fields) {
    const { data, error } = await supabase.from('income_entries').insert({ business_id: businessId, ...fields }).select().single();
    if (error) throw error;
    setIncome((prev) => [data, ...prev].sort(byDate));
    return data;
  }
  async function updateIncome(id, fields) {
    const { data, error } = await supabase.from('income_entries').update(fields).eq('id', id).select().single();
    if (error) throw error;
    setIncome((prev) => prev.map((r) => (r.id === id ? data : r)).sort(byDate));
    return data;
  }
  async function deleteIncome(id) {
    const { error } = await supabase.from('income_entries').delete().eq('id', id);
    if (error) throw error;
    setIncome((prev) => prev.filter((r) => r.id !== id));
  }

  return { income, loading, refetch, createIncome, updateIncome, deleteIncome };
}
