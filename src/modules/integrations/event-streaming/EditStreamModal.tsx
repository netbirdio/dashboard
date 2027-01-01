import Button from "@components/Button";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@components/modal/Modal";
import { notify } from "@components/Notification";
import { GradientFadedBackground } from "@components/ui/GradientFadedBackground";
import { useApiCall } from "@utils/api";
import React, { useState } from "react";
import { useSWRConfig } from "swr";
import { useTranslations } from "@/i18n/LocaleProvider";
import { EventStream, EventType } from "@/interfaces/EventStream";
import {
  fromApiEventTypes,
  toApiEventTypes,
} from "@/modules/integrations/event-streaming/eventTypes";
import { StreamFields } from "@/modules/integrations/event-streaming/EventTypesSelector";
import {
  Platform,
  platformLabel,
  PLATFORMS,
  streamName,
} from "@/modules/integrations/event-streaming/platforms";
import { IntegrationModalHeader } from "@/modules/integrations/IntegrationModalHeader";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stream: EventStream;
};

/** Edits the name and event types of an integration. Credentials are set up again by adding a new one. */
export default function EditStreamModal({
  open,
  onOpenChange,
  stream,
}: Readonly<Props>) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {open && (
        <EditStreamContent stream={stream} onDone={() => onOpenChange(false)} />
      )}
    </Modal>
  );
}

function EditStreamContent({
  stream,
  onDone,
}: Readonly<{ stream: EventStream; onDone: () => void }>) {
  const t = useTranslations();
  const { mutate } = useSWRConfig();
  const request = useApiCall<EventStream>(
    "/integrations/event-streaming",
    true,
  );
  const [name, setName] = useState(streamName(stream));
  const [eventTypes, setEventTypes] = useState<EventType[]>(
    fromApiEventTypes(stream.event_types),
  );
  // Translated label for headings and notifications. Unnamed integrations
  // still fall back to the English platform label when saved, since that is
  // the stored name other clients read.
  const label = platformLabel(stream.platform, t);

  const save = () =>
    notify({
      title: t("integrations.streamingIntegrationTitle", { name: label }),
      description: t("integrations.streamingIntegrationUpdated", {
        name: label,
      }),
      loadingMessage: t("integrations.streamingIntegrationUpdating", {
        name: label,
      }),
      promise: request
        .put(
          {
            name: name.trim() || platformLabel(stream.platform),
            // An older backend reads a missing `enabled` as false.
            enabled: stream.enabled,
            event_types: toApiEventTypes(eventTypes),
          },
          `/${stream.id}`,
        )
        .then(() => {
          mutate("/integrations/event-streaming");
          onDone();
        }),
    });

  return (
    <ModalContent maxWidthClass={"max-w-md relative"}>
      <GradientFadedBackground />
      <IntegrationModalHeader
        image={PLATFORMS[stream.platform as Platform]?.logo}
        title={t("integrations.streamingIntegrationConfiguration", {
          name: label,
        })}
        description={t("integrations.streamingEditDescription", {
          name: label,
        })}
      />
      <div className={"px-8 pb-6 z-0"}>
        <StreamFields
          name={name}
          onNameChange={setName}
          eventTypes={eventTypes}
          onEventTypesChange={setEventTypes}
        />
      </div>
      <ModalFooter className={"items-center gap-3 justify-end"}>
        <ModalClose asChild={true}>
          <Button variant={"secondary"}>{t("common.cancel")}</Button>
        </ModalClose>
        <Button variant={"primary"} onClick={save}>
          {t("common.saveChanges")}
        </Button>
      </ModalFooter>
    </ModalContent>
  );
}
