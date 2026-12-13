export type UserRole = 'SUPERADMIN' | 'ADMIN' | 'CALLER';
export type PayoutCycle = 'WEEKLY' | 'MONTHLY';
export type LeadStatus =
  | 'NEW'
  | 'INTERESTED_WA'
  | 'HIGH_TICKET_GROUP'
  | 'MEETING_BOOKED'
  | 'CALLBACK'
  | 'NOT_INTERESTED'
  | 'NO_ANSWER'
  | 'CLOSED_WON';

export type ServicePillar = 'BRAND_IDENTITY' | 'WEB_INFRASTRUCTURE' | 'SOFTWARE_APPS';

export type ServiceVariant =
  | 'VECTORIAL_MARK'
  | 'SYSTEM_IDENTITY_MATRIX'
  | 'INDUSTRIAL_LIVERY_MATRIX'
  | 'DIGITAL_NEXUS_CORE'
  | 'ENTERPRISE_GRID'
  | 'SYNAPSE_B2B_SUITE'
  | 'MOBILE_UTILITY'
  | 'CORE_ANDROID_RUNTIME'
  | 'PROGRESSIVE_EDGE_PWA'
  | 'FULL_STACK_APPLICATION';

export interface WorkspaceUser {
  id: string;
  name: string;
  mobile_number: string;
  role: UserRole;
  payout_cycle: PayoutCycle;
  payout_destination_masked?: string | null;
  daily_quota: number;
  base_salary_override?: number | null;
  is_active: boolean;
  must_change_pin: boolean;
  failed_pin_attempts: number;
  is_locked: boolean;
  reveals_last_hour?: number;
  dials_today?: number;
  assigned_total?: number;
  unpaid_commission?: number;
}

export interface WorkspaceLead {
  id: string;
  business_name: string;
  contact_person: string;
  phone_number: string;
  phone_masked?: string;
  city: string;
  category: string;
  source: 'DRIP_POOL' | 'SELF_SOURCED';
  reference_code: string;
  assigned_to: string | null;
  released_date: string | null;
  status: LeadStatus;
  service_pitched: ServicePillar | null;
  service_variant: ServiceVariant | null;
  mockup_agreed: boolean;
  whatsapp_consent?: boolean;
  is_verified_handoff?: boolean;
  mockup_direction: string | null;
  review_window: string | null;
  estimated_budget: string | null;
  notes: string | null;
  is_canary?: boolean;
  deal_value: number;
  collected_amount: number;
  payout_status: 'UNPAID' | 'PARTIAL_PAID' | 'PAID';
  updated_at: string;
  assignee?: { id: string; name: string; mobile_number: string; payout_cycle?: PayoutCycle } | null;
  milestones?: PaymentMilestone[];
  whatsapp_url?: string;
  commission_eligible?: boolean;
}

export interface PaymentMilestone {
  id: string;
  lead_id: string;
  caller_id: string;
  stage: 'KICKOFF_50' | 'DELIVERY_50' | 'FULL_100' | 'REFUND_CLAWBACK';
  amount_cleared: number;
  commission_rate: number;
  commission_amount: number;
  utr_ref: string | null;
  cleared_at: string;
  payout_status: 'UNPAID' | 'PAID';
  payout_statement_id: string | null;
}

export const PILLAR_OPTIONS: { key: ServicePillar; label: string }[] = [
  { key: 'BRAND_IDENTITY', label: 'Brand & Industrial Identity' },
  { key: 'WEB_INFRASTRUCTURE', label: 'Web Infrastructure & Engineering' },
  { key: 'SOFTWARE_APPS', label: 'Software & Application Builds' },
];

export const VARIANT_OPTIONS: {
  key: ServiceVariant;
  label: string;
  pillar: ServicePillar;
  priceRange: string;
  highTicket?: boolean;
}[] = [
  { key: 'VECTORIAL_MARK', label: 'Vectorial Mark', pillar: 'BRAND_IDENTITY', priceRange: '₹1,999' },
  { key: 'SYSTEM_IDENTITY_MATRIX', label: 'System Identity Matrix', pillar: 'BRAND_IDENTITY', priceRange: '₹5,499' },
  { key: 'INDUSTRIAL_LIVERY_MATRIX', label: 'Industrial Livery Matrix', pillar: 'BRAND_IDENTITY', priceRange: '₹12,499' },
  { key: 'DIGITAL_NEXUS_CORE', label: 'Digital Nexus Core', pillar: 'WEB_INFRASTRUCTURE', priceRange: '₹18,000 – ₹40,000' },
  { key: 'ENTERPRISE_GRID', label: 'Enterprise Grid', pillar: 'WEB_INFRASTRUCTURE', priceRange: '₹45,000 – ₹80,000', highTicket: true },
  { key: 'SYNAPSE_B2B_SUITE', label: 'Synapse B2B Suite', pillar: 'WEB_INFRASTRUCTURE', priceRange: '₹85,000 – ₹1,60,000+', highTicket: true },
  { key: 'MOBILE_UTILITY', label: 'Mobile Utility', pillar: 'SOFTWARE_APPS', priceRange: '₹3,999' },
  { key: 'CORE_ANDROID_RUNTIME', label: 'Core Android Runtime', pillar: 'SOFTWARE_APPS', priceRange: '₹9,999' },
  { key: 'PROGRESSIVE_EDGE_PWA', label: 'Progressive Edge PWA', pillar: 'SOFTWARE_APPS', priceRange: '₹3,999' },
  { key: 'FULL_STACK_APPLICATION', label: 'Full-Stack Application', pillar: 'SOFTWARE_APPS', priceRange: '₹9,999' },
];

export const STATUS_OPTIONS: { key: LeadStatus; label: string }[] = [
  { key: 'NEW', label: 'New / Uncalled' },
  { key: 'INTERESTED_WA', label: 'Interested (WhatsApp Mockup)' },
  { key: 'HIGH_TICKET_GROUP', label: 'High-Ticket (3-Way Group)' },
  { key: 'MEETING_BOOKED', label: 'Meeting Booked' },
  { key: 'CALLBACK', label: 'Callback Scheduled' },
  { key: 'NOT_INTERESTED', label: 'Not Interested' },
  { key: 'NO_ANSWER', label: 'No Answer / Switch Off' },
  { key: 'CLOSED_WON', label: 'Closed Won' },
];

export function isHighTicketHint(variant: ServiceVariant | null, budget = ''): boolean {
  if (variant === 'ENTERPRISE_GRID' || variant === 'SYNAPSE_B2B_SUITE') return true;
  const nums = String(budget).replace(/,/g, '').match(/\d+/g);
  if (nums && Math.max(...nums.map((n) => Number(n) || 0)) >= 40000) return true;
  return /40\s*k|45\s*k|50\s*k|60\s*k|75\s*k|80\s*k|1\s*l|lakh/i.test(budget);
}
