import { validator } from "@utils/helpers";
import { Domain } from "@/interfaces/Domain";

/** The domains to save, without the rows that were left empty. */
export const loginDomainNames = (domains: Domain[]): string[] =>
  domains.map((domain) => domain.name.trim()).filter((name) => name !== "");

/** Stricter than the shared input: an email domain is no wildcard and has a dot. */
export const areLoginDomainsValid = (domains: Domain[]): boolean =>
  loginDomainNames(domains).every((name) =>
    validator.isValidDomain(name, {
      allowWildcard: false,
      allowOnlyTld: false,
      preventLeadingAndTrailingDots: true,
    }),
  );
