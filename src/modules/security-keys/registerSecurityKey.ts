import { base64urlToBuffer, bufferToBase64url } from "@utils/base64url";
import {
  SecurityKeyRegistrationOptions,
  SecurityKeyRequest,
} from "@/interfaces/SecurityKey";

/**
 * createSecurityKeyCredential asks the browser to create a credential on a
 * security key and returns it in the encoding the API expects.
 */
export const createSecurityKeyCredential = async (
  options: SecurityKeyRegistrationOptions,
  signal: AbortSignal,
): Promise<SecurityKeyRequest["credential"]> => {
  const publicKey: PublicKeyCredentialCreationOptions & { hints?: string[] } = {
    challenge: base64urlToBuffer(options.challenge),
    rp: { id: options.rp_id, name: options.rp_name },
    user: {
      id: base64urlToBuffer(options.user_id),
      name: options.user_name,
      displayName: options.user_display_name,
    },
    pubKeyCredParams: options.algorithms.map((alg) => ({
      type: "public-key",
      alg,
    })),
    excludeCredentials: options.exclude_credentials.map((id) => ({
      type: "public-key",
      id: base64urlToBuffer(id),
    })),
    timeout: options.timeout,
    attestation: "direct",
    authenticatorSelection: {
      authenticatorAttachment: "cross-platform",
      residentKey: "discouraged",
      requireResidentKey: false,
      userVerification: "discouraged",
    },
    hints: ["security-key"],
  };
  const credential = (await navigator.credentials.create({
    signal,
    publicKey,
  })) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAttestationResponse;

  return {
    id: bufferToBase64url(credential.rawId),
    client_data_json: bufferToBase64url(response.clientDataJSON),
    attestation_object: bufferToBase64url(response.attestationObject),
  };
};

/**
 * registrationErrorMessage returns a readable message for a failed security key
 * registration, raised by either the browser or the API.
 */
export const registrationErrorMessage = (error: unknown): string => {
  const { name, message } = error as { name?: string; message?: string };
  switch (name) {
    case "NotAllowedError":
      return "The registration was cancelled or timed out.";
    case "InvalidStateError":
      return "This security key is already registered.";
    default:
      if (!message) return "Something went wrong...";
      return message.charAt(0).toUpperCase() + message.slice(1);
  }
};
