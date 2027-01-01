import { englishTranslations, type MessageId } from "@/i18n/translate";

export type RDPTranslator = (
  ...args: Parameters<typeof englishTranslations>
) => string;

export const IRON_ERROR_KIND_NAMES = [
  "General",
  "WrongPassword",
  "LogonFailure",
  "AccessDenied",
  "RDCleanPath",
  "ProxyConnect",
  "NegotiationFailure",
] as const;

const kindMessages: Partial<
  Record<(typeof IRON_ERROR_KIND_NAMES)[number], MessageId>
> = {
  WrongPassword: "remoteAccess.rdpWrongPassword",
  LogonFailure: "remoteAccess.rdpLogonFailure",
  AccessDenied: "remoteAccess.rdpAccessDenied",
  RDCleanPath: "remoteAccess.rdpHostConnectionFailed",
  ProxyConnect: "remoteAccess.rdpProxyConnectionFailed",
  NegotiationFailure: "remoteAccess.rdpNegotiationFailed",
};

const wsaMessages: Record<number, MessageId> = {
  10004: "remoteAccess.wsaInterruptedSystemCall",
  10009: "remoteAccess.wsaBadFileDescriptor",
  10013: "remoteAccess.wsaPermissionDenied",
  10014: "remoteAccess.wsaBadAddress",
  10022: "remoteAccess.wsaInvalidArgument",
  10024: "remoteAccess.wsaTooManyOpenFiles",
  10035: "remoteAccess.wsaResourceTemporarilyUnavailable",
  10036: "remoteAccess.wsaOperationNowInProgress",
  10037: "remoteAccess.wsaOperationAlreadyInProgress",
  10038: "remoteAccess.wsaSocketOperationOnNonsocket",
  10039: "remoteAccess.wsaDestinationAddressRequired",
  10040: "remoteAccess.wsaMessageTooLong",
  10041: "remoteAccess.wsaProtocolWrongTypeForSocket",
  10042: "remoteAccess.wsaBadProtocolOption",
  10043: "remoteAccess.wsaProtocolNotSupported",
  10044: "remoteAccess.wsaSocketTypeNotSupported",
  10045: "remoteAccess.wsaOperationNotSupported",
  10046: "remoteAccess.wsaProtocolFamilyNotSupported",
  10047: "remoteAccess.wsaAddressFamilyNotSupportedByProtocolFamily",
  10048: "remoteAccess.wsaAddressAlreadyInUse",
  10049: "remoteAccess.wsaCannotAssignRequestedAddress",
  10050: "remoteAccess.wsaNetworkIsDown",
  10051: "remoteAccess.wsaNetworkIsUnreachable",
  10052: "remoteAccess.wsaNetworkDroppedConnectionOnReset",
  10053: "remoteAccess.wsaSoftwareCausedConnectionAbort",
  10054: "remoteAccess.wsaConnectionResetByPeer",
  10055: "remoteAccess.wsaNoBufferSpaceAvailable",
  10056: "remoteAccess.wsaSocketIsAlreadyConnected",
  10057: "remoteAccess.wsaSocketIsNotConnected",
  10058: "remoteAccess.wsaCannotSendAfterSocketShutdown",
  10060: "remoteAccess.wsaConnectionTimedOut",
  10061: "remoteAccess.wsaConnectionRefused",
  10064: "remoteAccess.wsaHostIsDown",
  10065: "remoteAccess.wsaNoRouteToHost",
  10067: "remoteAccess.wsaTooManyProcesses",
  10091: "remoteAccess.wsaNetworkSubsystemIsUnavailable",
  10092: "remoteAccess.wsaWinsockVersionNotSupported",
  10093: "remoteAccess.wsaSuccessfulWSAStartupNotYetPerformed",
  10101: "remoteAccess.wsaGracefulShutdownInProgress",
  10109: "remoteAccess.wsaClassTypeNotFound",
  11001: "remoteAccess.wsaHostNotFound",
  11002: "remoteAccess.wsaNonauthoritativeHostNotFound",
  11003: "remoteAccess.wsaThisIsANonrecoverableError",
  11004: "remoteAccess.wsaValidNameNoDataRecordOfRequestedType",
};

export function formatRDCleanPathError(
  backtrace: string,
  t: RDPTranslator = englishTranslations,
): string {
  const wsa = /WSA last error = (\d+)/.exec(backtrace);
  if (wsa) {
    const code = Number(wsa[1]);
    return t("remoteAccess.rdpWsaConnectionFailed", {
      code: wsa[1],
      description: t(wsaMessages[code] ?? "remoteAccess.rdpUnknownError"),
    });
  }
  const http = /HTTP status code = (\d+)/.exec(backtrace);
  return http
    ? t("remoteAccess.rdpHttpConnectionFailed", { status: http[1] })
    : backtrace;
}

// Translate structured client errors; keep an unknown remote diagnostic verbatim.
export function getRDPErrorMessage(
  error: unknown,
  t: RDPTranslator = englishTranslations,
): string {
  const ironError = error as {
    __wbg_ptr?: number;
    kind?: () => number;
    backtrace?: () => string;
  } | null;
  if (ironError?.__wbg_ptr) {
    try {
      const kind =
        typeof ironError.kind === "function" ? ironError.kind() : undefined;
      const name = kind === undefined ? undefined : IRON_ERROR_KIND_NAMES[kind];
      const id = name ? kindMessages[name] : undefined;
      if (id) return t(id);
      if (typeof ironError.backtrace === "function") {
        const backtrace = ironError.backtrace();
        if (/WSA last error = \d+|HTTP status code = \d+/.test(backtrace))
          return formatRDCleanPathError(backtrace, t);
        const reason =
          /reason:\s*(.+)/.exec(backtrace)?.[1].trim() ??
          backtrace.replace(/^\[[^\]]*\]\s*/, "").trim();
        if (reason) return t("remoteAccess.rdpSessionError", { reason });
      }
    } catch {
      // Malformed foreign errors still use their original message or a safe fallback.
    }
  }
  return error instanceof Error && error.message
    ? error.message
    : t("remoteAccess.rdpConnectionFailed");
}
