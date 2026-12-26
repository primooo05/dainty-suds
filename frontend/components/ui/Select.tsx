import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { DEFAULT_CONTROL_CLASS } from "./Input";

export function Select({
  className,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(DEFAULT_CONTROL_CLASS, className)} {...rest} />;
}
