import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JsonLd } from "@/seo/json-ld";

describe("JsonLd", () => {
  it("keeps a name holding a closing script tag inside the script, and reads back the same", () => {
    const data = {
      "@type": "MusicGroup",
      name: "</script><script>alert(1)</script> <!-- & ‘Цеца’",
    };
    const html = renderToStaticMarkup(<JsonLd data={data} />);
    const opening = '<script type="application/ld+json">';
    expect(html.startsWith(opening)).toBe(true);
    expect(html.match(/<\/script/gi)).toEqual(["</script"]);
    expect(html.endsWith("</script>")).toBe(true);
    expect(JSON.parse(html.slice(opening.length, -"</script>".length))).toEqual(data);
  });
});
