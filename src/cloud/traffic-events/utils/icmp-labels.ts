import { englishTranslations, type MessageId } from "@/i18n/translate";

const labels: Record<string, MessageId> = {
  "Address Mask Reply": "trafficEvents.icmpAddressMaskReply",
  "Address Mask Request": "trafficEvents.icmpAddressMaskRequest",
  "Address unreachable": "trafficEvents.icmpAddressUnreachable",
  "Administratively prohibited": "trafficEvents.icmpAdministrativelyProhibited",
  "Alternate Address for Host": "trafficEvents.icmpAlternateAddressForHost",
  "Alternate Host Address": "trafficEvents.icmpAlternateHostAddress",
  "Bad Length": "trafficEvents.icmpBadLength",
  "Beyond scope of source address":
    "trafficEvents.icmpBeyondScopeOfSourceAddress",
  "Communication Administratively Prohibited":
    "trafficEvents.icmpCommunicationAdministrativelyProhibited",
  "Communication with Destination Host is Administratively Prohibited":
    "trafficEvents.icmpCommunicationWithDestinationHostIsAdministrativelyProhibited",
  "Communication with Destination Network is Administratively Prohibited":
    "trafficEvents.icmpCommunicationWithDestinationNetworkIsAdministrativelyProhibited",
  "Datagram Conversion Error": "trafficEvents.icmpDatagramConversionError",
  "Destination Host Unknown": "trafficEvents.icmpDestinationHostUnknown",
  "Destination Host Unreachable for Type of Service":
    "trafficEvents.icmpDestinationHostUnreachableForTypeOfService",
  "Destination Network Unknown": "trafficEvents.icmpDestinationNetworkUnknown",
  "Destination Network Unreachable for Type of Service":
    "trafficEvents.icmpDestinationNetworkUnreachableForTypeOfService",
  "Destination Unreachable": "trafficEvents.icmpDestinationUnreachable",
  "Does not route common traffic":
    "trafficEvents.icmpDoesNotRouteCommonTraffic",
  "Domain Name Reply": "trafficEvents.icmpDomainNameReply",
  "Domain Name Request": "trafficEvents.icmpDomainNameRequest",
  Echo: "trafficEvents.icmpEcho",
  "Echo Reply": "trafficEvents.icmpEchoReply",
  "Echo Request": "trafficEvents.icmpEchoRequest",
  "Erroneous header field encountered":
    "trafficEvents.icmpErroneousHeaderFieldEncountered",
  "Fragment Reassembly Time Exceeded":
    "trafficEvents.icmpFragmentReassemblyTimeExceeded",
  "Fragment reassembly time exceeded":
    "trafficEvents.icmpFragmentReassemblyTimeExceeded",
  "Fragmentation Needed and Don't Fragment was Set":
    "trafficEvents.icmpFragmentationNeededAndDonTFragmentWasSet",
  "Hop limit exceeded in transit":
    "trafficEvents.icmpHopLimitExceededInTransit",
  "Host Precedence Violation": "trafficEvents.icmpHostPrecedenceViolation",
  "Host Unreachable": "trafficEvents.icmpHostUnreachable",
  "ICMP messages utilized by experimental mobility protocols":
    "trafficEvents.icmpIcmpMessagesUtilizedByExperimentalMobilityProtocols",
  "IPv6 I-Am-Here": "trafficEvents.icmpIpv6IAmHere",
  "IPv6 Where-Are-You": "trafficEvents.icmpIpv6WhereAreYou",
  "Information Reply": "trafficEvents.icmpInformationReply",
  "Information Request": "trafficEvents.icmpInformationRequest",
  "Missing a Required Option": "trafficEvents.icmpMissingARequiredOption",
  "Mobile Host Redirect": "trafficEvents.icmpMobileHostRedirect",
  "Mobile Registration Reply": "trafficEvents.icmpMobileRegistrationReply",
  "Mobile Registration Request": "trafficEvents.icmpMobileRegistrationRequest",
  "Multicast Listener Done": "trafficEvents.icmpMulticastListenerDone",
  "Multicast Listener Query": "trafficEvents.icmpMulticastListenerQuery",
  "Multicast Listener Report": "trafficEvents.icmpMulticastListenerReport",
  "Neighbor Advertisement": "trafficEvents.icmpNeighborAdvertisement",
  "Neighbor Solicitation": "trafficEvents.icmpNeighborSolicitation",
  "Net Unreachable": "trafficEvents.icmpNetUnreachable",
  "No Code": "trafficEvents.icmpNoCode",
  "No route to destination": "trafficEvents.icmpNoRouteToDestination",
  "Normal router advertisement": "trafficEvents.icmpNormalRouterAdvertisement",
  "Packet Too Big": "trafficEvents.icmpPacketTooBig",
  "Parameter Problem": "trafficEvents.icmpParameterProblem",
  "Pointer indicates the error": "trafficEvents.icmpPointerIndicatesTheError",
  "Port Unreachable": "trafficEvents.icmpPortUnreachable",
  "Port unreachable": "trafficEvents.icmpPortUnreachable",
  "Precedence cutoff in effect": "trafficEvents.icmpPrecedenceCutoffInEffect",
  "Protocol Unreachable": "trafficEvents.icmpProtocolUnreachable",
  "RFC3692-style Experiment 1": "trafficEvents.icmpRfc3692StyleExperiment1",
  "RFC3692-style Experiment 2": "trafficEvents.icmpRfc3692StyleExperiment2",
  Redirect: "trafficEvents.icmpRedirect",
  "Redirect Datagram for the Host":
    "trafficEvents.icmpRedirectDatagramForTheHost",
  "Redirect Datagram for the Network (or subnet)":
    "trafficEvents.icmpRedirectDatagramForTheNetworkOrSubnet",
  "Redirect Datagram for the Type of Service and Host":
    "trafficEvents.icmpRedirectDatagramForTheTypeOfServiceAndHost",
  "Redirect Datagram for the Type of Service and Network":
    "trafficEvents.icmpRedirectDatagramForTheTypeOfServiceAndNetwork",
  "Redirect Message": "trafficEvents.icmpRedirectMessage",
  "Reject route to destination": "trafficEvents.icmpRejectRouteToDestination",
  Reserved: "trafficEvents.icmpReserved",
  "Reserved (for Security)": "trafficEvents.icmpReservedForSecurity",
  "Router Advertisement": "trafficEvents.icmpRouterAdvertisement",
  "Router Solicitation": "trafficEvents.icmpRouterSolicitation",
  "Source Host Isolated": "trafficEvents.icmpSourceHostIsolated",
  "Source Quench": "trafficEvents.icmpSourceQuench",
  "Source Route Failed": "trafficEvents.icmpSourceRouteFailed",
  "Source address failed ingress/egress policy":
    "trafficEvents.icmpSourceAddressFailedIngressEgressPolicy",
  "Time Exceeded": "trafficEvents.icmpTimeExceeded",
  "Time to Live exceeded in Transit":
    "trafficEvents.icmpTimeToLiveExceededInTransit",
  Timestamp: "trafficEvents.icmpTimestamp",
  "Timestamp Reply": "trafficEvents.icmpTimestampReply",
  Traceroute: "trafficEvents.icmpTraceroute",
  Unassigned: "trafficEvents.icmpUnassigned",
  "Unknown security index": "trafficEvents.icmpUnknownSecurityIndex",
  Unreachable: "trafficEvents.icmpUnreachable",
  "Unrecognized IPv6 option encountered":
    "trafficEvents.icmpUnrecognizedIpv6OptionEncountered",
  "Unrecognized Next Header type encountered":
    "trafficEvents.icmpUnrecognizedNextHeaderTypeEncountered",
  "Valid security index and SPI, but authentication failed":
    "trafficEvents.icmpValidSecurityIndexAndSpiButAuthenticationFailed",
  "Valid security index and SPI, but decryption failed":
    "trafficEvents.icmpValidSecurityIndexAndSpiButDecryptionFailed",
  "Valid security index, but invalid SPI":
    "trafficEvents.icmpValidSecurityIndexButInvalidSpi",
  "Unknown Type": "trafficEvents.icmpUnknownType",
  "Unknown Code": "trafficEvents.icmpUnknownCode",
};

export function localizeICMPLabel(
  label: string,
  t = englishTranslations,
): string {
  if (Object.hasOwn(labels, label)) return t(labels[label]);
  const unknown = /^(Type|Code) (\d+)$/.exec(label);
  if (unknown)
    return t(
      unknown[1] === "Type"
        ? "trafficEvents.icmpType"
        : "trafficEvents.icmpCode",
      { value: unknown[2] },
    );
  return label;
}
