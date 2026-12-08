import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import React, { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { Network } from "@/interfaces/Network";
import { NetworkSelect } from "@/modules/networks/misc/NetworkSelect";
import NetworkModal from "@/modules/networks/NetworkModal";

type Props = {
  networks: Network[];
  value?: Network;
  onChange: (network?: Network) => void;
};

/** The network of a new resource: pick an existing one or create it on the spot. */
export const ResourceNetworkField = ({ networks, value, onChange }: Props) => {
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
