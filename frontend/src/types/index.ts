export type SupportedLang = 'fr' | 'en' | 'zh';

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  client_code: string;
  avatar_url?: string | null;
  default_delivery_address: string;
  preferred_language: SupportedLang;
}

export type ColisStatus =
  | 'pending_reception'
  | 'received'
  | 'quoted'
  | 'grouped'
  | 'loading'
  | 'departed'
  | 'in_transit'
  | 'arrived'
  | 'delivered';

export type ColisCategory =
  | 'electronics'
  | 'clothing'
  | 'shoes'
  | 'cosmetics'
  | 'food'
  | 'construction'
  | 'toys'
  | 'appliances'
  | 'other';

export interface TimelineStep {
  step: ColisStatus;
  completed_at?: string | null;
  status: 'done' | 'current' | 'pending';
}

export interface Colis {
  id: string;
  tracking_number: string;
  description: string;
  category: ColisCategory;
  status: ColisStatus;
  transport_mode: 'air' | 'sea';
  photos: string[];
  weight_real: number;
  weight_volumetric: number;
  dimensions: { l: number; w: number; h: number };
  declared_value: number;
  currency: 'CNY' | 'USD';
  supplier_name: string;
  platform: string;
  order_ref?: string;
  insurance_enabled: boolean;
  groupage_id?: string | null;
  container_number?: string | null;
  estimated_arrival?: string | null;
  timeline: TimelineStep[];
  devis_url?: string | null;
  facture_url?: string | null;
  created_at: string;
}

export interface Groupage {
  id: string;
  container_number: string;
  mode: 'air' | 'sea';
  departure_date: string;
  estimated_arrival: string;
  status: 'loading' | 'departed' | 'in_transit' | 'arrived';
  colis_ids: string[];
  origin_port: string;
  destination_port: string;
}

export interface AppNotification {
  id: string;
  type: ColisStatus;
  tracking_number: string;
  message_key: string;
  read: boolean;
  created_at: string;
  colis_id?: string | null;
}
