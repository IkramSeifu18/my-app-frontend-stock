import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';

import authMock from '@/app/mock/auth.json';
import itemsMock from '@/app/mock/items.json';
import locationsMock from '@/app/mock/locations.json';
import stockMock from '@/app/mock/stock.json';
import uomMock from '@/app/mock/uom.json';
import variantsMock from '@/app/mock/variants.json';

export const API_URL = 'https://api.robostock.cloud';

// =================================
// DATA SOURCE SWITCH ('api' | 'local')
// =================================
export let DATA_SOURCE: 'api' | 'local' = 'api';

// Automatically fall back to local mock JSONs if server returns 502/503/504 or network fails
export const AUTO_FALLBACK_TO_LOCAL = false;

export function setDataSource(source: 'api' | 'local') {
  DATA_SOURCE = source;
  console.log(`[DataSource] Switched to: ${source.toUpperCase()}`);
}

export function getDataSource() {
  return DATA_SOURCE;
}

// =================================
// AUTH TOKENS (SECURE STORE)
// =================================

let accessToken: string | null = null;
let refreshToken: string | null = null;

const ACCESS_TOKEN_KEY = 'robotech_access_token';
const REFRESH_TOKEN_KEY = 'robotech_refresh_token';

export async function setAuthTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;

  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, access),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refresh),
  ]);
}

export async function restoreAuthTokens() {
  try {
    const [savedAccess, savedRefresh] = await Promise.all([
      SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
    ]);

    accessToken = savedAccess;
    refreshToken = savedRefresh;

    return {
      accessToken: savedAccess,
      refreshToken: savedRefresh,
    };
  } catch (error) {
    console.log('Could not restore authentication tokens:', error);

    accessToken = null;
    refreshToken = null;

    return {
      accessToken: null,
      refreshToken: null,
    };
  }
}

export function getAccessToken() {
  return accessToken;
}

export function getRefreshToken() {
  return refreshToken;
}

