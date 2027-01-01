import { DropdownInfoText } from "@components/DropdownInfoText";
import { DropdownInput } from "@components/DropdownInput";
import FullTooltip from "@components/FullTooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@components/Popover";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import { VirtualScrollAreaList } from "@components/VirtualScrollAreaList";
import { useSearch } from "@hooks/useSearch";
import useFetchApi from "@utils/api";
import { cn } from "@utils/helpers";
import { isRoutingPeerSupported } from "@utils/version";
import { sortBy, unionBy } from "lodash";
import { ArrowUpCircleIcon, ChevronsUpDown, MapPin } from "lucide-react";
import * as React from "react";
import { memo, useEffect, useState } from "react";
import { useElementSize } from "@/hooks/useElementSize";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Peer } from "@/interfaces/Peer";
import {
  getIpPlaceholderFromRange,
  isPlaceholderPeer,
} from "@/modules/control-center/utils/helpers";
import { PeerOperatingSystemIcon } from "@/modules/peers/PeerOperatingSystemIcon";

const MapPinIcon = memo(() => <MapPin size={12} />);
MapPinIcon.displayName = "MapPinIcon";

interface MultiSelectProps {
  value?: Peer;
  onChange: (peer: Peer | undefined) => void;
  excludedPeers?: string[];
  disabledPeers?: string[];
  disabledPeerReason?: string;
  disabled?: boolean;
  additionalPeers?: Peer[];
  // Replaces the select-style button, e.g. with an "Add Peer" button.
  trigger?: React.ReactNode;
  // Opens the list on mount.
  defaultOpen?: boolean;
}

const searchPredicate = (item: Peer, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  if (item.hostname?.toLowerCase().includes(lowerCaseQuery)) return true;
  if (item.ip.toLowerCase().startsWith(lowerCaseQuery)) return true;
  return !!item.ipv6?.toLowerCase().startsWith(lowerCaseQuery);
};

const addressOf = (peer: Peer) =>
  isPlaceholderPeer(peer) ? getIpPlaceholderFromRange() : peer.ip;

const supportsRouting = (peer: Peer) =>
  isPlaceholderPeer(peer) || isRoutingPeerSupported(peer.version, peer.os);

