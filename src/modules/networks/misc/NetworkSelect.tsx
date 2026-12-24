import { DropdownInfoText } from "@components/DropdownInfoText";
import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import {
  SelectDropdown,
  SelectOption,
} from "@components/select/SelectDropdown";
import { SmallBadge } from "@components/ui/SmallBadge";
import { cn } from "@utils/helpers";
import { NetworkIcon, PlusCircle } from "lucide-react";
import * as React from "react";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { Network } from "@/interfaces/Network";
import NetworkModal from "@/modules/networks/NetworkModal";

export type NetworkSelectOption = {
  value: string;
  name: string;
  description?: string;
  /** Marks a network created in this session with the NEW badge. */
  isNew?: boolean;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: NetworkSelectOption[];
  /** Adds "New Network", pinned below the list. */
  onCreateNetwork?: () => void;
  maxHeight?: number;
  "data-testid"?: string;
};

const OptionIcon = ({ size }: { size?: number }) => <NetworkIcon size={size} />;

const NewNetworkButton = ({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) => (
  <button
    type={"button"}
    className={cn(
      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-netbird hover:bg-nb-gray-800/60 transition-colors",
      className,
    )}
    data-testid={"create-network-option"}
    onClick={onClick}
  >
    <PlusCircle size={14} />
    New Network
  </button>
);

/** Picks the network something belongs to, with the option to create one. */
export const NetworkSelect = ({
  value,
  onChange,
  options,
  onCreateNetwork,
  maxHeight,
  "data-testid": dataTestId,
}: Props) => {
  const selectOptions = useMemo<SelectOption[]>(
    () =>
      options.map((option) => ({
        value: option.value,
        label: option.isNew ? (
          <span className={"flex items-center gap-2"}>
            {option.name}
            <SmallBadge />
          </span>
        ) : (
          option.name
        ),
        icon: OptionIcon,
        searchValue: `${option.name} ${option.description ?? ""}`,
      })),
    [options],
  );

  return (
    <SelectDropdown
      value={value}
      onChange={onChange}
      options={selectOptions}
      showSearch={true}
      maxHeight={maxHeight}
      placeholder={
        onCreateNetwork ? "Select or create network..." : "Select a network..."
      }
      searchPlaceholder={"Search networks..."}
      data-testid={dataTestId}
      emptyState={(close) => (
        <div className={"px-4 pt-3 pb-3 flex flex-col items-center"}>
          <DropdownInfoText className={"mb-0 text-sm max-w-xs"}>
            {onCreateNetwork
              ? "You don't have any networks yet. Create one to add this resource to."
              : "You don't have any networks yet."}
          </DropdownInfoText>
          {onCreateNetwork && (
            <NewNetworkButton
              className={"mt-2 w-fit"}
              onClick={() => {
                close();
                onCreateNetwork();
              }}
            />
          )}
        </div>
      )}
      // Pinned below the options so scrolling can't hide it.
      footerSeparator={false}
      footer={
        onCreateNetwork
          ? (close) => (
              <div className={"px-2 pb-2"}>
                <NewNetworkButton
                  className={"w-full"}
                  onClick={() => {
                    close();
                    onCreateNetwork();
                  }}
                />
              </div>
            )
          : undefined
      }
    />
  );
};

type FieldProps = {
  networks: Network[];
  /** Networks created from this field; the caller keeps them while its form lives. */
  createdNetworks: Network[];
  onCreated: (network: Network) => void;
  value?: Network;
  onChange: (network?: Network) => void;
};

/** The network of a new resource: pick an existing one or create it on the spot. */
export const ResourceNetworkField = ({
  networks,
  createdNetworks,
  onCreated,
  value,
  onChange,
}: FieldProps) => {
  const { permission } = usePermissions();
  const { mutate } = useSWRConfig();
  const [networkModal, setNetworkModal] = useState(false);
  const selectable = useMemo(
    () => [...networks, ...createdNetworks],
    [networks, createdNetworks],
  );
  const options = useMemo(
    () =>
      selectable.map((n) => ({
        value: n.id,
        name: n.name,
        description: n.description,
        isNew: createdNetworks.includes(n),
      })),
    [selectable, createdNetworks],
  );

  return (
    <div>
      <Label>Network</Label>
      <HelpText>Select the network this resource belongs to</HelpText>
      <NetworkSelect
        value={value?.id ?? ""}
        onChange={(id) => onChange(selectable.find((n) => n.id === id))}
        options={options}
        onCreateNetwork={
          permission.networks.create ? () => setNetworkModal(true) : undefined
        }
        data-testid={"resource-network-select"}
      />
      <NetworkModal
        open={networkModal}
        setOpen={setNetworkModal}
        onCreated={(created) => {
          onCreated(created);
          onChange(created);
          mutate("/networks");
        }}
      />
    </div>
  );
};
