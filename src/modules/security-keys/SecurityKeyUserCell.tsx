import { useUsers } from "@/contexts/UsersProvider";
import EmptyRow from "@/modules/common-table-rows/EmptyRow";
import { SmallUserAvatar } from "@/modules/users/SmallUserAvatar";

type Props = {
  userId: string;
};

export default function SecurityKeyUserCell({ userId }: Readonly<Props>) {
  const { users } = useUsers();
  const user = users?.find((u) => u.id === userId);

  if (!userId) return <EmptyRow />;

  return (
    <div
      className={
        "flex items-center gap-2 text-nb-gray-300 dark:text-neutral-300"
      }
    >
      <SmallUserAvatar
        name={user?.name}
        email={user?.email}
        id={userId}
        size={"sm"}
      />
      <span className={"truncate max-w-[200px]"}>
        {user?.name || user?.email || userId}
      </span>
    </div>
  );
}
