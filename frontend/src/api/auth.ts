import { api, saveTokens, clearTokens } from './client';
import type { User, SupportedLang } from '../types';

export const authApi = {
  async login(email: string, password: string) {
    const { data } = await api.post('/auth/login', { email, password });
    await saveTokens(data.access, data.refresh);
    return data.user as User;
  },
  async register(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    city: string;
    preferred_language: SupportedLang;
  }) {
    const { data } = await api.post('/auth/register', payload);
    await saveTokens(data.access, data.refresh);
    return data.user as User;
  },
  async me() {
    const { data } = await api.get('/auth/me');
    return data as User;
  },
  async updateMe(payload: Partial<User>) {
    const { data } = await api.put('/auth/me', payload);
    return data as User;
  },
  async forgotPassword(email: string) {
    const { data } = await api.post('/auth/forgot-password', { email });
    return data as { ok: boolean; dev_code?: string };
  },
  async verifyOtp(email: string, code: string) {
    const { data } = await api.post('/auth/verify-otp', { email, code });
    return data;
  },
  async resetPassword(email: string, code: string, new_password: string) {
    const { data } = await api.post('/auth/reset-password', { email, code, new_password });
    return data;
  },
  async logout() {
    await clearTokens();
  },
};
