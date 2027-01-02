import Button from "@components/Button";
import Card from "@components/Card";
import HelpText from "@components/HelpText";
import InlineLink from "@components/InlineLink";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@components/modal/Modal";
import ModalHeader from "@components/modal/ModalHeader";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import { useHasChanges } from "@hooks/useHasChanges";
import { useApiCall } from "@utils/api";
import { cn } from "@utils/helpers";
import { isNetBirdCloud } from "@utils/netbird";
import { uniqueId } from "lodash";
import {
  ExternalLinkIcon,
  GlobeIcon,
  LockIcon,
  PlusCircle,
  ShieldCheckIcon,
  Text,
  UserIcon,
} from "lucide-react";
import * as React from "react";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { useTenants } from "@/cloud/msp/contexts/TenantsProvider";
import { createdTenantStep } from "@/cloud/msp/createdTenantStep";
import { useConfirmDomain } from "@/cloud/msp/hooks/useConfirmDomain";
import {
  Tenant,
  TenantDNSResponse,
  TenantGroup,
  TenantStatus,
} from "@/cloud/msp/interfaces/Tenant";
import { isValidMSPDomain } from "@/cloud/msp/mspDomain";
import {
  areLoginDomainsValid,
  loginDomainNames,
} from "@/cloud/msp/loginDomains";
import { MSPTenantDocsLink } from "@/cloud/msp/MSPTenantDocsLink";
import { MSPTenantLoginDomains } from "@/cloud/msp/MSPTenantLoginDomains";
import { MSPTenantPermissionsTab } from "@/cloud/msp/MSPTenantPermissionsTab";
import {
  MSPTenantPlanTab,
  MSPTenantPlanTabTrigger,
} from "@/cloud/msp/MSPTenantPlanTab";
import { Domain } from "@/interfaces/Domain";
import { Role } from "@/interfaces/User";
import useGroupHelper from "@/modules/groups/useGroupHelper";

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  tenant?: Tenant;
  initialTab?: string;
};

export const MSPTenantModal = ({
  open,
  setOpen,
  tenant,
  initialTab,
}: Props) => {
  return (
    <Modal open={open} onOpenChange={setOpen} key={open ? 1 : 0}>
      <MspAccountModalContent
        open={open}
        setOpen={setOpen}
        tenant={tenant}
        initialTab={initialTab}
      />
    </Modal>
  );
};

const ModalWidth = {
  general: "max-w-xl",
  permissions: "max-w-[660px]",
  plan: "max-w-3xl",
} as Record<string, string>;

