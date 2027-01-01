import Badge from "@components/Badge";
import Breadcrumbs from "@components/Breadcrumbs";
import Button from "@components/Button";
import { notify } from "@components/Notification";
import { ToggleSwitch } from "@components/ToggleSwitch";
import { useApiCall } from "@utils/api";
import { cn } from "@utils/helpers";
import {
  ChevronRightIcon,
  ListEnd,
  PlusCircle,
  SquarePenIcon,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import * as React from "react";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { useDialog } from "@/contexts/DialogProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useTheme } from "@/contexts/ThemeProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { EventStream, EventType } from "@/interfaces/EventStream";
import { LockedFeatureOverlay } from "@/modules/billing/locked-feature/LockedFeatureOverlay";
import { canvasDisabledEdgeStroke } from "@/modules/control-center/utils/canvas-theme";
import FirehoseSetup from "@/modules/integrations/event-streaming/amazon/firehose/FirehoseSetup";
import S3Setup from "@/modules/integrations/event-streaming/amazon/s3/S3Setup";
import DatadogSetup from "@/modules/integrations/event-streaming/datadog/DatadogSetup";
import EditStreamModal from "@/modules/integrations/event-streaming/EditStreamModal";
import {
  EVENT_TYPES,
  fromApiEventTypes,
  pillsWithOverflow,
} from "@/modules/integrations/event-streaming/eventTypes";
import { EventTypeBadges } from "@/modules/integrations/event-streaming/EventTypesSelector";
import GenericHTTPModal from "@/modules/integrations/event-streaming/generic-http/GenericHTTPModal";
import {
  byStreamName,
  Platform,
  PLATFORM_ORDER,
  PLATFORMS,
  providerStatus,
  streamName,
  streamTarget,
} from "@/modules/integrations/event-streaming/platforms";

const API = "/integrations/event-streaming";

type Props = {
  data?: EventStream[];
  /** The page title and description, shown above the provider list. */
  intro: React.ReactNode;
};

const BOX = "rounded-md border border-nb-gray-900 bg-nb-gray-940";

/**
 * A list of providers that each open into their own page of sinks.
 * The open provider is kept in local state, there is no route for it yet.
 */
export default function EventStreamingProviders({ data, intro }: Props) {
  const t = useTranslations();
  const [open, setOpen] = useState<Platform>();
  const streamsOf = (id: Platform) =>
    data?.filter((s) => s.platform === id).sort(byStreamName) ?? [];

  if (open)
    return (
      <ProviderDetail
        id={open}
        streams={streamsOf(open)}
        back={() => setOpen(undefined)}
      />
    );

  return (
    <div className={"max-w-[680px]"}>
      <Breadcrumbs>
        <Breadcrumbs.Item
          href={"/integrations"}
          label={t("common.integrations")}
        />
        <Breadcrumbs.Item label={t("common.eventStreaming")} active />
      </Breadcrumbs>
      {intro}
      <LockedFeatureOverlay feature={"EVENT_STREAMING"} opacity={100}>
        <ul className={cn(BOX, "mt-6 p-2 flex flex-col gap-0.5")}>
          {PLATFORM_ORDER.map((id) => {
            const streams = streamsOf(id);
            const status = providerStatus(streams, t);
            const sent = streams.filter((s) => s.enabled || !status.on);
            const types = [
              ...new Set(sent.flatMap((s) => fromApiEventTypes(s.event_types))),
            ] as EventType[];
            return (
              <li key={id}>
                <button
                  disabled={!data}
                  onClick={() => setOpen(id)}
                  className={
                    "w-full flex items-center gap-4 p-3 rounded-md text-left enabled:hover:bg-nb-gray-920 transition-all"
                  }
                >
                  <ProviderLogo id={id} on={data && status.on} />
                  <div className={"grow min-w-0"}>
                    <div className={"text-nb-gray-100 font-medium"}>
                      {t(PLATFORMS[id].labelId)}
                    </div>
                    <div className={"text-sm text-nb-gray-400"}>
                      {!data
                        ? t(PLATFORMS[id].descriptionId)
                        : streams.length
                          ? status.text
                          : `${status.text} · ${t(PLATFORMS[id].descriptionId)}`}
                    </div>
                  </div>
                  {!!types.length && (
                    <div className={cn(!status.on && "opacity-50")}>
                      <EventTypeBadges types={types} />
                    </div>
                  )}
                  {data && (
                    <ChevronRightIcon
                      size={16}
                      className={"text-nb-gray-400 shrink-0"}
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </LockedFeatureOverlay>
    </div>
  );
}

function ProviderDetail({
  id,
  streams,
  back,
}: Readonly<{ id: Platform; streams: EventStream[]; back: () => void }>) {
  const t = useTranslations();
  const { permission } = usePermissions();
  const [adding, setAdding] = useState(false);
  const label = t(PLATFORMS[id].labelId);
  const status = providerStatus(streams, t);

  const addButton = (primary: boolean) => (
    <Button
      variant={primary ? "primary" : "secondary"}
      size={primary ? "sm" : "xs"}
      disabled={!permission.event_streaming.create}
      onClick={() => setAdding(true)}
    >
      <PlusCircle size={14} />
      {t("integrations.streamingSinkAdd")}
    </Button>
  );

  return (
    <div className={"max-w-[680px]"}>
      <Breadcrumbs>
        <button onClick={back}>
          <Breadcrumbs.Item label={t("common.eventStreaming")} />
        </button>
        <Breadcrumbs.Item label={label} active />
      </Breadcrumbs>
      <h1>{label}</h1>

      <div className={cn(BOX, "mt-6 flex items-center gap-4 px-5 py-4")}>
        <ProviderLogo id={id} on={status.on} />
        <div className={"grow min-w-0"}>
          <div className={"text-nb-gray-100 font-medium"}>{label}</div>
          <div className={"text-sm text-nb-gray-400"}>{status.text}</div>
        </div>
        {!!streams.length && (
          <div className={"flex items-center gap-3 text-sm text-nb-gray-400"}>
            {status.on ? t("common.enabled") : t("common.disabled")}
            <ProviderSwitch label={label} streams={streams} on={status.on} />
          </div>
        )}
      </div>

      <div className={"mt-6 mb-3 flex items-center justify-between"}>
        <h2 className={"flex items-center gap-2 text-sm font-medium"}>
          <ListEnd size={15} />
          {t("integrations.streamingSinksTitle")}
          <Badge variant={"gray"} size={"xs"}>
            {streams.length}
          </Badge>
        </h2>
        {!!streams.length && addButton(false)}
      </div>

      {streams.length ? (
        <ul className={cn(BOX, "divide-y divide-nb-gray-900")}>
          {streams.map((s) => (
            <li key={s.id} className={"flex flex-col gap-3 px-5 py-4"}>
              <div className={"flex items-center gap-4"}>
                <div className={"grow min-w-0 text-nb-gray-100 font-medium"}>
                  {streamName(s)}
                </div>
                <SinkSwitch stream={s} />
                <SinkActions stream={s} />
              </div>
              <SinkFlow stream={s} />
            </li>
          ))}
        </ul>
      ) : (
        <div
          className={cn(
            BOX,
            "border-dashed border-nb-gray-800 flex flex-col items-center gap-3 px-6 py-10 text-center",
          )}
        >
          <div className={"text-nb-gray-100 font-medium"}>
            {t("integrations.streamingSinksEmpty")}
          </div>
          <div className={"text-sm text-nb-gray-400 max-w-[380px]"}>
            {t("integrations.streamingSinksEmptyDescription", { name: label })}
          </div>
          <div className={"mt-1"}>{addButton(true)}</div>
        </div>
      )}
      <PlatformSetup platform={id} open={adding} onOpenChange={setAdding} />
    </div>
  );
}

/** Switches every sink of a provider on or off at once. */
function ProviderSwitch({
  label,
  streams,
  on,
}: Readonly<{ label: string; streams: EventStream[]; on: boolean }>) {
  const t = useTranslations();
  const { permission } = usePermissions();
  const { mutate } = useSWRConfig();
  const request = useApiCall<EventStream>(API);

  const toggle = () => {
    const enabled = !on;
    notify({
      title: label,
      description: t(
        enabled
          ? "integrations.streamingSinkEnabled"
          : "integrations.streamingSinkDisabled",
        { name: label },
      ),
      loadingMessage: t(
        enabled
          ? "integrations.streamingSinkEnabling"
          : "integrations.streamingSinkDisabling",
        { name: label },
      ),
      promise: Promise.all(
        streams.map((s) => request.put({ enabled }, `/${s.id}`)),
      ).then(() => mutate(API)),
    });
  };

  return (
    <ToggleSwitch
      checked={on}
      disabled={!permission.event_streaming.update}
      onClick={toggle}
      aria-label={t("integrations.streamingProviderEnableAria", { name: label })}
    />
  );
}

/** Switches one sink on or off without touching its settings. */
function SinkSwitch({ stream }: Readonly<{ stream: EventStream }>) {
  const t = useTranslations();
  const { permission } = usePermissions();
  const { mutate } = useSWRConfig();
  const request = useApiCall<EventStream>(API);
  const label = streamName(stream);

  const toggle = () => {
    const enabled = !stream.enabled;
    notify({
      title: label,
      description: t(
        enabled
          ? "integrations.streamingSinkEnabled"
          : "integrations.streamingSinkDisabled",
        { name: label },
      ),
      loadingMessage: t(
        enabled
          ? "integrations.streamingSinkEnabling"
          : "integrations.streamingSinkDisabling",
        { name: label },
      ),
      promise: request
        .put({ enabled }, `/${stream.id}`)
        .then(() => mutate(API)),
    });
  };

  return (
    <ToggleSwitch
      checked={stream.enabled}
      size={"small"}
      disabled={!permission.event_streaming.update}
      onClick={toggle}
      aria-label={t("integrations.streamingSinkEnableAria", { name: label })}
    />
  );
}

/** Edit and Delete for one sink. */
function SinkActions({ stream }: Readonly<{ stream: EventStream }>) {
  const t = useTranslations();
  const { permission } = usePermissions();
  const { confirm } = useDialog();
  const { mutate } = useSWRConfig();
  const request = useApiCall<EventStream>(API);
  const [editing, setEditing] = useState(false);
  const label = streamName(stream);

  const remove = async () => {
    const choice = await confirm({
      title: t("integrations.streamingSinkDeleteTitle", { name: label }),
      description: t("integrations.streamingSinkDeleteDescription"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      type: "danger",
    });
    if (!choice) return;
    notify({
      title: label,
      description: t("integrations.streamingSinkDeleted", { name: label }),
      loadingMessage: t("integrations.streamingSinkDeleting", { name: label }),
      promise: request.del({}, `/${stream.id}`).then(() => mutate(API)),
    });
  };

  return (
    <div className={"flex gap-1"}>
      <Button
        variant={"default-outline"}
        size={"xs"}
        className={"!px-2"}
        aria-label={t("integrations.streamingSinkEditAria", { name: label })}
        disabled={!permission.event_streaming.update}
        onClick={() => setEditing(true)}
      >
        <SquarePenIcon size={14} className={"shrink-0"} />
      </Button>
      <Button
        variant={"danger-outline"}
        size={"xs"}
        className={"!px-2"}
        aria-label={t("integrations.streamingSinkDeleteAria", { name: label })}
        disabled={!permission.event_streaming.delete}
        onClick={remove}
      >
        <Trash2 size={14} className={"shrink-0"} />
      </Button>
      {stream.platform === "generic_http" ? (
        <GenericHTTPModal
          open={editing}
          onOpenChange={setEditing}
          stream={stream}
        />
      ) : (
        <EditStreamModal
          open={editing}
          onOpenChange={setEditing}
          stream={stream}
        />
      )}
    </div>
  );
}

/** The setup wizard that adds a new sink to the platform. */
function PlatformSetup({
  platform,
  ...props
}: Readonly<{
  platform: Platform;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  switch (platform) {
    case "generic_http":
      return <GenericHTTPModal {...props} />;
    case "datadog":
      return <DatadogSetup {...props} />;
    case "s3":
      return <S3Setup {...props} />;
    case "firehose":
      return <FirehoseSetup {...props} />;
  }
}

/** Destination, then its event types flowing into it along an animated edge. */
function SinkFlow({ stream }: Readonly<{ stream: EventStream }>) {
  const t = useTranslations();
  const { resolvedTheme } = useTheme();
  const types = fromApiEventTypes(stream.event_types);
  const labels = EVENT_TYPES.filter((type) =>
    types.includes(type.value),
  ).map((type) => t(type.labelId));
  return (
    <div className={"flex items-center gap-2 min-w-0"}>
      <div className={"text-sm text-nb-gray-400 font-mono truncate"}>
        {streamTarget(stream)}
      </div>
      {/* The Control Center edge: drawn from the pills to the destination,
          so the shared dash animation runs toward the destination. */}
      <svg
        aria-hidden={true}
        className={"grow basis-0 min-w-8 h-2"}
        style={{ opacity: stream.enabled ? 1 : 0.6 }}
      >
        <line
          x1={"100%"}
          y1={"50%"}
          x2={"0"}
          y2={"50%"}
          strokeWidth={2}
          strokeDasharray={"5, 5"}
          stroke={
            stream.enabled ? "#0e9f6e" : canvasDisabledEdgeStroke(resolvedTheme)
          }
          className={stream.enabled ? "cc-animated-edge" : undefined}
        />
      </svg>
      <div className={"flex gap-2 max-w-[40%] shrink-0 overflow-hidden"}>
        {pillsWithOverflow(labels).map((label) => (
          <Badge key={label} variant={"gray"} size={"xs"}>
            {label}
          </Badge>
        ))}
      </div>
    </div>
  );
}

/** `on` undefined hides the status dot (no data, e.g. unlicensed). */
function ProviderLogo({
  id,
  on,
}: Readonly<{ id: Platform; on?: boolean }>) {
  const t = useTranslations();
  return (
    <div
      className={
        "relative h-10 w-10 shrink-0 flex items-center justify-center rounded-md bg-nb-gray-900/70 p-2 border border-nb-gray-900/70"
      }
    >
      <Image
        src={PLATFORMS[id].logo}
        alt={t(PLATFORMS[id].labelId)}
        className={"rounded-[4px]"}
      />
      {on !== undefined && (
      <span
        aria-hidden={true}
        className={cn(
          "absolute -right-1 -bottom-1 h-2.5 w-2.5 rounded-full border-2 border-nb-gray-940",
          on ? "bg-green-500" : "bg-nb-gray-500",
        )}
      />
      )}
    </div>
  );
}
