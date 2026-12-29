import { StaticImageData } from "next/image";
import datadogLogo from "@/assets/integrations/datadog.png";
import firehoseLogo from "@/assets/integrations/firehose.png";
import genericHttpLogo from "@/assets/integrations/generic-http.png";
import s3Logo from "@/assets/integrations/s3.svg";
import { EventStream } from "@/interfaces/EventStream";

export const PLATFORMS = {
  generic_http: {
    label: "Generic HTTP",
    description: "Send events to any HTTPS endpoint",
    logo: genericHttpLogo,
  },
  datadog: {
    label: "Datadog",
    description: "Send events to Datadog Logs",
    logo: datadogLogo,
  },
  s3: {
    label: "Amazon S3",
    description: "Archive events to an S3 bucket",
    logo: s3Logo,
  },
  firehose: {
    label: "Amazon Data Firehose",
    description: "Deliver events to a Firehose stream",
    logo: firehoseLogo,
  },
} satisfies Record<
  string,
  { label: string; description: string; logo: StaticImageData }
>;

export type Platform = keyof typeof PLATFORMS;

/** The order platforms are listed in when every platform is shown. */
export const PLATFORM_ORDER: Platform[] = [
  "datadog",
  "s3",
  "firehose",
  "generic_http",
];

export const platformLabel = (platform: string) =>
  PLATFORMS[platform as Platform]?.label ?? platform;

export const streamName = (stream: Pick<EventStream, "name" | "platform">) =>
  stream.name || platformLabel(stream.platform);

const host = (url?: string) => {
  try {
    return url ? new URL(url).host : undefined;
  } catch {
    return url;
  }
};

/** Sinks by name, A to Z, so a sink keeps its place when switched on or off. */
export const byStreamName = (
  a: Pick<EventStream, "id" | "name" | "platform">,
  b: Pick<EventStream, "id" | "name" | "platform">,
) =>
  streamName(a).localeCompare(streamName(b), undefined, {
    sensitivity: "base",
    numeric: true,
  }) || a.id - b.id;

/** Where an integration sends its events, from its (masked) config. */
export const streamTarget = (
  stream: Pick<EventStream, "platform" | "config">,
): string | undefined => {
  const config = stream.config as Record<string, string | undefined>;
  switch (stream.platform) {
    case "generic_http":
      return config.url;
    case "datadog":
      return host(config.api_url);
    case "s3":
      return config.bucket_name && `s3://${config.bucket_name}`;
    case "firehose":
      return (
        [config.region, config.stream_name].filter(Boolean).join(" / ") ||
        undefined
      );
  }
};

const plural = (n: number) => `${n} ${n === 1 ? "sink" : "sinks"}`;

/** Whether a provider streams, and its status line, from its sinks. */
export const providerStatus = (streams: Pick<EventStream, "enabled">[]) => {
  const active = streams.filter((s) => s.enabled).length;
  if (!streams.length) return { on: false, text: "Not configured" };
  if (!active)
    return { on: false, text: `Disabled · ${plural(streams.length)}` };
  return {
    on: true,
    text: `Enabled · ${active} of ${plural(streams.length)} active`,
  };
};
