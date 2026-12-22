export const cookieName = 'subly_session'
export const accountRoutes = new Set([
  '/api/session',
  '/api/login',
  '/api/logout',
  '/api/password',
  '/api/admin/config',
  '/api/admin/notifications/test',
  '/api/admin/backup/export',
  '/api/admin/backup/preview',
  '/api/admin/backup/restore',
])
export const publicRoutes = new Set(['/api/health', '/api/health/live', '/api/health/ready'])