export function PeerSelector({
  onChange,
  value,
  excludedPeers,
  disabledPeers,
  disabledPeerReason,
  disabled = false,
  additionalPeers,
  trigger,
  defaultOpen = false,
}: MultiSelectProps) {
  const t = useTranslations();
  const { data: peers } = useFetchApi<Peer[]>("/peers");
  const [inputRef, { width }] = useElementSize<
    HTMLButtonElement | HTMLDivElement
  >();

  const [unfilteredItems, setUnfilteredItems] = useState<Peer[]>([]);
  const [filteredItems, search, setSearch] = useSearch(
    unfilteredItems,
    searchPredicate,
    { filter: true, debounce: 150 },
  );

  const additionalKey = (additionalPeers ?? [])
    .map((p) => `${p.id}:${p.name}`)
    .join("|");
  useEffect(() => {
    if (!peers && !additionalPeers?.length) return;

    let options = sortBy([...(peers ?? [])], "name") as Peer[];

    if (excludedPeers) {
      options = options.filter((peer) => {
        if (!peer.id) return false;
        return !excludedPeers.includes(peer.id);
      });
    }

    setUnfilteredItems(
      unionBy([...(additionalPeers ?? []), ...options], unfilteredItems, "id"),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peers, additionalKey]);

  const togglePeer = (peer: Peer) => {
    const isSelected = value && value.id == peer.id;
    if (isSelected) {
      onChange(undefined);
    } else {
      onChange(peer);
      setSearch("");
    }
    setOpen(false);
  };

  const [open, setOpen] = useState(defaultOpen);

  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setTimeout(() => {
            setSearch("");
          }, 100);
        }
        setOpen(isOpen);
      }}
    >
      <PopoverTrigger asChild>
        {trigger ? (
          <div ref={inputRef} className={"w-full"}>
            {trigger}
          </div>
        ) : (
          <button
            className={cn(
              "min-h-[46px] w-full relative items-center group",
              "border border-neutral-200 dark:border-nb-gray-700 justify-between py-2 px-3",
              "rounded-md bg-white text-sm dark:bg-nb-gray-900/40 flex dark:text-neutral-400/70 text-neutral-500 cursor-pointer enabled:hover:dark:bg-nb-gray-900/50",
              "disabled:opacity-40 disabled:cursor-default",
            )}
            disabled={disabled}
            ref={inputRef}
          >
            <div
              className={
                "flex items-center w-full gap-2 border-nb-gray-700 flex-wrap h-full"
              }
            >
              {value ? (
                <div
                  className={
                    "flex items-center justify-between text-sm text-nb-gray-100 dark:text-white w-full pr-4 pl-1"
                  }
                >
                  <div className={"flex items-center gap-2.5 text-sm"}>
                    <TextWithTooltip text={value.name} maxChars={22} />
                  </div>

                  <div
                    className={
                      "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-1 font-mono text-[10px]"
                    }
                  >
                    {addressOf(value)}
                  </div>
                </div>
              ) : (
                <span>{t("components.selectPeer")}</span>
              )}
            </div>

            <ChevronsUpDown size={18} className={"shrink-0"} />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        hideWhenDetached={false}
        className="w-full p-0 shadow-sm dark:shadow-nb-gray-950"
        style={{
          width: width,
        }}
        align="start"
        side={"top"}
        sideOffset={10}
      >
        <div className={"w-full"}>
          <DropdownInput
            value={search}
            onChange={setSearch}
            placeholder={t("components.searchPeers")}
            data-testid={"peer-selector-search"}
          />

          {unfilteredItems.length == 0 && !search && (
            <div className={"max-w-xs mx-auto"}>
              <DropdownInfoText>
                {t("components.noPeersAvailable")}
              </DropdownInfoText>
            </div>
          )}

          {filteredItems.length == 0 && search != "" && (
            <DropdownInfoText>
              {t("components.noMatchingPeers")}
            </DropdownInfoText>
          )}

          {filteredItems.length > 0 && (
            <VirtualScrollAreaList
              items={filteredItems}
              estimatedItemHeight={37}
              onSelect={(item) => {
                const isSupported = supportsRouting(item);
                if (
                  !isSupported ||
                  (!!item.id && disabledPeers?.includes(item.id))
                )
                  return;
                togglePeer(item);
              }}
              renderItem={(option) => {
                const isSupported = supportsRouting(option);
                const isDisabled =
                  isSupported &&
                  !!option.id &&
                  !!disabledPeers?.includes(option.id);
                return (
                  <FullTooltip
                    disabled={isSupported && !isDisabled}
                    interactive={false}
                    delayDuration={200}
                    skipDelayDuration={350}
                    className={"w-full flex items-center justify-between"}
                    content={
                      isDisabled ? (
                        <div className={"max-w-[240px] text-xs"}>
                          {disabledPeerReason}
                        </div>
                      ) : (
                        <div className={"max-w-[240px] text-xs"}>
                          {t.rich("components.routingPeerVersion", {
                            version: (chunks) => (
                              <span className="text-netbird">{chunks}</span>
                            ),
                          })}
                        </div>
                      )
                    }
                  >
                    <div
                      data-testid={"peer-selector-item"}
                      className={cn(
                        "flex items-center gap-2.5 text-sm",
                        value && value.id == option.id
                          ? "text-nb-gray-100 dark:text-white"
                          : "text-nb-gray-300",
                        isDisabled && "opacity-40",
                      )}
                    >
                      <PeerOperatingSystemIcon
                        os={option.os}
                        className={isSupported ? "" : "opacity-50"}
                      />
                      <div className={cn(!isSupported && "opacity-50")}>
                        <TextWithTooltip
                          text={option.name}
                          maxChars={22}
                          hideTooltip={!isSupported}
                        />
                      </div>
                      {!isSupported && (
                        <div className={"relative"}>
                          <span className="animate-ping absolute left-0 inline-flex h-[14px] w-[14px] rounded-full bg-netbird opacity-20"></span>
                          <ArrowUpCircleIcon
                            size={14}
                            className={"text-netbird"}
                          />
                        </div>
                      )}
                    </div>

                    <div
                      className={cn(
                        "font-medium flex items-center gap-1 font-mono text-[10px]",
                        value && value.id == option.id
                          ? "text-nb-gray-100 dark:text-white"
                          : "text-nb-gray-300",
                        !isSupported && "opacity-50",
                        isDisabled && "opacity-40",
                      )}
                    >
                      {addressOf(option)}
                    </div>
                  </FullTooltip>
                );
              }}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
