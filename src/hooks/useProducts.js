import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { readCache, writeCache } from '../lib/offlineCache';

// The products and services list of one business (read directly; writes go through the server).
export function useProducts(businessId) {
  const key = `products:${businessId}`;
  const [products, setProducts] = useState(() => readCache(key)?.data || []);
  const [loading, setLoading] = useState(() => !readCache(key));

  const refetch = useCallback(async () => {
    if (!businessId) return;
    const { data, error } = await supabase.from('products').select('*').eq('business_id', businessId).order('name', { ascending: true });
    if (error) {
      console.error('Failed to load products:', error);
    } else {
      setProducts(data || []);
      writeCache(key, data || []);
    }
    setLoading(false);
  }, [businessId, key]);

  useEffect(() => { refetch(); }, [refetch]);
  return { products, loading, refetch };
}