export async function clearAuthTokens() {
  accessToken = null;
  refreshToken = null;

  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

// =================================
// LOG REDACTION HELPER
// =================================

const redactSensitiveData = (data: any): any => {
  if (Array.isArray(data)) {
    return data.map(redactSensitiveData);
  }

  if (data && typeof data === 'object') {
    return Object.fromEntries(
      Object.entries(data).map(([key, value]) => {
        if (/token|password|secret|cookie|authorization/i.test(key)) {
          return [key, '[REDACTED]'];
        }

        return [key, redactSensitiveData(value)];
      })
    );
  }

  return data;
};

// =================================
// IN-MEMORY STATE FOR LOCAL CRUD
// =================================

let localItems = [...itemsMock.data.items];
let localVariants = [...variantsMock.data];
let localLocations = [...locationsMock.locations];
let localUoms = [...uomMock.data];

async function handleLocalRequest(
  endpoint: string,
  method: string,
  body?: any
) {
  await new Promise((resolve) => setTimeout(resolve, 200));

  const [rawPath, queryString] = endpoint.split('?');
  const upperMethod = method.toUpperCase();
  const params = new URLSearchParams(queryString || '');

  console.log(`\n========== LOCAL MOCK [${upperMethod}] ${endpoint} ==========`);

  // POST /login
  if (rawPath === '/login' && upperMethod === 'POST') {
    return authMock.login;
  }

  // GET /me
  if (rawPath === '/me' && upperMethod === 'GET') {
    return authMock.me;
  }

  // GET /items
  if (rawPath === '/items' && upperMethod === 'GET') {
    return {
      message: itemsMock.message,
      data: { items: localItems },
    };
  }

  // POST /items
  if (rawPath === '/items' && upperMethod === 'POST') {
    const newItem = {
      id: `item-${Date.now()}`,
      name: body?.name || 'New Item',
      category: body?.category || 'General',
      variants: [],
    };
    localItems = [newItem, ...localItems];
    return {
      message: 'item created successfully',
      data: newItem,
    };
  }

  // PATCH /items/:id
  if (
    rawPath.startsWith('/items/') &&
    !rawPath.startsWith('/items/variants/') &&
    upperMethod === 'PATCH'
  ) {
    const id = decodeURIComponent(rawPath.replace('/items/', ''));
    localItems = localItems.map((item) =>
      item.id === id
        ? {
            ...item,
            name: body?.name ?? item.name,
            category: body?.category ?? item.category,
          }
        : item
    );
    return { message: 'item updated successfully' };
  }

  // DELETE /items/:id
  if (
    rawPath.startsWith('/items/') &&
    !rawPath.startsWith('/items/variants/') &&
    upperMethod === 'DELETE'
  ) {
    const id = decodeURIComponent(rawPath.replace('/items/', ''));
    localItems = localItems.filter((item) => item.id !== id);
    localVariants = localVariants.filter((v) => v.item_id !== id);
    return { message: 'item deleted successfully' };
  }

  // GET /items/uom
  if (rawPath === '/items/uom' && upperMethod === 'GET') {
    return {
      message: uomMock.message,
      data: localUoms,
    };
  }

  // POST /items/uom
  if (rawPath === '/items/uom' && upperMethod === 'POST') {
    const newUnit = {
      id: `uom-${Date.now()}`,
      organization_id: authMock.me.data.org_id,
      name: body?.name?.trim() || 'Unit',
      abbreviation: body?.abbreviation?.trim() || 'u',
    };
    localUoms = [...localUoms, newUnit];
    return {
      message: 'unit of measurement created successfully',
      data: newUnit,
    };
  }

  // GET /items/variants
  if (rawPath === '/items/variants' && upperMethod === 'GET') {
    return {
      message: variantsMock.message,
      data: localVariants,
    };
  }

  // POST /items/variant
  if (rawPath === '/items/variant' && upperMethod === 'POST') {
    const baseUnit =
      localUoms.find((u) => u.id === body?.base_unit_id) || localUoms[0];
    const bulkUnit =
      localUoms.find((u) => u.id === body?.bulk_unit_id) || localUoms[1];
    const newId = `var-${Date.now()}`;

    const itemVariantSummary = {
      id: newId,
      name: body?.name || 'Variant',
      sku: body?.sku || 'SKU',
      image_url: null,
      price: body?.price ?? 0,
      unit_of_measurement: {
        base: { name: baseUnit.name, id: baseUnit.id },
        bulk: { name: bulkUnit.name, id: bulkUnit.id },
      },
    };

    const fullVariantRecord = {
      variant_id: newId,
      organization_id: authMock.me.data.org_id,
      name: body?.name || 'Variant',
      sku: body?.sku || 'SKU',
      item_id: body?.item_id,
      image_url: null,
      attributes: body?.attributes || [],
      conversion_factor: body?.conversion_factor ?? 1,
      base_unit: baseUnit.id,
      bulk_unit: bulkUnit.id,
    };

    localItems = localItems.map((item) =>
      item.id === body?.item_id
        ? { ...item, variants: [...item.variants, itemVariantSummary] }
        : item
    );
    localVariants = [...localVariants, fullVariantRecord];

    return {
      message: 'variant created successfully',
      data: fullVariantRecord,
    };
  }

  // PATCH /items/variants/:id
  if (rawPath.startsWith('/items/variants/') && upperMethod === 'PATCH') {
    const variantId = decodeURIComponent(
      rawPath.replace('/items/variants/', '')
    );

    const baseUnit = localUoms.find((u) => u.id === body?.base_unit_id);
    const bulkUnit = localUoms.find((u) => u.id === body?.bulk_unit_id);

    localVariants = localVariants.map((v) =>
      v.variant_id === variantId
        ? {
            ...v,
            name: body?.name ?? v.name,
            sku: body?.sku ?? v.sku,
            attributes: body?.attributes ?? v.attributes,
            conversion_factor:
              body?.conversion_factor ?? v.conversion_factor,
            base_unit: body?.base_unit_id ?? v.base_unit,
            bulk_unit: body?.bulk_unit_id ?? v.bulk_unit,
          }
        : v
    );

    localItems = localItems.map((item) => ({
      ...item,
      variants: item.variants.map((v) =>
        v.id === variantId
          ? {
              ...v,
              name: body?.name ?? v.name,
              sku: body?.sku ?? v.sku,
              price: body?.price ?? v.price,
              unit_of_measurement: {
                base: baseUnit
                  ? { id: baseUnit.id, name: baseUnit.name }
                  : v.unit_of_measurement.base,
                bulk: bulkUnit
                  ? { id: bulkUnit.id, name: bulkUnit.name }
                  : v.unit_of_measurement.bulk,
              },
            }
          : v
      ),
    }));

    return {
      message: 'variant updated successfully',
      data: localVariants.find((v) => v.variant_id === variantId),
    };
  }

  // DELETE /items/variants/:id
  if (rawPath.startsWith('/items/variants/') && upperMethod === 'DELETE') {
    const variantId = decodeURIComponent(
      rawPath.replace('/items/variants/', '')
    );

    localVariants = localVariants.filter((v) => v.variant_id !== variantId);
    localItems = localItems.map((item) => ({
      ...item,
      variants: item.variants.filter((v) => v.id !== variantId),
    }));

    return {
      message: 'variant deleted successfully',
      data: null,
    };
  }

  // GET /locations or /storage-points
  if (
    (rawPath === '/locations' || rawPath === '/storage-points') &&
    upperMethod === 'GET'
  ) {
    if (rawPath === '/storage-points') {
      const totalMoney = localLocations.reduce(
        (sum, loc) => sum + (loc.total_money || 0),
        0
      );
      return {
        message: 'Storage points retrieved successfully',
        data: {
          data: localLocations,
          total_storage_point_money: totalMoney,
        },
      };
    }
    return {
      message: 'locations retrieved successfully',
      data: localLocations,
    };
  }

  // POST /locations or /storage-points
  if (
    (rawPath === '/locations' || rawPath === '/storage-points') &&
    upperMethod === 'POST'
  ) {
    const newLoc = {
      id: `loc-${Date.now()}`,
      name: body?.name || 'New Location',
      type: 'Storage Point',
      address: body?.address?.trim() || 'No address provided',
      is_inclusive: body?.is_inclusive ?? true,
      items_stored: 0,
      total_units: 0,
      total_money: 0,
    };
    localLocations = [newLoc, ...localLocations];
    return {
      message: 'location created successfully',
      data: newLoc,
    };
  }

  // PATCH /storage-points/:id
  if (rawPath.startsWith('/storage-points/') && upperMethod === 'PATCH') {
    const id = decodeURIComponent(rawPath.replace('/storage-points/', ''));
    localLocations = localLocations.map((loc) =>
      loc.id === id
        ? {
            ...loc,
            name: body?.name ?? loc.name,
            ...(typeof body?.is_inclusive === 'boolean'
              ? { is_inclusive: body.is_inclusive }
              : {}),
          }
        : loc
    );
    return { message: 'Storage point updated successfully' };
  }

  // DELETE /storage-points/:id
  if (rawPath.startsWith('/storage-points/') && upperMethod === 'DELETE') {
    const id = decodeURIComponent(rawPath.replace('/storage-points/', ''));
    localLocations = localLocations.filter((loc) => loc.id !== id);
    return { message: 'Storage point deleted successfully' };
  }

  // GET /locations/:id/variants
  if (
    rawPath.startsWith('/locations/') &&
    rawPath.endsWith('/variants') &&
    upperMethod === 'GET'
  ) {
    const locationId = decodeURIComponent(
      rawPath.replace('/locations/', '').replace('/variants', '')
    );

    const preset =
      locationsMock.variants_by_location[
        locationId as keyof typeof locationsMock.variants_by_location
      ];

    if (preset) {
      return preset;
    }

    const stockInLocation = stockMock.data.filter(
      (entry) => entry.location.id === locationId
    );

    return {
      message: 'variants retrieved successfully',
      data: stockInLocation,
    };
  }

  // GET /stock (supports ?category=...&location_id=...&variant_id=...&view=aggregated|batch)
  if ((rawPath === '/stock' || rawPath === '/api/stock') && upperMethod === 'GET') {
    const category = params.get('category');
    const locationId = params.get('location_id');
    const variantId = params.get('variant_id');

    const filteredStock = stockMock.data.filter((entry) => {
      if (category && entry.category !== category) return false;
      if (locationId && entry.location.id !== locationId) return false;
      if (variantId && entry.variant.id !== variantId) return false;
      return true;
    });

    return {
      message: stockMock.message,
      data: filteredStock,
    };
  }

  // GET /stock/export (supports ?category=...&location_id=...&variant_id=...&view=aggregated|batch)
  if (
    (rawPath === '/stock/export' || rawPath === '/api/stock/export') &&
    upperMethod === 'GET'
  ) {
    const category = params.get('category');
    const locationId = params.get('location_id');
    const variantId = params.get('variant_id');

    const filteredStock = stockMock.data.filter((entry) => {
      if (category && entry.category !== category) return false;
      if (locationId && entry.location.id !== locationId) return false;
      if (variantId && entry.variant.id !== variantId) return false;
      return true;
    });

    const header =
      'Variant,Category,Location,Base Unit,Base Quantity,Bulk Unit,Bulk Quantity,Total Value';
    const rows = filteredStock.map((s) =>
      [
        `"${s.variant.name.trim().replace(/"/g, '""')}"`,
        `"${s.category.replace(/"/g, '""')}"`,
        `"${s.location.name.replace(/"/g, '""')}"`,
        `"${s.base_measurement.name}"`,
        s.base_measurement.quantity,
        `"${s.bulk_measurement.name}"`,
        s.bulk_measurement.quantity,
        s.total_value,
      ].join(',')
    );

    return `${header}\n${rows.join('\n')}`;
  }

  return {
    message: `No mock handler configured for ${rawPath}`,
    data: [],
  };
}

// =================================
// MAIN API REQUEST FUNCTION
// =================================

export async function apiRequest(
  endpoint: string,
  method: string,
  body?: object
) {
  if (DATA_SOURCE === 'local') {
    return handleLocalRequest(endpoint, method, body);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    // 'X-Client-Type': 'mobile',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  console.log('\n========== API REQUEST ==========');
  console.log('URL:', `${API_URL}${endpoint}`);
  console.log('Method:', method);
  console.log('Bearer token attached:', !!accessToken);
  console.log(
    'Request body:',
    JSON.stringify(redactSensitiveData(body ?? {}), null, 2)
  );

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers,
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });

    if (
      AUTO_FALLBACK_TO_LOCAL &&
      [502, 503, 504].includes(response.status)
    ) {
      console.warn(
        `Server returned ${response.status}. Falling back to local mock JSON...`
      );
      return handleLocalRequest(endpoint, method, body);
    }

    const responseText = await response.text();
    let data: any;

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = responseText;
    }

    console.log('\n========== API RESPONSE ==========');
    console.log('Endpoint:', endpoint);
    console.log('Status:', response.status);
    console.log('Success:', response.ok);
    console.log(
      'Response body:',
      JSON.stringify(redactSensitiveData(data), null, 2)
    );
    console.log('Request ID:', response.headers.get('x-request-id'));
    console.log('==================================\n');

    if (!response.ok) {
      const errorMessage =
        typeof data === 'object' && data !== null
          ? data.detail || data.message || `Request failed: ${response.status}`
          : `Request failed: ${response.status}`;

      throw new Error(errorMessage);
    }

    return data;
  } catch (error) {
    if (AUTO_FALLBACK_TO_LOCAL && error instanceof TypeError) {
      console.warn(
        'Backend unreachable (network error). Falling back to local mock JSON...'
      );
      return handleLocalRequest(endpoint, method, body);
    }

    throw error;
  }
}

