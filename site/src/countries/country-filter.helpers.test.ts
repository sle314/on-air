import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { countryFieldsView, countryFilterFormView } from "@/countries/country-filter.helpers";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "countries" });

describe("countryFieldsView", () => {
  it("offers the countries as choices and picks the filter's mode", () => {
    const view = countryFieldsView([{ code: "RS", name: "Serbia" }], {
      countries: [],
      except: true,
    });
    expect(view.options).toEqual([{ value: "RS", label: "Serbia" }]);
    expect(view.only).toEqual({ picked: false, key: "false" });
    expect(view.except).toEqual({ picked: true, key: "true" });
  });
});

describe("countryFilterFormView", () => {
  it("keeps the given fields, in the form and in the address without the filter", () => {
    const view = countryFilterFormView(
      "/x",
      { sort: "name", size: "50" },
      { countries: ["RS"], except: false },
      t,
    );
    expect(view.summary).toBe("Only from Serbia");
    expect(view.kept).toEqual([
      { name: "sort", value: "name" },
      { name: "size", value: "50" },
    ]);
    expect(view.clearHref).toBe("/x?sort=name&size=50");
    expect(countryFilterFormView("/x", {}, { countries: ["RS"], except: false }, t).clearHref).toBe(
      "/x",
    );
  });

  it("offers no clearing while no country is picked", () => {
    expect(
      countryFilterFormView("/x", {}, { countries: [], except: false }, t).clearHref,
    ).toBeNull();
  });
});
