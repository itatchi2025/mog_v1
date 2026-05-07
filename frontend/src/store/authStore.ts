import { create } from 'zustand';
import { authApi } from '../api/auth';
import { clearTokens, getAccessToken } from '../api/client';
import type { User, SupportedLang } from '../types';

interface AuthState {
  user: User | null;
  ready: boolean;
  loading: boolean;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: any) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  updateProfile: (p: Partial<User>) => Promise<User>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  ready: false,
  loading: false,
  bootstrap: async () => {
    try {
      const tk = await getAccessToken();
      if (!tk) {
        set({ ready: true });
        return;
      }
      const me = await authApi.me();
      set({ user: me, ready: true });
    } catch {
      await clearTokens();
      set({ user: null, ready: true });
    }
  },
  login: async (email, password) => {
    set({ loading: true });
    try {
      const u = await authApi.login(email, password);
      set({ user: u });
      // Register push token (non-blocking, native only)
      import('../api/push').then(({ registerForPushNotifications }) => {
        registerForPushNotifications().catch(() => {});
      });
      return u;
    } finally {
      set({ loading: false });
    }
  },
  register: async (payload) => {
    set({ loading: true });
    try {
      const u = await authApi.register(payload);
      set({ user: u });
      import('../api/push').then(({ registerForPushNotifications }) => {
        registerForPushNotifications().catch(() => {});
      });
      return u;
    } finally {
      set({ loading: false });
    }
  },
  logout: async () => {
    await authApi.logout();
    set({ user: null });
  },
  setUser: (u) => set({ user: u }),
  updateProfile: async (p) => {
    const u = await authApi.updateMe(p);
    set({ user: u });
    return u;
  },
}));
