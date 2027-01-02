import { validator } from "@utils/helpers";

/** Whether the domain can belong to an MSP or a tenant, e.g. netbird.io. */
export const isValidMSPDomain = (domain: string) =>
  validator.isValidDomain(domain, {
    allowWildcard: false,
    allowOnlyTld: false,
    preventLeadingAndTrailingDots: true,
  }) && domain.split(".").every((label) => /^(?!-).+(?<!-)$/u.test(label));

/** The domain of an email address, or "" when it can't be used for an MSP. */
export const mspDomainFromEmail = (email?: string) => {
  const at = email?.lastIndexOf("@") ?? -1;
  if (!email || at < 0) return "";
  const domain = email.slice(at + 1).toLowerCase();
  return isValidMSPDomain(domain) ? domain : "";
};
