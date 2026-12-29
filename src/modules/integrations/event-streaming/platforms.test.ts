import { describe, expect, it } from "vitest";
import {
  byStreamName,
  providerStatus,
  streamName,
  streamTarget,
} from "@/modules/integrations/event-streaming/platforms";

const config = (c: Record<string, string>) =>
  ({ api_key: "", api_url: "", ...c }) as never;

describe("streamTarget", () => {
  it("shows the Datadog intake host, not the full URL", () => {
    expect(
      streamTarget({
        platform: "datadog",
        config: config({
          api_url: "https://http-intake.logs.datadoghq.eu/api/v2/logs",
        }),
      }),
    ).toBe("http-intake.logs.datadoghq.eu");
  });

  it("keeps a value that is not a URL", () => {
    expect(
      streamTarget({
        platform: "datadog",
        config: config({ api_url: "****" }),
      }),
    ).toBe("****");
  });

  it("skips missing Firehose parts", () => {
    expect(
      streamTarget({
        platform: "firehose",
        config: config({ stream_name: "flows" }),
      }),
    ).toBe("flows");
    expect(
      streamTarget({ platform: "firehose", config: config({}) }),
    ).toBeUndefined();
  });
});

describe("streamName", () => {
  it("falls back to the platform label", () => {
    expect(streamName({ platform: "s3" })).toBe("Amazon S3");
    expect(streamName({ platform: "s3", name: "Audit archive" })).toBe(
      "Audit archive",
    );
  });
});

describe("providerStatus", () => {
  it("counts the active sinks of an enabled provider", () => {
    expect(providerStatus([])).toEqual({ on: false, text: "Not configured" });
    expect(providerStatus([{ enabled: false }])).toEqual({
      on: false,
      text: "Disabled · 1 sink",
    });
    expect(
      providerStatus([
        { enabled: true },
        { enabled: false },
        { enabled: true },
      ]),
    ).toEqual({ on: true, text: "Enabled · 2 of 3 sinks active" });
  });
});

describe("byStreamName", () => {
  it("sorts by name, ignoring case and whether the sink is on", () => {
    const sinks = [
      { id: 1, platform: "datadog", name: "security team", enabled: true },
      { id: 2, platform: "datadog", name: "Datadog US", enabled: false },
      { id: 3, platform: "datadog", name: "Datadog EU", enabled: true },
    ];
    expect(sinks.sort(byStreamName).map((s) => s.id)).toEqual([3, 2, 1]);
  });
});
