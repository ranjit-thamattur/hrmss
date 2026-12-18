import { useCallback, useEffect, useState } from 'react';
import { readState, saveState, storageKey } from './model.js';
export function useAttendanceLeave(tenantId) {
  const [loaded, setLoaded] = useState(() => {
    try { return readState(tenantId, window.localStorage); }
    catch { return readState(tenantId, { getItem() { throw new Error(); } }); }
  });
  useEffect(() => {
    const load = event => {
      if (event && event.key && event.key !== storageKey(tenantId)) return;
      try { setLoaded(readState(tenantId, window.localStorage)); } catch { /* Preserve the last snapshot. */ }
    };
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, [tenantId]);
  const commit = useCallback(next => {
    if (!loaded.writable) throw new Error(loaded.error);
    saveState(next, loaded.state.revision, window.localStorage);
    setLoaded({ state: next, error: '', writable: true });
  }, [loaded]);
  return { ...loaded, commit };
}
