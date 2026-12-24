import { describe, expect, it } from "vitest";
import {
  fromApiEventTypes,
  pillsWithOverflow,
  sendsEventType,
  toApiEventTypes,
} from "@/modules/integrations/event-streaming/eventTypes";

describe("event types", () => {
  it("reads a missing or empty list (older backend) as the two original types", () => {
    expect(fromApiEventTypes(undefined)).toEqual([
      "activity",
      "network_traffic",
    ]);
    expect(fromApiEventTypes([])).toEqual(["activity", "network_traffic"]);
    expect(sendsEventType([], "network_traffic")).toBe(true);
  });

  it("keeps a subset as it is", () => {
    expect(fromApiEventTypes(["network_traffic"])).toEqual(["network_traffic"]);
    expect(sendsEventType(["activity"], "network_traffic")).toBe(false);
  });

  it("always sends the explicit list, never an empty one for every type", () => {
    expect(toApiEventTypes(["network_traffic", "activity"])).toEqual([
      "activity",
      "network_traffic",
    ]);
    expect(toApiEventTypes(["activity"])).toEqual(["activity"]);
  });

  it("folds more than three pills into a +N pill", () => {
    expect(pillsWithOverflow(["a", "b", "c"])).toEqual(["a", "b", "c"]);
    expect(pillsWithOverflow(["a", "b", "c", "d"])).toEqual(["a", "b", "+2"]);
  });
});
