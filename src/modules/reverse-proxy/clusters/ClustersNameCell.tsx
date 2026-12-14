import CopyToClipboardText from "@components/CopyToClipboardText";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import CircleIcon from "@/assets/icons/CircleIcon";
import { ReverseProxyCluster } from "@/interfaces/ReverseProxy";
import { ClusterTypeIndicator } from "@/modules/reverse-proxy/clusters/ClusterTypeIndicator";

type Props = {
  cluster: ReverseProxyCluster;
};

export default function ClustersNameCell({ cluster }: Readonly<Props>) {
  return (
    <div className="flex items-center gap-2.5 ml-2 min-w-0">
      <CircleIcon
        active={cluster.online}
        size={8}
        inactiveDot={"gray"}
        className={"shrink-0"}
      />
      <CopyToClipboardText
        message={`${cluster.address} has been copied to clipboard`}
        className={"min-w-0"}
      >
        <TextWithTooltip
          text={cluster.address}
          className={"font-medium"}
          fluid={true}
        />
      </CopyToClipboardText>
      <ClusterTypeIndicator cluster={cluster} />
    </div>
  );
}
