import Button from "@components/Button";
import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import InputDomain from "@components/ui/InputDomain";
import { uniqueId } from "lodash";
import { PlusIcon } from "lucide-react";
import * as React from "react";
import { Domain } from "@/interfaces/Domain";

type Props = {
  domains: Domain[];
  onChange: React.Dispatch<React.SetStateAction<Domain[]>>;
};

export const MSPTenantLoginDomains = ({ domains, onChange }: Props) => (
  <div data-testid={"tenant-login-domains"}>
    <Label>Additional Login Domains</Label>
    <HelpText>
      Users with an email address in one of these domains can sign in with the
      identity provider of this tenant.
    </HelpText>
    <div className={"flex flex-col gap-2 w-full"}>
      {domains.map((domain) => (
        <InputDomain
          key={domain.id}
          value={domain}
          allowWildcard={false}
          allowOnlyTld={false}
          preventLeadingAndTrailingDots={true}
          onChange={(changed) =>
            onChange((rows) =>
              rows.map((row) => (row.id === domain.id ? changed : row)),
            )
          }
          onRemove={() =>
            onChange((rows) => rows.filter((row) => row.id !== domain.id))
          }
        />
      ))}
      <Button
        variant={"dotted"}
        className={"w-full"}
        size={"sm"}
        data-testid={"add-login-domain"}
        onClick={() =>
          onChange((rows) => [...rows, { id: uniqueId("domain"), name: "" }])
        }
      >
        <PlusIcon size={14} />
        Add Domain
      </Button>
    </div>
  </div>
);
