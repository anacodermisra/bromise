/**
 * BROMISE API Service
 *
 * Provides a thin wrapper around the Express backend REST API.
 * Used by the sync adapter — not called directly by components.
 */

const envBase = (import.meta as any).env?.VITE_API_BASE_URL;
const BASE = envBase
  ? (envBase.endsWith('/api') ? envBase : `${envBase.replace(/\/$/, '')}/api`)
  : '/api';

export function getStoredToken(): string | null {
  return localStorage.getItem('bromise_token');
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem('bromise_token', token);
  } else {
    localStorage.removeItem('bromise_token');
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  
  if (body) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401 && path !== '/auth/google') {
      // Token expired or invalid — clear token
      setStoredToken(null);
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    throw new Error(`API ${method} ${path} → ${res.status}: ${text}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{ status: string; dbPersistent?: boolean }>('GET', '/health'),

  // Auth
  googleAuth: (credential: string) => req<{ token: string; user: any }>('POST', '/auth/google', { credential }),
  getMe: () => req<{ user: any }>('GET', '/auth/me'),

  // Categories
  getCategories: () => req<any[]>('GET', '/categories'),
  createCategory: (data: any) => req<any>('POST', '/categories', data),
  updateCategory: (id: string, data: any) => req<any>('PUT', `/categories/${id}`, data),
  deleteCategory: (id: string, body: { action: string; targetCategoryId?: string }) =>
    req<any>('DELETE', `/categories/${id}`, body),

  // Tasks
  getTasks: () => req<any[]>('GET', '/tasks'),
  createTask: (data: any) => req<any>('POST', '/tasks', data),
  updateTask: (id: string, data: any) => req<any>('PUT', `/tasks/${id}`, data),
  deleteTask: (id: string, date?: string) => req<any>('DELETE', `/tasks/${id}`, { date }),
  finishTask: (id: string, date?: string) => req<any>('POST', `/tasks/${id}/finish`, { date }),

  // Plans
  getPlans: (date?: string) =>
    req<any[]>('GET', date ? `/plans?date=${date}` : '/plans'),
  createPlan: (data: {
    id?: string;
    taskId: string;
    date: string;
    position?: number;
    sourceType?: string;
    startTime?: string;
    endTime?: string;
    durationMinutes?: number;
    timeSlot?: string;
    completed?: boolean;
  }) => req<any>('POST', '/plans', data),
  updatePlan: (id: string, data: {
    startTime?: string | null;
    endTime?: string | null;
    durationMinutes?: number;
    timeSlot?: string | null;
    completed?: boolean;
  }) => req<any>('PUT', `/plans/${id}`, data),
  deletePlan: (id: string) => req<any>('DELETE', `/plans/${id}`),
  reorderPlans: (date: string, orderedTaskIds: string[]) =>
    req<any[]>('PUT', '/plans/reorder', { date, orderedTaskIds }),

  // Completions
  getCompletions: (date?: string) =>
    req<any[]>('GET', date ? `/completions?date=${date}` : '/completions'),
  toggleCompletion: (taskId: string, date: string, completed?: boolean) =>
    req<any>('POST', '/completions/toggle', completed !== undefined ? { taskId, date, completed } : { taskId, date }),

  // Stats
  getStats: (date: string) => req<any>('GET', `/stats?date=${date}`),
  getStreak: () => req<any>('GET', '/stats/streak'),
  getHeatmap: (days?: number) =>
    req<any[]>('GET', `/stats/heatmap${days ? `?days=${days}` : ''}`),

  // Export / Import / Merge / Reset
  exportData: () => fetch(`${BASE}/export`, { headers: getStoredToken() ? { Authorization: `Bearer ${getStoredToken()}` } : {} }).then(r => r.json()),
  importData: (data: any) => req<any>('POST', '/import', data),
  mergeData: (data: any) => req<any>('POST', '/sync/merge', data),
  resetSeed: () => req<any>('POST', '/seed/reset', {}),

  // User Rooms (Gym & Study Cross-Device Sync)
  getUserRooms: () => req<{ gymSchedule: any; studyBooks: any }>('GET', '/user/rooms'),
  saveUserRooms: (data: { gymSchedule?: any; studyBooks?: any }) => req<{ ok: boolean }>('POST', '/user/rooms', data),
};
