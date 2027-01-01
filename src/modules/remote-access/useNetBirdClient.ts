import { useApiCall } from "@utils/api";
import loadConfig from "@utils/config";
import { getBrowserInfo } from "@utils/helpers";
import { generateKeypair } from "@utils/wireguard";
import { trim } from "lodash";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { IronRDPWASMBridge } from "@/modules/remote-access/rdp/ironrdp-wasm-bridge";
import { installWebSocketProxy } from "@/modules/remote-access/rdp/websocket-proxy";

const config = loadConfig();

const WASM_CONFIG = {
  SCRIPT_PATH: "/wasm_exec.js",
  WASM_PATH: config.wasmPath,
  INIT_TIMEOUT: 10000,
  RETRY_DELAY: 100,
} as const;

export enum NetBirdStatus {
  DISCONNECTED = 0,
  CONNECTED = 1,
  CONNECTING = 2,
}

export enum WASMStatus {
  UNINITIALIZED,
  INITIALIZED,
  INITIALIZING,
}

type NetBirdState = {
  status: NetBirdStatus;
  wasmStatus: WASMStatus;
  error: string;
};

// TemporaryConnectResult is returned by connectTemporary. targetPubKey is
// the destination peer's identity public key reported by management;
// null on the early-exit path. keySessionId is the opaque handle for
// the per-session X25519 keypair the wasm helper minted (the private
// half stays inside wasm).
export type TemporaryConnectResult = {
  connected: boolean;
  targetPubKey: string | null;
  keySessionId: string | null;
};

class NetBirdStore {
  private state: NetBirdState = {
    status: NetBirdStatus.DISCONNECTED,
    wasmStatus: WASMStatus.UNINITIALIZED,
    error: "",
  };
  private listeners = new Set<() => void>();

  getState = (): NetBirdState => this.state;

