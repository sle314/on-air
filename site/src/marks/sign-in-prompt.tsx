"use client";

import { SignInButton, SignInPromptBox, SignInText } from "@/marks/sign-in-prompt.style";
import { useSignInPrompt } from "@/marks/use-sign-in-prompt";

export function SignInPrompt({ text, label }: { text: string; label: string }) {
  const { busy, signIn } = useSignInPrompt();
  return (
    <SignInPromptBox>
      <SignInText>{text}</SignInText>
      <SignInButton onClick={signIn} disabled={busy}>
        {label}
      </SignInButton>
    </SignInPromptBox>
  );
}
