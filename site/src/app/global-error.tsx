"use client";

import { locale } from "@/i18n";
import {
  GlobalErrorBody,
  GlobalErrorMain,
  GlobalErrorTitle,
  GlobalRetryButton,
  ProblemText,
} from "@/layout/root.style";
import messages from "../../messages/en.json";
import "./globals.css";

// Shown when the root layout itself fails, so without its translation provider: the text is
// read from the messages file directly.
const text = messages.error;

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang={locale}>
      <GlobalErrorBody>
        <title>{text.title}</title>
        <GlobalErrorMain>
          <GlobalErrorTitle>{text.title}</GlobalErrorTitle>
          <ProblemText>{text.body}</ProblemText>
          <GlobalRetryButton onClick={retry}>{text.retry}</GlobalRetryButton>
        </GlobalErrorMain>
      </GlobalErrorBody>
    </html>
  );
}
