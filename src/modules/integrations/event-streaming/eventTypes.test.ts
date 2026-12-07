import { describe, expect, it } from "vitest";
import {
  fromApiEventTypes,
  pillsWithOverflow,
  sendsEventType,
  toApiEventTypes,
} from "@/modules/integrations/event-streaming/eventTypes";

describe("event types", () => {
  it("reads a missing or empty list as every type", () => {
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

  it("sends every type as an empty list", () => {
    expect(toApiEventTypes(["network_traffic", "activity"])).toEqual([]);
    expect(toApiEventTypes(["activity"])).toEqual(["activity"]);
  });

  it("folds more than three pills into a +N pill", () => {
    expect(pillsWithOverflow(["a", "b", "c"])).toEqual(["a", "b", "c"]);
    expect(pillsWithOverflow(["a", "b", "c", "d"])).toEqual(["a", "b", "+2"]);
  });
});