// =================================
// FILE DOWNLOAD & SHARE HELPER
// =================================

export async function downloadAndShareExport(
  endpoint: string,
  fallbackFilename = 'stock-export.csv'
) {
  const cacheDir =
    FileSystem.cacheDirectory || FileSystem.documentDirectory || '';

  if (DATA_SOURCE === 'local') {
    const csvContent = await handleLocalRequest(endpoint, 'GET');
    const fileUri = `${cacheDir}${fallbackFilename}`;
    await FileSystem.writeAsStringAsync(fileUri, String(csvContent), {
      encoding: FileSystem.EncodingType.UTF8,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export Stock Report',
      });
    }
    return;
  }

  const headers: Record<string, string> = {
    Accept: '*/*',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const tempUri = `${cacheDir}temp_export_${Date.now()}`;
  const downloadRes = await FileSystem.downloadAsync(
    `${API_URL}${endpoint}`,
    tempUri,
    { headers }
  );

  if (
    AUTO_FALLBACK_TO_LOCAL &&
    [502, 503, 504].includes(downloadRes.status)
  ) {
    const csvContent = await handleLocalRequest(endpoint, 'GET');
    const fallbackUri = `${cacheDir}${fallbackFilename}`;
    await FileSystem.writeAsStringAsync(fallbackUri, String(csvContent), {
      encoding: FileSystem.EncodingType.UTF8,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fallbackUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export Stock Report',
      });
    }
    return;
  }

  if (downloadRes.status < 200 || downloadRes.status >= 300) {
    throw new Error(`Export failed with status ${downloadRes.status}`);
  }

  const contentDisposition =
    downloadRes.headers['Content-Disposition'] ||
    downloadRes.headers['content-disposition'] ||
    '';
  const contentType =
    downloadRes.headers['Content-Type'] ||
    downloadRes.headers['content-type'] ||
    '';

  let filename = fallbackFilename;
  const match = contentDisposition.match(/filename="?([^"]+)"?/i);
  if (match?.[1]) {
    filename = match[1];
  } else if (contentType.includes('epub')) {
    filename = 'stock-export.epub';
  } else if (
    contentType.includes('spreadsheet') ||
    contentType.includes('excel')
  ) {
    filename = 'stock-export.xlsx';
  } else if (contentType.includes('pdf')) {
    filename = 'stock-export.pdf';
  } else if (contentType.includes('csv')) {
    filename = 'stock-export.csv';
  }

  const finalUri = `${cacheDir}${filename}`;
  await FileSystem.deleteAsync(finalUri, { idempotent: true });
  await FileSystem.moveAsync({ from: tempUri, to: finalUri });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(finalUri, {
      mimeType: contentType || undefined,
      dialogTitle: 'Export Stock Report',
    });
  }
}