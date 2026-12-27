const STORAGE_KEY = 'rt_cart_v1';
const MAX_QTY = 20;

function readCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const map = new Map();
    for (const item of parsed) {
      const id = Number(item?.id);
      const qty = Number(item?.qty);
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty <= 0) continue;
      map.set(id, { id, qty: Math.min(MAX_QTY, (map.get(id)?.qty || 0) + qty) });
    }
    return [...map.values()];
  } catch {
    return [];
  }
}

let items = readCart();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    return;
  }
  for (const listener of listeners) listener();
}

export const cart = {
  getItems() {
    return items.map((item) => ({ ...item }));
  },

  count() {
    return items.reduce((sum, item) => sum + item.qty, 0);
  },

  getQty(id) {
    return items.find((item) => item.id === Number(id))?.qty || 0;
  },

  add(id, qty = 1, stock = MAX_QTY) {
    const productId = Number(id);
    const limit = Math.max(1, Math.min(MAX_QTY, Number(stock) || MAX_QTY));
    const existing = items.find((item) => item.id === productId);
    const before = existing?.qty || 0;
    const nextQty = Math.min(limit, before + Math.max(1, Number(qty) || 1));
    if (existing) existing.qty = nextQty;
    else items.push({ id: productId, qty: nextQty });
    persist();
    return { added: nextQty > before, qty: nextQty, limit };
  },

  setQty(id, qty, stock = MAX_QTY) {
    const productId = Number(id);
    const target = Math.floor(Number(qty) || 0);
    const existing = items.find((item) => item.id === productId);
    if (!existing) return;
    if (target <= 0) {
      items = items.filter((item) => item.id !== productId);
    } else {
      existing.qty = Math.min(MAX_QTY, Math.max(1, Math.min(Number(stock) || MAX_QTY, target)));
    }
    persist();
  },

  remove(id) {
    const productId = Number(id);
    const next = items.filter((item) => item.id !== productId);
    if (next.length === items.length) return;
    items = next;
    persist();
  },

  clear() {
    if (!items.length) return;
    items = [];
    persist();
  },

  prune(validProducts) {
    let changed = false;
    const next = [];
    for (const item of items) {
      const product = validProducts.get(item.id);
      if (!product) {
        changed = true;
        continue;
      }
      if (product.stock > 0 && item.qty > Math.min(MAX_QTY, product.stock)) {
        next.push({ id: item.id, qty: Math.min(MAX_QTY, product.stock) });
        changed = true;
        continue;
      }
      next.push(item);
    }
    if (changed) {
      items = next;
      persist();
    }
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
};
