import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { api } from '../lib/api';

// Repeating items of one kind ('income' | 'expense'). Also asks the server to create anything that
// became due, so the lists are current when a page opens.
export function useRecurring(businessId, kind) {
  const [items, setItems] = useState([]);

  const refetch = useCallback(async () => {
    if (!businessId) return;
    const { data, error } = await supabase.from('recurring_items').select('*').eq('business_id', businessId).eq('kind', kind).order('name', { ascending: true });
    if (!error) setItems(data || []);
  }, [businessId, kind]);

  // onCreated: called when the server made new entries, so the page can reload its list.
  const sync = useCallback(async (onCreated) => {
    try {
      const { created } = await api.runRecurring(businessId);
      if (created > 0 && onCreated) await onCreated();
    } catch (e) { /* offline or not deployed yet: the lists simply stay as they are */ }
    await refetch();
  }, [businessId, refetch]);

  useEffect(() => { refetch(); }, [refetch]);
  return { items, refetch, sync };
}
