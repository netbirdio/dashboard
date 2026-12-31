export interface Account {
  id: string;
  domain: string;
  domain_category: string;
  created_at: string;
  created_by: string;
  settings: {
    extra: {
      peer_approval_enabled: boolean;
      user_approval_required: boolean;
      network_traffic_logs_enabled: boolean;
      network_traffic_packet_counter_enabled: boolean;
      network_traffic_logs_groups: string[];
    };
    peer_login_expiration_enabled: boolean;
    peer_expose_enabled?: boolean;
    peer_expose_groups?: string[];
    peer_login_expiration: number;
    peer_inactivity_expiration_enabled: boolean;
    peer_inactivity_expiration: number;
    groups_propagation_enabled: boolean;
    jwt_groups_enabled: boolean;
    jwt_groups_claim_name: string;
    jwt_allow_groups: string[];
    regular_users_view_blocked: boolean;
    security_key_self_management_enabled?: boolean;
    routing_peer_dns_resolution_enabled: boolean;
    dns_domain: string;
    network_range?: string;
    lazy_connection_enabled: boolean;
    embedded_idp_enabled?: boolean;
    auto_update_version: string;
    auto_update_always: boolean;
    metrics_push_enabled?: boolean;
    pq_mlkem_mode?: PostQuantumMode;
    peer_hostname_collision_rejected?: boolean;
    peer_login_select_account_enabled?: boolean;
    local_auth_disabled?: boolean;
    local_mfa_enabled?: boolean;
    ipv6_enabled_groups?: string[];
    network_range_v6?: string;
    agent_network_only?: boolean;
    dashboard_features?: AccountDashboardFeatures;
  };
  onboarding?: AccountOnboarding;
}

// AccountDashboardFeatures holds per-account dashboard section visibility
// overrides. Omitted keys follow the default dashboard behavior.
export interface AccountDashboardFeatures {
  agent_network?: boolean;
}

export interface AccountOnboarding {
  onboarding_flow_pending: boolean;
  signup_form_pending: boolean;
}

export interface SignInDomain {
  id: string;
  name: string;
  is_primary: boolean;
  validation_token: string;
  validation_status: DomainValidationStatus;
  validation_last_updated: string | null;
  connections?: DomainConnection[];
}

export interface DomainConnection {
  id: string;
  name: string;
}

export enum DomainValidationStatus {
  PENDING = "pending",
  VERIFIED = "verified",
  FAILED = "failed",
}

export type PostQuantumMode = "off" | "permissive" | "strict";
