import type { DashboardListItem } from './dashboard-list';

export const mapLowStockAlerts = (rawAlerts: unknown): DashboardListItem[] => {
  if (!Array.isArray(rawAlerts) || rawAlerts.length === 0) {
    return [];
  }

  return rawAlerts.map((alert: any, idx: number) => {
    const name = String(
      alert?.item_name || alert?.variant_name || alert?.name || `Item ${idx + 1}`
    ).trim();
    const sku = String(alert?.sku || alert?.variant_sku || '—').trim();
    const available =
      alert?.available_qty ?? alert?.current_qty ?? alert?.quantity ?? 0;
    const minimum = alert?.min_threshold ?? alert?.minimum_qty ?? 0;

    return {
      title: name,
      subtitle: `Available: ${available} · Minimum: ${minimum}`,
      icon: 'alert-circle-outline',
      value: 'Low Stock',
      statusColor: '#FEE2E2',
      sku,
      stockText: `${available}/${minimum}`,
    };
  });
};

export const mapRecentActivity = (
  rawSales: unknown,
  rawTransfers: unknown
): DashboardListItem[] => {
  const salesList: DashboardListItem[] = Array.isArray(rawSales)
    ? rawSales.slice(0, 5).map((sale: any) => {
        const itemName = String(sale?.item_name || 'Item').trim();
        const locName = String(sale?.location_name || '').trim();
        const qty = Number(sale?.quantity ?? 0);
        const amount = Number(sale?.total_amount ?? 0);
        const profit = Number(sale?.profit ?? 0);
        const actor = String(
          sale?.user_name || sale?.created_by || 'System'
        ).trim();
        const unitLabel = qty === 1 ? 'unit' : 'units';

        const detailPrefix = locName ? `${locName} - ` : '';
        const detailLine = `${detailPrefix}${amount.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ETB (Profit: ${profit.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ETB)`;

        return {
          title: `${actor} sold ${qty} ${unitLabel} of ${itemName}`,
          subtitle: detailLine,
          icon: 'cart-outline',
          statusColor: '#D9F7ED',
          actor,
          actionText: `sold ${qty} ${unitLabel} of ${itemName}`,
          detailLine,
          timeText: String(sale?.created_at || ''),
        };
      })
    : [];

  const transferList: DashboardListItem[] = Array.isArray(rawTransfers)
    ? rawTransfers.slice(0, 5).map((tr: any) => {
        const itemName = String(tr?.item_name || 'Item').trim();
        const locName = String(
          tr?.to_location_name || tr?.location_name || ''
        ).trim();
        const qty = Number(tr?.quantity ?? 0);
        const actor = String(
          tr?.user_name || tr?.created_by || 'System'
        ).trim();
        const unitLabel = qty === 1 ? 'unit' : 'units';
        const detailLine = locName
          ? `Destination: ${locName}`
          : 'Stock transfer';

        return {
          title: `${actor} transferred ${qty} ${unitLabel} of ${itemName}`,
          subtitle: detailLine,
          icon: 'swap-horizontal-outline',
          statusColor: '#EEE7FF',
          actor,
          actionText: `transferred ${qty} ${unitLabel} of ${itemName}`,
          detailLine,
          timeText: String(tr?.created_at || ''),
        };
      })
    : [];

  return [...salesList, ...transferList];
};