import Badge from "@components/Badge";
import { Checkbox } from "@components/Checkbox";
import HelpText from "@components/HelpText";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { EventType } from "@/interfaces/EventStream";
import {
  EVENT_TYPES,
  fromApiEventTypes,
} from "@/modules/integrations/event-streaming/eventTypes";

type Props = {
  name: string;
  onNameChange: (name: string) => void;
  eventTypes: EventType[];
  onEventTypesChange: (value: EventType[]) => void;
};

/** The settings every integration has: its name and the event types it receives. */
export function StreamFields({
  name,
  onNameChange,
  eventTypes,
  onEventTypesChange,
}: Readonly<Props>) {
  const t = useTranslations();
  return (
    <>
      <div className={"mt-6"}>
        <Label>{t("common.name")}</Label>
        <HelpText>{t("integrations.streamingNameHelp")}</HelpText>
        <Input
          maxWidthClass={"w-full"}
          placeholder={t("integrations.streamingNamePlaceholder")}
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
        />
      </div>
      <EventTypesSelector value={eventTypes} onChange={onEventTypesChange} />
    </>
  );
}

/** Which event types an integration receives. At least one stays selected. */
function EventTypesSelector({
  value,
  onChange,
}: Readonly<{ value: EventType[]; onChange: (value: EventType[]) => void }>) {
  const toggle = (type: EventType) =>
    onChange(
      value.includes(type) ? value.filter((t) => t !== type) : [...value, type],
    );
  const t = useTranslations();

  return (
    <div className={"mt-6"}>
      <Label>{t("integrations.streamingEventsLabel")}</Label>
      <HelpText>{t("integrations.streamingEventsHelp")}</HelpText>
      <div className={"flex flex-col gap-3 mt-3"}>
        {EVENT_TYPES.map((type) => {
          const checked = value.includes(type.value);
          return (
            <label
              key={type.value}
              className={"flex gap-3 items-start cursor-pointer"}
            >
              <Checkbox
                checked={checked}
                disabled={checked && value.length === 1}
                onCheckedChange={() => toggle(type.value)}
              />
              <div className={"text-sm"}>
                <div className={"text-nb-gray-100"}>{t(type.labelId)}</div>
                <div className={"text-nb-gray-400 text-xs"}>
                  {t(type.descriptionId)}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

/** The event types an integration receives. */
export function EventTypeBadges({ types }: Readonly<{ types?: EventType[] }>) {
  const t = useTranslations();
  const selected = fromApiEventTypes(types);
  return (
    <div className={"flex gap-2 items-center flex-wrap"}>
      {EVENT_TYPES.filter((type) => selected.includes(type.value)).map(
        (type) => (
          <Badge key={type.value} variant={"gray"} size={"xs"}>
            {t(type.labelId)}
          </Badge>
        ),
      )}
    </div>
  );
}
