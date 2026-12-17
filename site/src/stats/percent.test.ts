import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { percentOf } from "@/stats/percent";
import messages from "../../messages/en.json";

describe("percentOf", () => {
  it("marks a share that would round to nothing as under the smallest shown", () => {
    expect(percentOf(0.004)).toEqual({ share: 0.004, under: "yes" });
    expect(percentOf(0.005)).toEqual({ share: 0.005, under: "no" });
    expect(percentOf(0)).toEqual({ share: 0, under: "no" });
    expect(percentOf(0.0004, 0.001)).toEqual({ share: 0.0004, under: "yes" });
    expect(percentOf(0.004, 0.001)).toEqual({ share: 0.004, under: "no" });
  });

  it("reads as the percent messages show it", () => {
    const t = createTranslator({ locale: "en", messages, namespace: "highlights" });
    const whole = (share: number) => t("share", percentOf(share));
    expect(whole(0.004)).toBe("<1%");
    expect(whole(0.005)).toBe("1%");
    expect(whole(0)).toBe("0%");
    expect(whole(0.25)).toBe("25%");
    const tenths = (share: number) => t("figure.sharePercent", percentOf(share, 0.001));
    expect(tenths(0.0004)).toBe("<0.1%");
    expect(tenths(0.0005)).toBe("0.1%");
    expect(tenths(0.004)).toBe("0.4%");
    expect(tenths(0.375)).toBe("37.5%");
  });
});