  setState = (newState: Partial<NetBirdState>): void => {
    this.state = { ...this.state, ...newState };
    this.listeners.forEach((listener) => listener());
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

const netBirdStore = new NetBirdStore();

export const useNetBirdClient = () => {
  const t = useTranslations();
  const translateRef = useRef(t);
  useEffect(() => {
    translateRef.current = t;
  }, [t]);
  const netBirdClient = useRef<any>(null);
  const state = useSyncExternalStore(
    netBirdStore.subscribe,
    netBirdStore.getState,
    netBirdStore.getState,
  );
  const { status, wasmStatus, error } = state;
  const peerRequest = useApiCall(`/peers`);

  const rdpComponents = useRef<{
    bridge: IronRDPWASMBridge | null;
  }>({ bridge: null });

  const loadWASMRuntime = useCallback((): Promise<void> => {
    if (document.querySelector(`script[src="${WASM_CONFIG.SCRIPT_PATH}"]`)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = WASM_CONFIG.SCRIPT_PATH;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(
          new Error(translateRef.current("remoteAccess.wasmRuntimeLoadFailed")),
        );
      document.head.appendChild(script);
    });
  }, []);

  const loadGoClient = useCallback(async (): Promise<void> => {
    if ((window as any).NetBirdClient) return;

    const go = new (window as any).Go();
    const wasmModule = await WebAssembly.instantiateStreaming(
      fetch(WASM_CONFIG.WASM_PATH),
      go.importObject,
    );
    go.run(wasmModule.instance);

    const start = Date.now();
    while (Date.now() - start < WASM_CONFIG.INIT_TIMEOUT) {
      if ((window as any).NetBirdClient) return;
      await new Promise((resolve) =>
        setTimeout(resolve, WASM_CONFIG.RETRY_DELAY),
      );
    }
    throw new Error(translateRef.current("remoteAccess.wasmInitTimeout"));
  }, []);

  const initIronRDP = useCallback(() => {
    if (rdpComponents.current.bridge) return;

    installWebSocketProxy((...args) => translateRef.current(...args));
    rdpComponents.current = {
      bridge: new IronRDPWASMBridge((...args) => translateRef.current(...args)),
    };
  }, []);

  const initialize = useCallback(async (): Promise<WASMStatus> => {
    const currentStatus = netBirdStore.getState().wasmStatus;
    if (currentStatus === WASMStatus.INITIALIZED) return currentStatus;

    if (currentStatus === WASMStatus.INITIALIZING) {
      while (netBirdStore.getState().wasmStatus === WASMStatus.INITIALIZING) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const finalStatus = netBirdStore.getState().wasmStatus;
      if (finalStatus === WASMStatus.INITIALIZED) return finalStatus;
      throw new Error(translateRef.current("remoteAccess.wasmInitFailed"));
    }

    netBirdStore.setState({ wasmStatus: WASMStatus.INITIALIZING });
    try {
      await loadWASMRuntime();
      await loadGoClient();
      initIronRDP();
      netBirdStore.setState({ wasmStatus: WASMStatus.INITIALIZED });
      return WASMStatus.INITIALIZED;
    } catch (error) {
      netBirdStore.setState({
        wasmStatus: WASMStatus.UNINITIALIZED,
        error:
          error instanceof Error
            ? error.message
            : translateRef.current("remoteAccess.wasmInitializeFailed"),
      });
      throw error;
    }
  }, [loadWASMRuntime, loadGoClient, initIronRDP]);

  const initializeIronRDP = useCallback(async (): Promise<boolean> => {
    if (!rdpComponents.current.bridge) return false;
    try {
      await rdpComponents.current.bridge.initialize();
      return true;
    } catch {
      return false;
    }
  }, []);

  const connect = useCallback(
    async (privateKey: string): Promise<boolean> => {
      await initialize();

      if (typeof (window as any).NetBirdClient !== "function") {
        netBirdStore.setState({
          status: NetBirdStatus.DISCONNECTED,
          error: translateRef.current("remoteAccess.netbirdClientUnavailable"),
        });
        return false;
      }

      netBirdStore.setState({ status: NetBirdStatus.CONNECTING });

      try {
        netBirdClient.current = await (window as any).NetBirdClient({
          privateKey,
          logLevel: "info",
          managementURL: config.apiOrigin,
        });

        await netBirdClient.current.start();
        (window as any).netbird = netBirdClient.current;
        netBirdStore.setState({ status: NetBirdStatus.CONNECTED });
        return true;
      } catch (error) {
        netBirdStore.setState({
          status: NetBirdStatus.DISCONNECTED,
          error:
            error instanceof Error
              ? error.message
              : translateRef.current("remoteAccess.clientConnectionFailed"),
        });
        console.log(error);
        return false;
      }
    },
    [initialize],
  );

  const disconnect = useCallback(async (): Promise<void> => {
    if (!netBirdClient.current?.stop) {
      throw new Error(translateRef.current("remoteAccess.goClientNotReady"));
    }

    netBirdStore.setState({ status: NetBirdStatus.DISCONNECTED });
    await netBirdClient.current.stop();
    netBirdClient.current = null;
    delete (window as any).netbird;
    return Promise.resolve();
  }, []);

  // A terminal that mounts while another one's overlay is already up never ran
  // initialize, so its own ref is empty; the connected client is published on
  // window for exactly that case.
  const connectedClient = () =>
    netBirdClient.current ?? (window as any).netbird;

  const detectSSHServerType = useCallback(
    async (host: string, port: number, timeoutMs: number): Promise<boolean> => {
      const goClient = connectedClient();
      if (!goClient?.detectSSHServerType) {
        throw new Error(
          translateRef.current("remoteAccess.netbirdClientNotReady"),
        );
      }
      return goClient.detectSSHServerType(host, port, timeoutMs);
    },
    [],
  );

  const createSSHConnection = useCallback(
    async (
      host: string,
      port: number,
      username: string,
      jwtToken?: string,
      ipVersion?: string,
    ): Promise<any> => {
      const goClient = connectedClient();
      if (!goClient?.createSSHConnection) {
        throw new Error(translateRef.current("remoteAccess.goClientNotReady"));
      }
      return goClient.createSSHConnection(
        host,
        port,
        username,
        jwtToken,
        ipVersion,
      );
    },
    [],
  );

  const makeRequest = useCallback(async (url: string): Promise<any> => {
    if (!netBirdClient.current?.makeRequest) {
      throw new Error(translateRef.current("remoteAccess.goClientNotReady"));
    }
    return netBirdClient.current.makeRequest(url);
  }, []);

  const proxyRequest = useCallback(async (request: any): Promise<any> => {
    if (!netBirdClient.current?.proxyRequest) {
      throw new Error(translateRef.current("remoteAccess.goClientNotReady"));
    }
    return netBirdClient.current.proxyRequest(request);
  }, []);

  const setupRDPProxy = useCallback(
    async (hostname: string, port: string): Promise<string> => {
      if (!netBirdClient.current?.setupRDPProxy) {
        throw new Error(translateRef.current("remoteAccess.goClientNotReady"));
      }
      return netBirdClient.current.setupRDPProxy(hostname, port);
    },
    [],
  );

  const connectTemporary = useCallback(
    async (
      peerId: string,
      rules?: string[],
      // vncSessionKey asks for the per-session keypair a NetBird VNC session
      // authenticates with. SSH, RDP and VNC to an external server do not use
      // it, so it is minted only on request.
      options?: { vncSessionKey?: boolean },
    ): Promise<TemporaryConnectResult> => {
      const currentStatus = netBirdStore.getState().status;
      if (
        currentStatus === NetBirdStatus.CONNECTING ||
        currentStatus === NetBirdStatus.CONNECTED
      ) {
        return {
          connected: currentStatus === NetBirdStatus.CONNECTED,
          targetPubKey: null,
          keySessionId: null,
        };
      }

      netBirdStore.setState({ status: NetBirdStatus.CONNECTING });

      try {
        const keyPairs = generateKeypair();
        const browser = getBrowserInfo();
        const name =
          browser.name === ""
            ? "browser-client"
            : trim(
                `${browser.name.toLowerCase()}-${browser.version.toLowerCase()}-browser-client`,
              );
        // Mint a per-session X25519 keypair inside wasm; only the
        // session-id handle and the public key cross the JS boundary.
        // The wasm bundle must be initialized first.
        await initialize();
        let sessionPub: string | undefined;
        let keySessionId: string | null = null;
        const wasmGenerate = options?.vncSessionKey
          ? (window as any).netbirdGenerateVNCSessionKey
          : undefined;
        if (typeof wasmGenerate === "function") {
          const sk = wasmGenerate();
          if (
            sk &&
            typeof sk === "object" &&
            typeof sk.publicKey === "string"
          ) {
            sessionPub = sk.publicKey;
            keySessionId = sk.sessionId ?? null;
          }
        }
        const resp = (await peerRequest.post(
          {
            name,
            wg_pub_key: keyPairs.publicKey,
            rules: rules ?? [
              "tcp/22022",
              "tcp/3389",
              "tcp/44338",
              "netbird-ssh/22",
            ],
            ...(sessionPub ? { session_pub_key: sessionPub } : {}),
          },
          `/${peerId}/temporary-access`,
        )) as { target_pub_key?: string } | undefined;
        const targetPubKey = resp?.target_pub_key ?? null;
        const connected = await connect(keyPairs.privateKey);
        return { connected, targetPubKey, keySessionId };
      } catch (error) {
        netBirdStore.setState({ status: NetBirdStatus.DISCONNECTED });
        throw error;
      }
    },
    [connect, peerRequest, initialize],
  );

  useEffect(() => {
    initialize().catch(console.error);
  }, [initialize]);

  return {
    status,
    wasmStatus,
    error,
    client: netBirdClient.current,
    ironRDPBridge: rdpComponents.current.bridge,
    initialize,
    initializeIronRDP,
    connect,
    connectTemporary,
    disconnect,
    detectSSHServerType,
    createSSHConnection,
    makeRequest,
    proxyRequest,
    setupRDPProxy,
  };
};
