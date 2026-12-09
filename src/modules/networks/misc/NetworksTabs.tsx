"use client";

import { Tabs, TabsList, TabsTrigger } from "@components/Tabs";
import { usePrefetchApi } from "@utils/api";
import { useGuardedRouter } from "@utils/navigation-guard";
import { Layers3Icon, NetworkIcon } from "lucide-react";
import * as React from "react";
import { useEffect } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";

const NETWORKS_TABS = [
  {
    value: "networks",
    href: "/networks",
    label: "Networks",
    icon: NetworkIcon,
    data: ["/networks"],
  },
  {
    value: "resources",
    href: "/resources",
    label: "Resources",
    icon: Layers3Icon,
    data: ["/networks/resources", "/networks"],
  },
] as const;

type NetworksTab = (typeof NETWORKS_TABS)[number]["value"];

/** Networks and Resources are two pages behind one sidebar entry, like Users and Service Users. */
export default function NetworksTabs({
  current,
}: Readonly<{ current: NetworksTab }>) {
  const router = useGuardedRouter();
  const { permission } = usePermissions();
  const canRead = permission.networks.read;
  const others = NETWORKS_TABS.filter((tab) => tab.value !== current);

  // The other tab is a page of its own; loading it ahead makes the switch instant.
  const own: readonly string[] =
    NETWORKS_TABS.find((tab) => tab.value === current)?.data ?? [];
  usePrefetchApi(
    others.flatMap((tab) => tab.data).filter((url) => !own.includes(url)),
    canRead,
  );
  useEffect(() => {
    if (canRead) others.forEach((tab) => router.prefetch(tab.href));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, current]);

  if (!canRead) return null;

  return (
    <Tabs
      value={current}
      indicatorId={"networks-tabs"}
      // Manual activation: arrow keys move focus, Enter or a click navigates.
      activationMode={"manual"}
      onValueChange={(value) => {
        const tab = NETWORKS_TABS.find((t) => t.value === value);
        if (tab && tab.value !== current) router.push(tab.href);
      }}
      className={"pb-6 -mt-3"}
    >
      <TabsList justify={"start"} className={"px-8"}>
        {NETWORKS_TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            data-testid={`networks-tab-${tab.value}`}
          >
            <tab.icon size={16} />
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
