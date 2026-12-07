export type EventType = "activity" | "network_traffic";

export interface EventStream {
  id: number;
  account_id: string;
  // Set by the user to tell several integrations of one platform apart.
  name?: string;
  enabled: boolean;
  platform: string;
  created_at: Date;
  updated_at: Date;
  // Empty or missing means every event type is sent.
  event_types?: EventType[];
  config: {
    url?: string;
    headers?: string;
    body_template?: string;
    api_key: string;
    api_url: string;
  };
}

export enum AuthType {
  None = "none",
  Basic = "basic",
  Bearer = "bearer",
  Custom = "custom",
}
