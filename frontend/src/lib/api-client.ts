const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const API_PREFIX = '/api/v1';

export const getApiUrl = (path: string): string => {
  return `${API_BASE_URL}${API_PREFIX}${path}`;
};

export const getWsUrl = (path: string): string => {
  const wsBase = API_BASE_URL.replace(/^http/, 'ws');
  return `${wsBase}${API_PREFIX}${path}`;
};

export const authStorage = {
  getToken: (): string | null => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('inframind_token');
  },
  setToken: (token: string): void => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('inframind_token', token);
  },
  clearToken: (): void => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('inframind_token');
  },
};

// Helper for making authenticated requests
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = authStorage.getToken();
  
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(getApiUrl(path), {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      // Clear token and redirect to login if session expires
      authStorage.clearToken();
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
    const errText = await response.text();
    let message = 'An error occurred';
    try {
      const parsed = JSON.parse(errText);
      message = parsed.detail || message;
    } catch {
      message = errText || message;
    }
    throw new Error(message);
  }

  // Handle empty responses
  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

export const api = {
  // Authentication
  login: async (email: string, password: string): Promise<{ access_token: string }> => {
    const data = await request<{ access_token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    authStorage.setToken(data.access_token);
    return data;
  },

  register: async (email: string, password: string, fullName?: string): Promise<any> => {
    return request<any>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name: fullName }),
    });
  },

  getMe: async (): Promise<{ id: string; email: string; full_name?: string }> => {
    return request<{ id: string; email: string; full_name?: string }>('/auth/me');
  },

  // Machines
  getMachines: async (): Promise<Array<{
    id: string;
    hostname: string;
    status: string;
    ip_address?: string;
    os_type: string;
    os_version?: string;
    cpu_model?: string;
    cpu_cores?: number;
    ram_total?: number;
    disk_total?: number;
    last_seen?: string;
    created_at: string;
  }>> => {
    return request<any[]>('/machines/');
  },

  getMachineDetails: async (id: string, historyMinutes: number = 60): Promise<{
    machine: {
      id: string;
      hostname: string;
      status: string;
      ip_address?: string;
      os_type: string;
      os_version?: string;
      cpu_model?: string;
      cpu_cores?: number;
      ram_total?: number;
      disk_total?: number;
      last_seen?: string;
      created_at: string;
    };
    processes: Array<{
      pid: number;
      name: string;
      cpu_percent: number;
      memory_percent: number;
      status?: string;
      updated_at: string;
    }>;
    interfaces: Array<{
      interface_name: string;
      ip_address?: string;
      mac_address?: string;
      is_up: boolean;
      updated_at: string;
    }>;
    metrics_summary: Array<{
      timestamp: string;
      cpu_usage: number;
      ram_usage: number;
      disk_usage: number;
      network_in: number;
      network_out: number;
    }>;
  }> => {
    return request<any>(`/machines/${id}?history_minutes=${historyMinutes}`);
  },

  // Metrics
  getHistoricalMetrics: async (id: string, minutes: number = 60): Promise<Array<{
    timestamp: string;
    cpu_usage: number;
    ram_usage: number;
    disk_usage: number;
    network_in: number;
    network_out: number;
  }>> => {
    return request<any[]>(`/metrics/${id}/history?minutes=${minutes}`);
  },
};
