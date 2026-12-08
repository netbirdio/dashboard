import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import {
  SelectDropdown,
  SelectOption,
} from "@components/select/SelectDropdown";
import { SmallBadge } from "@components/ui/SmallBadge";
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
      // Pinned below the options so scroll or search can't hide it.
      footerSeparator={false}
      footer={
        onCreateNetwork
          ? (close) => (
              <div className={"px-2 pb-2"}>
                <button
                  type={"button"}
                  className={
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-netbird hover:bg-nb-gray-800/60 w-full transition-colors"
                  }
                  data-testid={"create-network-option"}
                  onClick={() => {
                    close();
                    onCreateNetwork();
                  }}
                >
                  <PlusCircle size={14} />
                  New Network
                </button>
              </div>
            )
          : undefined
      }
    />
  );
};

type FieldProps = {
  networks: Network[];
  value?: Network;
  onChange: (network?: Network) => void;
};

/** The network of a new resource: pick an existing one or create it on the spot. */
export const ResourceNetworkField = ({
  networks,
  value,
  onChange,
}: FieldProps) => {
  const { permission } = usePermissions();
  const { mutate } = useSWRConfig();
  const [networkModal, setNetworkModal] = useState(false);
  // The caller's list is a snapshot, so networks created from here
  // are kept and offered after it.
  const [createdNetworks, setCreatedNetworks] = useState<Network[]>([]);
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
          setCreatedNetworks((prev) => [...prev, created]);
          onChange(created);
          mutate("/networks");
        }}
      />
    </div>
  );
};
