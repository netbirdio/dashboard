"use client";

import FullScreenLoading from "@components/ui/FullScreenLoading";
import { getOperatingSystem } from "@hooks/useOperatingSystem";
import useFetchApi from "@utils/api";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { OperatingSystem } from "@/interfaces/OperatingSystem";
import type { Peer } from "@/interfaces/Peer";
import { sendErrorNotification } from "@/modules/remote-access/errorNotification";
import {
  hasReportedCursor,
  isNetBirdVNCSupportedOnOS,
} from "@/modules/remote-access/osSupport";
import {
  NetBirdStatus,
  useNetBirdClient,
} from "@/modules/remote-access/useNetBirdClient";
import {
  useVNC,
  type VNCMode,
  VNCStatus,
  type VNCTarget,
} from "@/modules/remote-access/vnc/useVNC";
import {
  useVNCQueryParams,
  type VNCSettings,
} from "@/modules/remote-access/vnc/useVNCQueryParams";
import {
  type VNCConnectChoice,
  VNCConnectModal,
} from "@/modules/remote-access/vnc/VNCConnectModal";
import { VNCPasswordModal } from "@/modules/remote-access/vnc/VNCPasswordModal";
import VNCToolbar from "@/modules/remote-access/vnc/VNCToolbar";

// Network range exposed by the NetBird agent for the embedded VNC server.
// Must match the listener registered in client/vnc/server on the peer side.
const VNC_NETWORK_RANGE = "netbird-vnc/25900";

// temporaryAccessRules names the port the grant has to open. NetBird's server
// is behind its own named range; a third-party one is an ordinary TCP port on
// the peer, so the grant is scoped to exactly that port and nothing else.
const temporaryAccessRules = (target: VNCTarget, port: number) =>
  target === "external" ? [`tcp/${port}`] : [VNC_NETWORK_RANGE];

export default function VNCPage() {
  const {
    peerId,
    mode: initialMode,
    username: initialUser,
    ipVersion,
    target: initialTarget,
    port: initialPort,
    settings,
    ready,
  } = useVNCQueryParams();

  const {
    data: peer,
    isLoading: isPeerLoading,
    error: peerError,
  } = useFetchApi<Peer>(`/peers/${peerId}`, true, false, !!peerId);

  return (
    <div className="w-screen h-screen overflow-hidden fixed inset-0">
      {peerId && peer && !isPeerLoading ? (
        <VNCSession
          key={peer.id}
          peer={peer}
          initialMode={initialMode}
          initialUsername={initialUser}
          ipVersion={ipVersion}
          initialTarget={initialTarget}
          initialPort={initialPort}
          settings={settings}
        />
      ) : ready && !peerId ? (
        <MissingPeerError />
      ) : peerError ? (
        // Without this the window spins forever: the request has settled, so
        // there is no loading left to wait for, and no peer to render either.
        <PeerLoadError />
      ) : (
        <FullScreenLoading />
      )}
    </div>
  );
}

function PeerLoadError() {
  const t = useTranslations();
  return (
    <div className="w-full h-full flex items-center justify-center flex-col text-center gap-3 bg-nb-gray-950 p-6">
      <div className="text-nb-gray-200 text-base">
        {t("remoteAccess.vncPeerLoadFailed")}
      </div>
      <div className="text-sm text-nb-gray-400">
        {t("remoteAccess.vncPeerLoadHelp")}
      </div>
    </div>
  );
}

function MissingPeerError() {
  const t = useTranslations();
  return (
    <div className="w-full h-full flex items-center justify-center flex-col text-center gap-3 bg-nb-gray-950 p-6">
      <div className="text-nb-gray-200 text-base">
        {t("remoteAccess.vncNoPeerSelected")}
      </div>
      <div className="text-sm text-nb-gray-400">
        {t("remoteAccess.vncNoPeerHelp")}
      </div>
    </div>
  );
}

type Props = {
  peer: Peer;
  initialMode: VNCMode;
  initialUsername: string;
  ipVersion: string | null;
  initialTarget: VNCTarget;
  initialPort: number;
  settings: VNCSettings;
};

