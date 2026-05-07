import { api } from './client';
import type { Colis, Groupage, AppNotification } from '../types';

export const colisApi = {
  async list(): Promise<Colis[]> {
    const { data } = await api.get('/colis');
    return data;
  },
  async get(id: string): Promise<Colis> {
    const { data } = await api.get(`/colis/${id}`);
    return data;
  },
  async create(payload: Partial<Colis> & any): Promise<Colis> {
    const { data } = await api.post('/colis', payload);
    return data;
  },
  async kpi() {
    const { data } = await api.get('/stats/kpi');
    return data as { pending: number; warehouse: number; transit: number; delivered: number };
  },
};

export const groupagesApi = {
  async list(): Promise<Groupage[]> {
    const { data } = await api.get('/groupages');
    return data;
  },
  async next(): Promise<{ sea?: Groupage | null; air?: Groupage | null }> {
    const { data } = await api.get('/groupages/next/info');
    return data;
  },
};

export const notifsApi = {
  async list(): Promise<AppNotification[]> {
    const { data } = await api.get('/notifications');
    return data;
  },
  async markRead(id: string) {
    await api.post(`/notifications/${id}/read`);
  },
  async markAllRead() {
    await api.post('/notifications/read-all');
  },
};
