import type { ComponentProps } from "react";
import { Button } from "@/shared/ui/button";

export function AccountButton(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button variant="ghost" {...props} />;
}
