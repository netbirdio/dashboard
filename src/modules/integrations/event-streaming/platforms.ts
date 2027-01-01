import { StaticImageData } from "next/image";
import { englishTranslations, type MessageId } from "@/i18n/translate";
import datadogLogo from "@/assets/integrations/datadog.png";
import firehoseLogo from "@/assets/integrations/firehose.png";
import genericHttpLogo from "@/assets/integrations/generic-http.png";
import s3Logo from "@/assets/integrations/s3.svg";
import { EventStream } from "@/interfaces/EventStream";

export const PLATFORMS = {
  generic_http: {
    label: "Generic HTTP",
    description: "Send events to any HTTPS endpoint",
    labelId: "integrations.streamingPlatformGenericHttpLabel",
    descriptionId: "integrations.streamingPlatformGenericHttpDescription",
    logo: genericHttpLogo,
  },
  datadog: {
    label: "Datadog",
    description: "Send events to Datadog Logs",
    labelId: "integrations.streamingPlatformDatadogLabel",
    descriptionId: "integrations.streamingPlatformDatadogDescription",
    logo: datadogLogo,
  },
  s3: {
    label: "Amazon S3",
    description: "Archive events to an S3 bucket",
    labelId: "integrations.streamingPlatformS3Label",
    descriptionId: "integrations.streamingPlatformS3Description",
    logo: s3Logo,
  },
  firehose: {
    label: "Amazon Data Firehose",
    description: "Deliver events to a Firehose stream",
    labelId: "integrations.streamingPlatformFirehoseLabel",
    descriptionId: "integrations.streamingPlatformFirehoseDescription",
    logo: firehoseLogo,
  },
} satisfies Record<
  string,
  {
    label: string;
    description: string;
    // labelId / descriptionId are what the UI passes to the translator. The
    // English label / description stay for fallbacks and pure helpers.
    labelId: MessageId;
    descriptionId: MessageId;
    logo: StaticImageData;
  }
>;

export type Platform = keyof typeof PLATFORMS;

/** The order platforms are listed in when every platform is shown. */
export const PLATFORM_ORDER: Platform[] = [
  "datadog",
  "s3",
  "firehose",
  "generic_http",
];

/** The platform's label for display. Without a translator it stays English,
 *  which is also what unnamed integrations fall back to as their name. */
export const platformLabel = (
  platform: string,
  t = englishTranslations,
): string => {
  const entry = PLATFORMS[platform as Platform];
  return entry ? t(entry.labelId) : platform;
};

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

/** Whether a provider streams, and its status line, from its sinks. The
 *  translator is optional so the pure English shape stays testable. */
export const providerStatus = (
  streams: Pick<EventStream, "enabled">[],
  t = englishTranslations,
) => {
  const active = streams.filter((s) => s.enabled).length;
  if (!streams.length)
    return { on: false, text: t("integrations.streamingStatusNotConfigured") };
  if (!active)
    return {
      on: false,
      text: t("integrations.streamingStatusDisabled", {
        count: streams.length,
      }),
    };
  return {
    on: true,
    text: t("integrations.streamingStatusEnabled", {
      active,
      count: streams.length,
    }),
  };
};
