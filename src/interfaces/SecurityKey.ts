export interface SecurityKey {
  id: string;
  name: string;
  approved: boolean;
  approved_by?: string;
  created_by: string;
  created_at: Date;
  last_proven_at?: Date;
}

export interface SecurityKeyRegistrationOptions {
  challenge: string;
  rp_id: string;
  rp_name: string;
  user_id: string;
  user_name: string;
  user_display_name: string;
  algorithms: number[];
  exclude_credentials: string[];
  timeout: number;
}

export interface SecurityKeyRequest {
  name: string;
  rp_id: string;
  credential: {
    id: string;
    client_data_json: string;
    attestation_object: string;
  };
}
