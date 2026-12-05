export function watchUsCollection({ subscribe, cached, reconcileRemote, readLocal, onChange, onLoading }) {
  let revision = 0;
  let active = true;
  async function refresh(remote, reconcile) {
    const request = ++revision;
    if (reconcile) await reconcileRemote(remote).catch(() => {});
    const local = await readLocal().catch(() => []);
    if (!active || request !== revision) return;

    const pendingById = new Map(local.map((item) => [item.id, item]));
    const merged = [];
    for (const item of remote) {
      const localItem = pendingById.get(item.id);
      pendingById.delete(item.id);
      if (!localItem?.deletedAt) {
        merged.push(localItem?.syncStatus === 'LOCAL_PENDING' ? localItem : item);
      }
    }
    for (const item of pendingById.values()) {
      if (!item.deletedAt && item.syncStatus === 'LOCAL_PENDING') merged.unshift(item);
    }
    onChange(merged);
    onLoading(false);
  }

  onLoading(true);
  refresh(cached(), false);
  const unsubscribe = subscribe((items) => refresh(items, true));
  return () => {
    active = false;
    unsubscribe?.();
  };
}
