import {
  SwitchIcon,
  type SwitchIconName,
  SwitchLink,
  SwitchNav,
} from "@/shared/switch-links.style";

export interface SwitchChoice {
  key: string;
  href: string;
  text: string;
  icon: SwitchIconName;
  current: boolean;
}

/** A row of links between views of one page, the current one filled in. */
export function SwitchLinks({ label, choices }: { label: string; choices: SwitchChoice[] }) {
  return (
    <SwitchNav label={label}>
      {choices.map((choice) => (
        <SwitchLink key={choice.key} href={choice.href} current={choice.current}>
          <SwitchIcon icon={choice.icon} />
          {choice.text}
        </SwitchLink>
      ))}
    </SwitchNav>
  );
}
