export type PermissionKey =
  | 'appts'
  | 'register'
  | 'queue'
  | 'rxdraft'
  | 'billing'
  | 'reports'
  | 'admin';

export type LinkStatus = 'active' | 'pending' | 'revoked';

export interface Chamber {
  id: string;
  name: string;
  city: string;
  address: string;
  schedule: string;
  doctorId?: string;
}

export interface DoctorProfile {
  id: string;
  name: string;
  spec: string;
  init: string;
  grad: string;
}

export interface PermissionDef {
  key: PermissionKey;
  label: string;
  desc: string;
}

export interface DoctorAssistantLink {
  doctorId: string;
  chamberIds: string[];
  perms: PermissionKey[];
  status: LinkStatus;
}

export interface AssistantProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  init: string;
  grad: string;
  links: DoctorAssistantLink[];
}

export interface AssistantContext {
  assistantId: string;
  doctorId: string;
  chamberId: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: 'doctor' | 'assistant' | 'admin';
  action: string;
  target?: string;
  detail?: string;
}
