"use client";

import { Tabs, TabsList, TabsTrigger } from "@components/Tabs";
import { IconSettings2 } from "@tabler/icons-react";
import { usePrefetchApi } from "@utils/api";
import { useGuardedRouter } from "@utils/navigation-guard";
import { User2 } from "lucide-react";
import * as React from "react";
import { useEffect } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";

export const USERS_TABS = [
  {
    value: "users",
    href: "/team/users",
    label: "Users",
    data: ["/users?service_user=false"],
  },
  {
    value: "service-users",
    href: "/team/service-users",
    label: "Service Users",
    data: ["/users?service_user=true"],
  },
] as const;

export type UsersTab = (typeof USERS_TABS)[number]["value"];

/**
 * Users and Service Users are two pages behind one sidebar entry, Users;
 * these tabs switch between them. Service users are the API and automation
 * identities, so they sit next to the people rather than in the sidebar.
 */
export default function UsersTabs({
  current,
}: Readonly<{ current: UsersTab }>) {
  const router = useGuardedRouter();
  const { permission } = usePermissions();
  const canRead = permission.users.read;
  const others = USERS_TABS.filter((tab) => tab.value !== current);

  // The other tab is a page of its own; loading it ahead makes the switch instant.
  const own: readonly string[] =
    USERS_TABS.find((tab) => tab.value === current)?.data ?? [];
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
      indicatorId={"users-tabs"}
      // Manual activation: arrow keys move focus, Enter or a click navigates.
      activationMode={"manual"}
      onValueChange={(value) => {
        const tab = USERS_TABS.find((t) => t.value === value);
        if (tab && tab.value !== current) router.push(tab.href);
      }}
      className={"pb-6 -mt-3"}
    >
      <TabsList justify={"start"} className={"px-8"}>
        <TabsTrigger value={"users"} data-testid={"users-tab-users"}>
          <User2 size={16} />
          Users
        </TabsTrigger>
        <TabsTrigger
          value={"service-users"}
          data-testid={"users-tab-service-users"}
        >
          <IconSettings2 size={16} />
          Service Users
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
