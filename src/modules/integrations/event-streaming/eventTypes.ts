import { EventType } from "@/interfaces/EventStream";

export const EVENT_TYPES: {
  value: EventType;
  label: string;
  description: string;
}[] = [
  {
    value: "activity",
    label: "Activity",
    description: "Audit events, such as peers added or policies changed.",
  },
  {
    value: "network_traffic",
    label: "Network traffic",
    description: "Connection events from peers with traffic logging enabled.",
  },
];

const ALL = EVENT_TYPES.map((t) => t.value);

/** The API sends an empty or missing list to mean every type. */
export const fromApiEventTypes = (types?: EventType[]): EventType[] =>
  types?.length ? ALL.filter((t) => types.includes(t)) : ALL;

/** Every type selected is sent as an empty list, so new types are included later. */
export const toApiEventTypes = (selected: EventType[]): EventType[] =>
  ALL.every((t) => selected.includes(t)) ? [] : selected;

export const sendsEventType = (
  types: EventType[] | undefined,
  type: EventType,
) => fromApiEventTypes(types).includes(type);

/** Up to `max` pills; past that, the first `max - 1` and a "+N" pill for the rest. */
export const pillsWithOverflow = (labels: string[], max = 3): string[] =>
  labels.length <= max
    ? labels
    : [...labels.slice(0, max - 1), `+${labels.length - (max - 1)}`];
