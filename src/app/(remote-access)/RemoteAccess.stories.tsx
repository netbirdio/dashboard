import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, screen, userEvent, waitFor } from "storybook/test";
import RemoteAccessLayout from "@/app/(remote-access)/layout";
import RDPPage from "@/app/(remote-access)/peer/rdp/page";
import SSHPage from "@/app/(remote-access)/peer/ssh/page";
import VNCPage from "@/app/(remote-access)/peer/vnc/page";
import Button from "@/components/Button";
import LocaleSwitcher from "@/components/ui/LocaleSwitcher";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { RDPCertificateModal } from "@/modules/remote-access/rdp/RDPCertificateModal";
import { FINGERPRINT_CALCULATION_FAILED } from "@/modules/remote-access/rdp/useRDPCertificateHandler";
import { PEER } from "@/storybook/fixtures";
import { findText, settle } from "@/storybook/platform";

/* The browser SSH and RDP clients need the NetBird WASM client, which the
   stories do not load; only the states before and without it are captured. */
const meta: Meta = { title: "Pages/Platform/Remote Access" };
export default meta;
type Story = StoryObj;

const ssh = (query: Record<string, string>) => ({
  nextjs: { navigation: { pathname: "/peer/ssh", query } },
});
const rdp = (query: Record<string, string>) => ({
  nextjs: { navigation: { pathname: "/peer/rdp", query } },
});

const vnc = (query: Record<string, string>) => ({
  nextjs: { navigation: { pathname: "/peer/vnc", query } },
});

const sshPage = () => (
  <RemoteAccessLayout>
    <SSHPage />
  </RemoteAccessLayout>
);
const vncPage = () => (
  <RemoteAccessLayout>
    <VNCPage />
  </RemoteAccessLayout>
);
const rdpPage = () => (
  <RemoteAccessLayout>
    <RDPPage />
  </RemoteAccessLayout>
);

export const SSHStarting: Story = {
  parameters: ssh({}),
  render: sshPage,
  play: async () => {
    await settle(800);
  },
};

export const SSHPeerNotFound: Story = {
  parameters: {
    ...ssh({ id: "peer-deleted", user: "root", port: "22" }),
    api: {
      "GET /peers/:id": () => {
        throw new Error("not found");
      },
    },
  },
  render: sshPage,
  play: async () => {
    await findText(/may have been deleted/);
    await settle();
  },
};

export const RDPStarting: Story = {
  parameters: rdp({}),
  render: rdpPage,
  play: async () => {
    await settle(800);
  },
};

/* The credentials prompt opens before the client connects. */
export const RDPCredentials: Story = {
  parameters: rdp({ id: PEER.windows }),
  render: rdpPage,
  play: async () => {
    await findText(/password/i);
    await settle(1500);
  },
};

/* Without a WASM build to load, the client fails to start and the page says so. */
export const SSHClientError: Story = {
  parameters: ssh({ id: PEER.webServer, user: "root", port: "22" }),
  render: sshPage,
  play: async () => {
    await findText(/WebAssembly|WASM|Failed/);
    await settle();
  },
};

function CertificateFixture() {
  const [open, setOpen] = useState(false);
  return (
    <LocaleProvider>
      <LocaleSwitcher />
      <Button onClick={() => setOpen(true)}>Open certificate</Button>
      <RDPCertificateModal
        open={open}
        certificateInfo={{
          hostname: "peer-a",
          isChange: false,
          certificate: {
            hostname: "peer-a",
            fingerprint: FINGERPRINT_CALCULATION_FAILED,
            parseFailed: true,
          },
        }}
        onAccept={() => setOpen(false)}
        onReject={() => setOpen(false)}
      />
    </LocaleProvider>
  );
}

export const CertificateFeedbackInChinese: Story = {
  render: () => <CertificateFixture />,
  play: async () => {
    await userEvent.click(
      screen.getByRole("button", { name: "Interface language" }),
    );
    await userEvent.click(
      screen.getByRole("menuitemradio", { name: "简体中文" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Open certificate" }),
    );
    await waitFor(async () => {
      await expect(screen.getByText("无法计算指纹")).toBeVisible();
    });
    await expect(screen.getAllByText("无法解析").length).toBeGreaterThanOrEqual(
      2,
    );
  },
};

export const VNCNoPeer: Story = {
  parameters: vnc({}),
  render: vncPage,
  play: async () => {
    await findText(/No peer selected/);
    await settle();
  },
};

export const VNCPeerLoadFailed: Story = {
  parameters: {
    ...vnc({ id: "peer-deleted" }),
    api: {
      "GET /peers/:id": () => {
        throw new Error("not found");
      },
    },
  },
  render: vncPage,
  play: async () => {
    await findText(/Could not load this peer/);
    await settle();
  },
};

/* The connection form is always shown first, before any overlay is brought up.
   The peer is a Linux machine with the NetBird server enabled, so the form
   opens on the NetBird target with the Wayland notice under the session mode. */
export const VNCConnect: Story = {
  parameters: vnc({ id: PEER.webServer }),
  render: vncPage,
  play: async () => {
    await findText(/via VNC/);
    await settle(800);
  },
};

/* The external target swaps the session section for the port field. */
export const VNCConnectExternal: Story = {
  parameters: vnc({ id: PEER.webServer, target: "external" }),
  render: vncPage,
  play: async () => {
    await findText(/via VNC/);
    await settle(800);
  },
};