function VNCSession({
  peer,
  initialMode,
  initialUsername,
  ipVersion,
  initialTarget,
  initialPort,
  settings,
}: Props) {
  const t = useTranslations();
  const client = useNetBirdClient();
  const vnc = useVNC(client);
  const [isNetBirdConnecting, setIsNetBirdConnecting] = useState(false);
  const connected = useRef(false);
  const connectedOnce = useRef(false);
  // connectFailed latches a connect error so the effect doesn't retry in a
  // tight loop (state change re-runs the effect, which would re-popup the
  // notification). User must reload / change mode to clear it.
  const [connectFailed, setConnectFailed] = useState(false);
  // connectAttempt is bumped to ask for another connect. See handleReconnect.
  const [connectAttempt, setConnectAttempt] = useState(0);
  // timeoutRetried keeps the one automatic retry to one, per choice.
  const timeoutRetried = useRef(false);
  // passwordRejected carries the last attempt's outcome into the prompt that
  // reopens after it, so the operator is told the password was refused rather
  // than being asked the same question with no explanation.
  const [passwordRejected, setPasswordRejected] = useState(false);
  // targetPubKey is the destination daemon's identity public key,
  // captured from the temporary-access response so the wasm proxy can
  // verify the X25519 challenge.
  const [targetPubKey, setTargetPubKey] = useState<string>("");
  // keySessionId is the opaque handle to the wasm-resident X25519
  // session key minted alongside the temporary-access call.
  const [keySessionId, setKeySessionId] = useState<string>("");
  // grantedScope records what the current temporary access was opened for, so
  // a later change of server or port is noticed rather than silently dialing
  // a port no policy covers.
  const grantedScope = useRef<string | null>(null);

  const peerOSType = getOperatingSystem(peer?.os);
  // The NetBird path needs both halves: a capturer shipped for this system,
  // and the server switched on. They are kept apart because the advice
  // differs, "enable it" being useless where there is nothing to enable.
  const netbirdSupported = isNetBirdVNCSupportedOnOS(peer?.os);
  const netbirdEnabled = !!peer?.local_flags?.server_vnc_allowed;
  const netbirdAvailable = netbirdSupported && netbirdEnabled;

  // The committed decision. The modal keeps the draft and hands it over on
  // Connect, so nothing here changes while the operator is still choosing.
  const [choice, setChoice] = useState<VNCConnectChoice>({
    target: netbirdAvailable ? initialTarget : "external",
    port: initialPort,
    mode: initialMode,
    username: initialUsername,
    ipVersion: ipVersion === "4" || ipVersion === "6" ? ipVersion : "",
  });
  const { target, port: portNumber, mode, username, ipVersion: ipVer } = choice;
  const isExternal = target === "external";
  const scope = useMemo(
    () => temporaryAccessRules(target, portNumber).join(","),
    [target, portNumber],
  );

  // The setup screen is always shown first and after a failed attempt: any
  // peer may be running a third-party VNC server, so the choice between it and
  // NetBird's own exists on every operating system.
  const [showSetup, setShowSetup] = useState(true);

  useEffect(() => {
    document.title = t("remoteAccess.vncDocumentTitle", {
      peer: peer.name,
      ip: peer.ip,
    });
  }, [t, peer.ip, peer.name]);

  const connectNetBird = useCallback(async () => {
    if (!peer?.id) return;

    const rules = temporaryAccessRules(target, portNumber);

    // The grant is scoped to the port it was asked for, so a different server
    // or port needs a fresh one. Without this the dial would be dropped by a
    // policy that covers the previous choice and the failure would look like
    // the peer's fault.
    const grantOutdated =
      client.status === NetBirdStatus.CONNECTED &&
      grantedScope.current !== scope;
    if (!grantOutdated && client.status !== NetBirdStatus.DISCONNECTED) return;

    // Held from before the old client is stopped until the new one settles, so
    // the auto-connect effect cannot start a second connection while the first
    // is still being torn down.
    setIsNetBirdConnecting(true);
    try {
      if (grantOutdated) {
        try {
          await client.disconnect();
          grantedScope.current = null;
        } catch (error) {
          setConnectFailed(true);
          sendErrorNotification(
            t("remoteAccess.netbirdConnectionError"),
            (error as Error).message,
          );
          return;
        }
      }

      const result = await client.connectTemporary(peer.id!, rules, {
        vncSessionKey: !isExternal,
      });
      // connectTemporary reports a client that failed to start by resolving
      // with connected: false rather than throwing.
      if (!result.connected) {
        setConnectFailed(true);
        sendErrorNotification(
          t("remoteAccess.netbirdConnectionError"),
          t("remoteAccess.vncNetbirdConnectFailed"),
        );
        return;
      }
      // NetBird's own server is authenticated by the session key pair, which
      // is only ever valid as a pair: one half from this grant combined with
      // the other from an earlier one would fail the identity check. A client
      // that cannot mint it (an older build without VNC support) lands here.
      if (!isExternal) {
        if (!result.targetPubKey || !result.keySessionId) {
          setConnectFailed(true);
          sendErrorNotification(
            t("remoteAccess.netbirdConnectionError"),
            t("remoteAccess.vncSessionKeysUnavailable"),
          );
          return;
        }
        setTargetPubKey(result.targetPubKey);
        setKeySessionId(result.keySessionId);
      }
      grantedScope.current = scope;
    } catch (error) {
      // Latch the failure so the auto-connect effect doesn't re-fire the
      // moment connectTemporary resets the status to DISCONNECTED, which
      // would spam the toast in a tight loop. User clears it via Reconnect.
      setConnectFailed(true);
      sendErrorNotification(
        t("remoteAccess.netbirdConnectionError"),
        (error as Error).message,
      );
    } finally {
      setIsNetBirdConnecting(false);
    }
  }, [
    peer?.id,
    client,
    sendErrorNotification,
    t,
    target,
    portNumber,
    scope,
    isExternal,
  ]);

  // Held back until the setup screen is done with, the way RDP and SSH hold
  // theirs until the credentials dialog is answered. Bringing the overlay up
  // registers a peer and opens a temporary access policy, so it waits for the
  // operator to have chosen what to open it for.
  useEffect(() => {
    // A connected client whose grant covers a different server or port, or
    // that has no recorded grant because the last one came back without its
    // keys, has to be brought back through connectNetBird, which drops it and
    // asks again.
    const grantOutdated =
      client.status === NetBirdStatus.CONNECTED &&
      grantedScope.current !== scope;
    if (
      (client.status === NetBirdStatus.DISCONNECTED || grantOutdated) &&
      !showSetup &&
      !isNetBirdConnecting &&
      !connected.current &&
      !connectFailed
    ) {
      connectNetBird().catch(console.error);
    }
  }, [
    client.status,
    connectNetBird,
    isNetBirdConnecting,
    connectFailed,
    showSetup,
    scope,
  ]);

  // Start VNC session when NetBird is connected (auto-connect unless setup is shown).
  useEffect(() => {
    if (
      client.status === NetBirdStatus.CONNECTED &&
      vnc.status === VNCStatus.DISCONNECTED &&
      !connected.current &&
      !isNetBirdConnecting &&
      !showSetup &&
      !connectFailed &&
      // Never dial on a grant opened for a different server or port.
      grantedScope.current === scope &&
      // Only the NetBird path is authenticated by a session key, so only it
      // waits for one. Requiring it for an external connection would hang
      // forever on a grant that never carries one.
      (isExternal || (targetPubKey && keySessionId))
    ) {
      connected.current = true;
      vnc
        .connect({
          hostname: peer.dns_label || peer.ip,
          port: isExternal ? portNumber : 5900,
          target,
          mode,
          ipVersion: ipVer || undefined,
          username: mode === "session" ? username : undefined,
          width: mode === "session" ? window.innerWidth : undefined,
          height: mode === "session" ? window.innerHeight : undefined,
          scale: settings.scale,
          resize: settings.resize,
          quality: settings.quality,
          dotCursor: settings.dotCursor,
          peerPublicKey: isExternal ? undefined : targetPubKey,
          keySessionId: isExternal ? undefined : keySessionId,
        })
        .catch(() => {
          // useVNC reports the error via vnc.error; the effect below shows
          // the inline panel. Just clear our retry guard and latch the
          // failure.
          connected.current = false;
          setConnectFailed(true);
        });
    }
  }, [
    client.status,
    vnc.connect,
    vnc.status,
    peer.dns_label,
    peer.ip,
    ipVer,
    isNetBirdConnecting,
    showSetup,
    mode,
    username,
    settings,
    connectFailed,
    targetPubKey,
    keySessionId,
    isExternal,
    target,
    portNumber,
    scope,
    connectAttempt,
  ]);

  // Track when VNC first connects, and grab keyboard focus once the
  // canvas container has been re-rendered as visible (the connect event
  // from noVNC fires while we're still in the "hidden" branch, so the
  // focus call would otherwise be a no-op).
  useEffect(() => {
    if (vnc.status === VNCStatus.CONNECTED) {
      connectedOnce.current = true;
      const t = setTimeout(() => vnc.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [vnc.status, vnc.focus]);

  /* eslint-disable react-hooks/set-state-in-effect -- the failure handling reacts
     to an error reported by the VNC hook, which has no callback to hang it on */
  useEffect(() => {
    if (vnc.error) {
      // The inline panel on the setup / disconnect screen carries the
      // message permanently, so we don't fire a toast on top of it.
      // Stop the auto-connect effect from looping and surface the
      // Reconnect path. Session-mode peers also bounce back to setup so
      // the user can adjust username / mode. connectedOnce is only true
      // if we got at least one frame.
      if (!connectedOnce.current) {
        connected.current = false;
        // A dial that timed out is worth one more go before it is shown: the
        // access the grant opened does not reach the peer the instant it is
        // asked for, and the first attempt can go out ahead of it. Once only,
        // so a peer that is genuinely not answering still reports it.
        if (vnc.errorDetail?.retryable && !timeoutRetried.current) {
          timeoutRetried.current = true;
          setConnectAttempt((n) => n + 1);
          return;
        }
        // A rejected password is answerable where it was asked. The server has
        // dropped the connection, so the only way back to the prompt is to
        // connect again; sending them to the connection form instead would
        // make them re-pick a server and port that were never the problem.
        if (vnc.errorDetail?.badPassword) {
          setPasswordRejected(true);
          setConnectAttempt((n) => n + 1);
          return;
        }
        setConnectFailed(true);
        setShowSetup(true);
      }
    }
  }, [vnc.error, vnc.errorDetail]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Its own effect so a VNC error changing does not announce the same client
  // error a second time.
  useEffect(() => {
    if (client.error) {
      sendErrorNotification(t("remoteAccess.netbirdClientError"), client.error);
    }
  }, [client.error, t]);

  // Backing out of the password prompt returns to the connection form, which
  // is the last point the operator actually chose anything. Tearing the window
  // down to its disconnected state would leave them with a Reconnect that asks
  // the same question again.
  const handlePasswordCancel = () => {
    vnc.disconnect();
    setPasswordRejected(false);
    connected.current = false;
    connectedOnce.current = false;
    setShowSetup(true);
  };

  const handleConnectChoice = (next: VNCConnectChoice) => {
    setChoice(next);
    setShowSetup(false);
    setConnectFailed(false);
    // A different server or port is a fresh proposition, so it gets its own
    // retry rather than inheriting the last one's.
    timeoutRetried.current = false;
  };

  const handleReconnect = async () => {
    connected.current = false;
    connectedOnce.current = false;
    setConnectFailed(false);
    vnc.disconnect();
    // Re-arm the connect effect explicitly. Everything else this touches is
    // either a ref or already at the value being set, so after a session the
    // operator ended by hand there would be nothing for React to notice and
    // the effect would not run again.
    setConnectAttempt((n) => n + 1);
    timeoutRetried.current = false;
    await connectNetBird();
  };

  const isLoading =
    client.status === NetBirdStatus.CONNECTING ||
    vnc.status === VNCStatus.CONNECTING ||
    isNetBirdConnecting;

  // vncWaitElapsed swaps the "Connecting to VNC" label for a hint that
  // approval may be pending once the wait has run long enough that the
  // host prompt is the most likely thing we're blocked on. The peer may
  // have approval disabled, so the phrasing stays tentative. An external
  // server has no approval step at all, so it never waits on one.
  const [vncWaitElapsed, setVncWaitElapsed] = useState(false);
  useEffect(() => {
    if (isExternal || vnc.status !== VNCStatus.CONNECTING) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the hint when the wait ends
      setVncWaitElapsed(false);
      return;
    }
    const t = setTimeout(() => setVncWaitElapsed(true), 2500);
    return () => clearTimeout(t);
  }, [vnc.status, isExternal]);

  const loadingLabel = (() => {
    if (isNetBirdConnecting) return t("remoteAccess.vncRequestingAccess");
    if (client.status === NetBirdStatus.CONNECTING)
      return t("remoteAccess.vncConnectingOverlay");
    if (vnc.status === VNCStatus.CONNECTING) {
      return vncWaitElapsed
        ? t("remoteAccess.vncConnectingApproval")
        : t("remoteAccess.vncConnecting");
    }
    return undefined;
  })();

  // Show disconnected screen with reconnect when a session ended or the
  // connect attempt failed. A failure that bounced back to the setup form
  // shows the form instead, which carries the error itself.
  if (
    vnc.status === VNCStatus.DISCONNECTED &&
    // connectedOnce is only written alongside a status change or a state
    // update, so every render that matters sees its current value.
    // eslint-disable-next-line react-hooks/refs
    (connectedOnce.current || connectFailed) &&
    !showSetup &&
    !isLoading
  ) {
    return (
      <div className="w-full h-full flex items-center justify-center flex-col text-center gap-4 bg-nb-gray-950">
        <div className="text-nb-gray-200 font-normal text-base flex gap-2 items-center justify-center">
          {t("remoteAccess.vncDisconnectedFrom", { peer: peer.name })}
          <button
            className="underline-offset-4 items-center transition-all duration-200 inline-flex gap-1 text-netbird hover:underline font-normal"
            onClick={handleReconnect}
          >
            {t("remoteAccess.reconnect")}
          </button>
        </div>
        {vnc.error && (
          <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2 max-w-md">
            {vnc.error}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {showSetup && (
        <VNCConnectModal
          open={true}
          peer={peer}
          netbirdSupported={netbirdSupported}
          netbirdEnabled={netbirdEnabled}
          initial={choice}
          error={vnc.error || undefined}
          loading={isLoading}
          onConnect={handleConnectChoice}
        />
      )}

      {isLoading && !vnc.credentialsRequired && !showSetup && (
        <FullScreenLoading label={loadingLabel} />
      )}

      {vnc.credentialsRequired && (
        <VNCPasswordModal
          open={true}
          peerName={peer.name}
          port={portNumber}
          rejected={passwordRejected}
          onSubmit={(password) => {
            setPasswordRejected(false);
            return vnc.sendPassword(password);
          }}
          onCancel={handlePasswordCancel}
        />
      )}

      {vnc.status === VNCStatus.CONNECTED && (
        <VNCToolbar
          external={isExternal}
          onCtrlAltDel={
            peerOSType === OperatingSystem.WINDOWS
              ? vnc.sendCtrlAltDel
              : undefined
          }
          // Paste types the text with a NetBird-specific message so it lands
          // on login screens too. An external server can only be handed the
          // clipboard, which the focus handler already does on its own, so the
          // button would promise something it cannot do and repeat something
          // already happening.
          onPaste={
            vnc.viewOnly || isExternal
              ? undefined
              : vnc.pasteFromHostClipboard
          }
          showRemoteCursor={vnc.showRemoteCursor}
          onToggleRemoteCursor={
            // The remote cursor is requested with a NetBird-specific RFB
            // message, so the control has nothing to switch on an external
            // server and is left out rather than shown doing nothing.
            isExternal || vnc.viewOnly || !hasReportedCursor(peer?.os)
              ? undefined
              : vnc.setShowRemoteCursor
          }
          viewOnly={vnc.viewOnly}
          onDisconnect={vnc.disconnect}
        />
      )}

      <div
        ref={vnc.containerRef}
        tabIndex={-1}
        onKeyDownCapture={vnc.handlePasteShortcut}
        onContextMenu={(e) => e.preventDefault()}
        // The paste is handled from the keydown instead. Chromium delivers this
        // event even when the keydown was preventDefault'd, so acting on both
        // would type the clipboard twice.
        onPaste={(e) => e.preventDefault()}
        className={
          vnc.status === VNCStatus.CONNECTED
            ? "w-full h-full bg-black vnc-cursor outline-none" +
              // In view-only mode the host cursor is baked into the
              // framebuffer but the viewer still needs to see their own
              // pointer for orientation, so we keep the local cursor
              // visible. In control mode we hide it to avoid two cursors
              // tracking together.
              (vnc.showRemoteCursor && !vnc.viewOnly
                ? " vnc-cursor-remote"
                : "")
            : "hidden"
        }
      />
    </>
  );
}
