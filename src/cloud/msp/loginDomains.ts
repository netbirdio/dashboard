import { isValidMSPDomain } from "@/cloud/msp/mspDomain";
import { Domain } from "@/interfaces/Domain";

/** The domains to save, without the rows that were left empty. */
export const loginDomainNames = (domains: Domain[]): string[] =>
  domains.map((domain) => domain.name.trim()).filter((name) => name !== "");

/** Checks a row the way it is saved: trimmed, and left out when empty. */
export const isLoginDomainValid = (name: string): boolean =>
  name.trim() === "" || isValidMSPDomain(name.trim());

export const areLoginDomainsValid = (domains: Domain[]): boolean =>
  domains.every((domain) => isLoginDomainValid(domain.name));
