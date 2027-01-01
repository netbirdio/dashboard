import type { MessageId } from "@/i18n/translate";
import { EventType } from "@/interfaces/EventStream";

export const EVENT_TYPES: {
  value: EventType;
  label: string;
  description: string;
  // labelId / descriptionId are what the UI passes to the translator. The
  // English label / description stay for fallbacks and pure helpers.
  labelId: MessageId;
  descriptionId: MessageId;
}[] = [
  {
    value: "activity",
    label: "Activity",
    description: "Audit events, such as peers added or policies changed.",
    labelId: "integrations.streamingEventTypeActivity",
    descriptionId: "integrations.streamingEventTypeActivityDescription",
  },
  {
    value: "network_traffic",
    label: "Network traffic",
    description: "Connection events from peers with traffic logging enabled.",
    labelId: "integrations.streamingEventTypeNetworkTraffic",
    descriptionId: "integrations.streamingEventTypeNetworkTrafficDescription",
  },
];

const ALL = EVENT_TYPES.map((t) => t.value);

// What an integration sent before it could choose its event types.
const LEGACY: EventType[] = ["activity", "network_traffic"];

/** An integration receives only the types in its list. Only an older backend
 *  sends a missing or empty one, and there it means the two original types. */
export const fromApiEventTypes = (types?: EventType[]): EventType[] =>
  ALL.filter((t) => (types?.length ? types : LEGACY).includes(t));

/** Always the explicit list of selected types, in a fixed order. */
export const toApiEventTypes = (selected: EventType[]): EventType[] =>
  ALL.filter((t) => selected.includes(t));

export const sendsEventType = (
  types: EventType[] | undefined,
  type: EventType,
) => fromApiEventTypes(types).includes(type);

/** Up to `max` pills; past that, the first `max - 1` and a "+N" pill for the rest. */
export const pillsWithOverflow = (labels: string[], max = 3): string[] =>
  labels.length <= max
    ? labels
    : [...labels.slice(0, max - 1), `+${labels.length - (max - 1)}`];
