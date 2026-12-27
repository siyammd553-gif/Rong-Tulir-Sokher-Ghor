import { db } from './db.js';

export function logActivity(admin, action, entityType = '', entityId = '', details = '') {
  try {
    db.prepare(`
      INSERT INTO admin_activity_logs (admin_id, admin_name, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      admin?.id ? Number(admin.id) : null,
      admin?.name || admin?.email || admin?.username || 'Admin',
      String(action || '').slice(0, 80),
      String(entityType || '').slice(0, 60),
      String(entityId ?? '').slice(0, 80),
      String(details || '').slice(0, 500)
    );
  } catch (error) {
    console.warn('Could not write activity log:', error.message);
  }
}

export function mapActivityLog(row) {
  return {
    id: row.id,
    adminId: row.admin_id,
    adminName: row.admin_name,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details: row.details,
    createdAt: row.created_at
  };
}
