import Button from "@components/Button";
import HelpText from "@components/HelpText";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import { VerticalTabs } from "@components/VerticalTabs";
import * as Tabs from "@radix-ui/react-tabs";
import { useApiCall } from "@utils/api";
import { GlobeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import MSPIcon from "@/assets/icons/MSPIcon";
import { useMSP } from "@/cloud/msp/contexts/MSPProvider";
import { useConfirmDomain } from "@/cloud/msp/hooks/useConfirmDomain";
import { MSP } from "@/cloud/msp/interfaces/MSP";
import { isValidMSPDomain, mspDomainFromEmail } from "@/cloud/msp/mspDomain";
import { MSPTenantDocsLink } from "@/cloud/msp/MSPTenantDocsLink";
import { useLoggedInUser } from "@/contexts/UsersProvider";

const useCanActivateMSP = () => {
  const { mspInfo, isActive } = useMSP();
  const { isOwner } = useLoggedInUser();
  return isOwner && !isActive && mspInfo?.can_activate === true;
};

export const MSPActivationTabTrigger = () => {
  const canActivate = useCanActivateMSP();
  if (!canActivate) return null;

  return (
    <VerticalTabs.Trigger value={"msp"} data-testid={"settings-tab-msp"}>
      <MSPIcon size={14} />
      MSP
    </VerticalTabs.Trigger>
  );
};

export const MSPActivationTab = () => {
  const canActivate = useCanActivateMSP();
  if (!canActivate) return null;
  return <MSPActivationTabContent />;
};

const MSPActivationTabContent = () => {
  const { mutate } = useSWRConfig();
  const router = useRouter();
  const mspRequest = useApiCall<unknown>("/integrations/msp", true);

  const [name, setName] = useState("");
  const { loggedInUser } = useLoggedInUser();
  const confirmDomain = useConfirmDomain();
  const [domain, setDomain] = useState(() =>
    mspDomainFromEmail(loggedInUser?.email),
  );
  const [isActivating, setIsActivating] = useState(false);

  const domainError = useMemo(() => {
    if (domain === "") return "";
    return isValidMSPDomain(domain)
      ? ""
      : "Please enter a valid domain, e.g. netbird.io";
  }, [domain]);

  const canSubmit =
    name.trim() !== "" && domain !== "" && domainError === "" && !isActivating;

  const activate = async () => {
    // A wrong login domain locks the MSP's own users out of their sign-in.
    const isConfirmed = await confirmDomain({
      domain,
      before: "Your own users will sign in with the domain",
      after: "You can't change it later.",
      confirmText: "Activate",
    });
    if (!isConfirmed) return;

    setIsActivating(true);
    const promise = mspRequest
      .post({ name: name.trim(), domain })
      .then(async () => {
        // The tenants page redirects away until the account is a known MSP.
        const msp = await mutate<MSP>("/integrations/msp");
        if (!msp?.activated_at) {
          // The refresh failed, so the cached answer is from before.
          window.location.href = "/tenants";
          return;
        }
        mutate("/integrations/msp/switcher");
        router.push("/tenants");
      })
      .finally(() => setIsActivating(false));

    notify({
      title: "Managed Service Provider",
      description: "MSP has been activated for this account.",
      loadingMessage: "Activating MSP...",
      promise,
    });
  };

  return (
    <Tabs.Content value={"msp"}>
      <div className={"p-default py-6 max-w-2xl"}>
        <h1 className={"mt-0"}>Managed Service Provider</h1>
        <Paragraph className={"block"}>
          Manage multiple customers and their networks from this account. Each
          customer becomes a tenant with its own users, peers and settings.
        </Paragraph>
        <Paragraph>
          <MSPTenantDocsLink />
        </Paragraph>

        <div className={"flex flex-col gap-6 mt-6"}>
          <div>
            <Label>Name</Label>
            <HelpText>The name of your organization.</HelpText>
            <Input
              value={name}
              data-testid={"msp-name"}
              onChange={(e) => setName(e.target.value)}
              placeholder={"Acme Inc."}
            />
          </div>
          <div>
            <Label>Login Domain</Label>
            <HelpText>
              The email domain your own users sign in with. It can&apos;t be
              used for a tenant.
            </HelpText>
            <Input
              customPrefix={<GlobeIcon size={16} />}
              value={domain}
              error={domainError}
              data-testid={"msp-domain"}
              onChange={(e) => setDomain(e.target.value.trim())}
              placeholder={"acme.com"}
            />
          </div>
          <div>
            <Button
              variant={"primary"}
              disabled={!canSubmit}
              data-testid={"msp-activate"}
              onClick={activate}
            >
              Activate MSP
            </Button>
          </div>
        </div>
      </div>
    </Tabs.Content>
  );
};
