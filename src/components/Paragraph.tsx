import { cn } from "@utils/helpers";
import React from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
  id?: string;
  role?: React.AriaRole;
};
export default function Paragraph({ children, className, id, role }: Props) {
  return (
    <p
      id={id}
      role={role}
      className={cn(
        "dark:text-gray-400 text-nb-gray-400 text-base flex flex-wrap gap-x-1.5",
        className,
      )}
    >
      {children}
    </p>
  );
}