const MspAccountModalContent = ({ setOpen, tenant, initialTab }: Props) => {
  const { mutate } = useSWRConfig();
  const confirmNewDomain = useConfirmDomain();
  const { openDomainVerificationModal, verifyDomain, openAccountExistsModal } =
    useTenants();
  const tenantRequest = useApiCall<TenantDNSResponse>(
    "/integrations/msp/tenants",
    true,
  );

  const [tab, setTab] = useState(initialTab || "general");

  const [name, setName] = useState(tenant?.name || "");
  const [domain, setDomain] = useState(tenant?.domain || "");

  const hasLoginDomains =
    tenant?.login_domains !== undefined &&
    tenant.status === TenantStatus.Active;
  const [loginDomains, setLoginDomains] = useState<Domain[]>(() =>
    (tenant?.login_domains ?? []).map((name) => ({
      id: uniqueId("domain"),
      name,
    })),
  );
  const { hasChanges: hasLoginDomainChanges, updateRef: setSavedLoginDomains } =
    useHasChanges(loginDomainNames(loginDomains));

  const initialGroupIds = (tenant?.groups?.map((g) => g.id) as string[]) || [];
  const [groups, setGroups, { save: saveGroups }] = useGroupHelper({
    initial: initialGroupIds,
  });

  const [tenantGroups, setTenantGroups] = useState<TenantGroup[]>(
    tenant?.groups || [],
  );

  const domainInputError = useMemo(() => {
    // The domain of an existing tenant can't be changed.
    if (tenant || domain === "") return "";
    return isValidMSPDomain(domain)
      ? ""
      : "Please enter a valid domain, e.g. netbird.io";
  }, [domain, tenant]);

  // Without a domain check nothing else catches a mistyped domain.
  const confirmDomain = async () => {
    if (isNetBirdCloud()) return true;
    return confirmNewDomain({
      domain,
      before: "The tenant will be created with the domain",
      after: "You can't change it later without deleting the tenant.",
      confirmText: "Add Account",
    });
  };

  const createTenant = async () => {
    if (!(await confirmDomain())) return;
    const savedGroups = await saveGroups();
    const newTenantGroups = savedGroups.map((group) => {
      return {
        id: group.id,
        role:
          tenantGroups?.find(
            (tg) => tg.name === group.name || tg?.id === group?.id,
          )?.role ?? Role.Admin,
      } as TenantGroup;
    });

    notify({
      title: `Add ${domain} account`,
      description: "The tenant account has been created successfully.",
      preventSuccessToast: true,
      promise: tenantRequest
        .post({ name, domain, groups: newTenantGroups })
        .then((res) => {
          const step = createdTenantStep(res);
          if (step === "request-access") {
            openAccountExistsModal(res as Tenant);
            return;
          }
          if (step === "verify-domain") {
            refreshTenants();
            openDomainVerificationModal(res as Tenant, res.dns_challenge);
            return;
          }
          refreshAndClose();
          notify({
            title: `Add ${domain} account`,
            description:
              step === "done"
                ? "The tenant account has been created successfully."
                : "The tenant account was created but is not active yet. Check its status in the list of tenants.",
          });
        }),
    });
  };

  const updateTenant = async () => {
    if (!tenant) return;
    const savedGroups = await saveGroups();
    const newTenantGroups = savedGroups.map((group) => {
      return {
        id: group.id,
        role:
          tenantGroups?.find(
            (tg) => tg.name === group.name || tg?.id === group?.id,
          )?.role ?? Role.Admin,
      } as TenantGroup;
    });

    // The server can refuse a domain, so nothing else is saved before it accepts them.
    const update = async () => {
      if (hasLoginDomainChanges) {
        const domains = loginDomainNames(loginDomains);
        await tenantRequest.put({ domains }, `/${tenant.id}/login-domains`);
        // They stay saved when the next request fails.
        setSavedLoginDomains(domains);
        refreshTenants();
      }
      await tenantRequest.put(
        { name, groups: newTenantGroups },
        `/${tenant.id}`,
      );
      refreshAndClose();
    };

    notify({
      title: `Update ${tenant?.domain} account`,
      description: "The tenant account has been updated successfully.",
      promise: update(),
    });
  };

  const refreshTenants = () => {
    mutate("/integrations/msp/tenants");
    mutate("/integrations/msp");
    mutate("/integrations/msp/switcher");
  };

  const refreshAndClose = () => {
    refreshTenants();
    setOpen(false);
  };

  const canContinue =
    domainInputError === "" &&
    name !== "" &&
    domain !== "" &&
    areLoginDomainsValid(loginDomains);
  const { hasChanges: hasTenantChanges } = useHasChanges([
    name,
    groups,
    tenantGroups,
  ]);
  const hasChanges = hasTenantChanges || hasLoginDomainChanges;
  const isActive = tenant?.activated_at !== undefined;
  // Self-hosted servers can activate a tenant without a domain check.
  const activeLabel = isNetBirdCloud() ? "Ownership Verified" : "Active";

  return (
    <ModalContent maxWidthClass={cn(ModalWidth[tab])}>
      <ModalHeader
        icon={<UserIcon size={18} />}
        title={tenant ? `Update Tenant` : "Add Tenant"}
        description={
          tenant
            ? `${tenant.name} (${tenant.domain})`
            : "Add a new tenant account to your organization."
        }
        color={"netbird"}
      />
      <Tabs defaultValue={"general"} value={tab} onValueChange={setTab}>
        <TabsList justify={"start"} className={"px-8"}>
          <TabsTrigger value={"general"}>
            <Text
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            General
          </TabsTrigger>
          <TabsTrigger value={"permissions"} disabled={!canContinue}>
            <LockIcon
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            Permissions
          </TabsTrigger>
          {tenant && <MSPTenantPlanTabTrigger tenant={tenant} />}
        </TabsList>
        <TabsContent value={"general"} className={"px-8 pb-8"}>
          <div className={"flex flex-col gap-6"}>
            <div className={""}>
              <Label>Name</Label>
              <HelpText>
                Set an easily recognizable name for the tenant.
              </HelpText>

              <Input
                autoFocus={true}
                tabIndex={0}
                value={name}
                data-testid={"tenant-name"}
                onChange={(e) => setName(e.target.value)}
                placeholder={"Acme Inc."}
                className={"min-w-[270px]"}
              />
            </div>
            <div className={""}>
              <Label>Domain</Label>
              {!tenant ? (
                <HelpText>Enter the primary domain of the tenant.</HelpText>
              ) : (
                <HelpText>Primary domain of the tenant.</HelpText>
              )}

              {tenant ? (
                <Card className={"w-full justify-between flex p-4 pl-5"}>
                  <div className={"flex flex-col"}>
                    <span
                      className={
                        "text-sm text-nb-gray-100 mb-1 flex gap-2 items-center"
                      }
                    >
                      {domain}
                    </span>
                    <span
                      className={cn(
                        "text-xs flex items-center gap-1.5 text-nb-gray-300 font-medium",
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          isActive ? "bg-green-400" : "bg-yellow-400",
                        )}
                      ></span>
                      {isActive ? activeLabel : "Pending Verification"}
                    </span>
                  </div>
                  <div className={"flex gap-2 items-center"}>
                    {!isActive && (
                      <Button
                        variant={"secondary"}
                        size={"xs"}
                        onClick={() => verifyDomain(tenant, true)}
                      >
                        <ShieldCheckIcon size={14} />
                        Verify Domain
                      </Button>
                    )}
                  </div>
                </Card>
              ) : (
                <Input
                  customPrefix={<GlobeIcon size={16} />}
                  autoFocus={false}
                  tabIndex={0}
                  value={domain}
                  error={domainInputError}
                  data-testid={"tenant-domain"}
                  disabled={tenant}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder={"acme.de"}
                  className={"w-full"}
                />
              )}
            </div>
            {hasLoginDomains && (
              <MSPTenantLoginDomains
                domains={loginDomains}
                onChange={setLoginDomains}
              />
            )}
          </div>
        </TabsContent>
        <TabsContent value={"permissions"} className={"px-8 pb-6"}>
          <MSPTenantPermissionsTab
            groups={groups}
            onGroupsChange={setGroups}
            tenantGroups={tenantGroups}
            setTenantGroups={setTenantGroups}
          />
        </TabsContent>
        {tenant && <MSPTenantPlanTab tenant={tenant} />}
      </Tabs>
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            {tab === "plan" ? (
              <>
                Learn more about
                <InlineLink
                  href={"https://netbird.io/pricing"}
                  target={"_blank"}
                >
                  Pricing & Plans
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </>
            ) : (
              <MSPTenantDocsLink />
            )}
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          {tab === "general" && !tenant && (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"}>Cancel</Button>
              </ModalClose>
              <Button
                variant={"primary"}
                disabled={!canContinue}
                data-testid={"tenant-continue"}
                onClick={() => setTab("permissions")}
              >
                Continue
              </Button>
            </>
          )}
          {tab === "permissions" && !tenant && (
            <>
              <Button variant={"secondary"} onClick={() => setTab("general")}>
                Back
              </Button>
              <Button
                variant={"primary"}
                data-testid={"tenant-create"}
                onClick={createTenant}
                disabled={!canContinue}
              >
                <PlusCircle size={16} />
                Add Account
              </Button>
            </>
          )}
          {tenant && (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"}>Cancel</Button>
              </ModalClose>
              {tab !== "plan" && (
                <Button
                  variant={"primary"}
                  disabled={!hasChanges || !canContinue}
                  data-testid={"tenant-save"}
                  onClick={updateTenant}
                >
                  Save Changes
                </Button>
              )}
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
};
