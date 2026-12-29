import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import IntegrationsPage from "@/app/(dashboard)/(cloud)/integrations/page";
import DashboardLayout from "@/layouts/DashboardLayout";
import {
  account,
  eventStreamSinks,
  freeSubscription,
} from "@/storybook/fixtures";
import { memoryApi, modalTab, walk } from "@/storybook/integrations";
import {
  click,
  clickText,
  dialog,
  findText,
  settle,
} from "@/storybook/platform";

/* The Event Streaming tab: a list of providers, each opening into its own
   page of sinks. The list API is kept in memory, so switching, adding,
   editing and deleting all work while browsing a story. */
const meta: Meta = {
  title: "Pages/Platform/Cloud/Event Streaming",
  tags: ["cloud"],
  // The AWS wizards draw example credentials from Math.random for their placeholders.
  beforeEach: () => {
    const random = Math.random;
    let seed = 42;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return () => {
      Math.random = random;
    };
  },
  render: () => (
    <DashboardLayout>
      <IntegrationsPage />
    </DashboardLayout>
  ),
  parameters: {
    nextjs: {
      navigation: {
        pathname: "/integrations",
        query: { tab: "event-streaming" },
      },
    },
  },
};
export default meta;
type Story = StoryObj;

// A fresh store per story, so changes made in one story don't leak into the next.
const api = (sinks: typeof eventStreamSinks = eventStreamSinks) => ({
  api: memoryApi("/integrations/event-streaming", sinks),
});

const listed = async () => {
  await findText("Amazon Data Firehose");
  await settle(400);
};

const openProvider = async (provider: string) => {
  await listed();
  await clickText(provider);
  await findText("Sinks");
  (document.activeElement as HTMLElement | null)?.blur();
  await settle(400);
};

const provider = (name: string): Story => ({
  parameters: api(),
  play: () => openProvider(name),
});

const edit = (name: string, sink: string, modalTabIndex?: number): Story => ({
  parameters: api(),
  play: async () => {
    await openProvider(name);
    await click(document.querySelector(`[aria-label='Edit ${sink}']`));
    await dialog();
    if (modalTabIndex !== undefined) await modalTab(modalTabIndex);
    await settle(400);
  },
});

const setup = (name: string, steps: number): Story => ({
  parameters: api(),
  play: async () => {
    await openProvider(name);
    await clickText("Add sink");
    await dialog();
    await settle();
    await walk(steps);
  },
});

export const Providers: Story = { parameters: api(), play: listed };
export const ProvidersNoneConfigured: Story = {
  parameters: api([]),
  play: listed,
};
export const ProvidersDisabled: Story = {
  parameters: api(eventStreamSinks.map((s) => ({ ...s, enabled: false }))),
  play: listed,
};
export const UserEmailsEnabled: Story = {
  parameters: {
    api: {
      ...api().api,
      "GET /accounts": [
        {
          ...account,
          settings: {
            ...account.settings,
            extra: {
              ...account.settings.extra,
              user_email_mapping_enabled: true,
            },
          },
        },
      ],
    },
  },
  play: listed,
};
export const EnableUserEmailsConfirm: Story = {
  parameters: api(),
  play: async () => {
    await listed();
    await clickText("Include user emails");
    await findText("Include user emails in streamed events?");
    await settle(300);
  },
};
export const Locked: Story = {
  parameters: {
    api: {
      // The backend rejects the list without the plan.
      "GET /integrations/event-streaming": () =>
        new Response("{}", { status: 403 }),
      "GET /integrations/billing/subscription": freeSubscription,
      "GET /integrations/billing/usage": {
        active_users: 3,
        total_users: 3,
        active_peers: 12,
        total_peers: 15,
      },
    },
  },
  play: listed,
};

export const Datadog = provider("Datadog");
export const AmazonS3 = provider("Amazon S3");
export const GenericHTTP = provider("Generic HTTP");
export const AmazonDataFirehoseNoSinks = provider("Amazon Data Firehose");

export const DeleteSink: Story = {
  parameters: api(),
  play: async () => {
    await openProvider("Datadog");
    await click(document.querySelector("[aria-label='Delete Datadog EU']"));
    await findText("Delete Datadog EU?");
    await settle(300);
  },
};

export const DatadogEdit = edit("Datadog", "Datadog EU");
export const AmazonS3Edit = edit("Amazon S3", "Audit archive");
export const GenericHTTPEditGeneral = edit("Generic HTTP", "Security SIEM", 0);
export const GenericHTTPEditHeaders = edit("Generic HTTP", "Security SIEM", 1);
export const GenericHTTPEditBodyTemplate = edit(
  "Generic HTTP",
  "Security SIEM",
  2,
);
export const GenericHTTPEditDangerZone = edit(
  "Generic HTTP",
  "Security SIEM",
  3,
);

export const DatadogSetup0 = setup("Datadog", 0);
export const DatadogSetup1 = setup("Datadog", 1);
export const AmazonS3Setup0 = setup("Amazon S3", 0);
export const AmazonS3Setup1 = setup("Amazon S3", 1);
export const AmazonS3Setup2 = setup("Amazon S3", 2);
export const AmazonDataFirehoseSetup0 = setup("Amazon Data Firehose", 0);
export const AmazonDataFirehoseSetup1 = setup("Amazon Data Firehose", 1);
export const AmazonDataFirehoseSetup2 = setup("Amazon Data Firehose", 2);
export const GenericHTTPSetup0 = setup("Generic HTTP", 0);
export const GenericHTTPSetup1 = setup("Generic HTTP", 1);
export const GenericHTTPSetup2 = setup("Generic HTTP", 2);
