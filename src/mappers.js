export function mapCategory(row) {
  return {
    id: Number(row.id),
    name: row.name,
    nameEn: row.name_en,
    slug: row.slug,
    sortOrder: Number(row.sort_order),
    active: Boolean(row.active)
  };
}

export function mapProduct(row) {
  const price = Number(row.price);
  const originalPrice = row.original_price === null || row.original_price === undefined
    ? null
    : Number(row.original_price);
  const stock = Number(row.stock);
  const discountPercent = originalPrice && originalPrice > price
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : 0;
  return {
    id: Number(row.id),
    name: row.name,
    categoryId: Number(row.category_id),
    category: {
      id: Number(row.category_id),
      name: row.category_name,
      nameEn: row.category_name_en,
      slug: row.category_slug
    },
    shortDesc: row.short_desc,
    description: row.description,
    price,
    originalPrice,
    discountPercent,
    image: row.image,
    images: Array.isArray(row.images) ? row.images : (row.image ? [row.image] : []),
    stock,
    inStock: stock > 0,
    availability: stock > 0 ? 'in_stock' : 'out_of_stock',
    featured: Boolean(row.featured),
    active: Boolean(row.active),
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const PRODUCT_SELECT = `
  SELECT p.*, c.name AS category_name, c.name_en AS category_name_en, c.slug AS category_slug
  FROM products p
  JOIN categories c ON c.id = p.category_id
`;

export function mapBanner(row) {
  return {
    id: Number(row.id),
    badge: row.badge,
    title: row.title,
    subtitle: row.subtitle,
    ctaText: row.cta_text,
    ctaLink: row.cta_link,
    image: row.image,
    sortOrder: Number(row.sort_order),
    active: Boolean(row.active),
    createdAt: row.created_at
  };
}

export function mapReview(row) {
  return {
    id: Number(row.id),
    name: row.name,
    photo: row.photo,
    rating: Number(row.rating),
    text: row.text,
    productName: row.product_name,
    sortOrder: Number(row.sort_order),
    active: Boolean(row.active),
    featured: Boolean(row.featured),
    createdAt: row.created_at
  };
}

export function mapOrderItem(row) {
  return {
    id: Number(row.id),
    productId: row.product_id === null ? null : Number(row.product_id),
    name: row.name,
    price: Number(row.price),
    qty: Number(row.qty),
    image: row.image,
    lineTotal: Number(row.line_total)
  };
}

export function mapOrder(row, items = []) {
  return {
    id: Number(row.id),
    orderCode: row.order_code,
    customerName: row.customer_name,
    phone: row.phone,
    address: row.address,
    note: row.note,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentNumber: row.payment_number,
    paymentTrx: row.payment_trx,
    paymentStatus: row.payment_status,
    status: row.status,
    internalNote: row.internal_note || '',
    items: items.map(mapOrderItem),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapCustomOrder(row) {
  return {
    id: Number(row.id),
    requestCode: row.request_code,
    name: row.name,
    phone: row.phone,
    productType: row.product_type,
    description: row.description,
    referenceImage: row.reference_image,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapContactMessage(row) {
  return {
    id: Number(row.id),
    name: row.name,
    phone: row.phone,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at
  };
}
