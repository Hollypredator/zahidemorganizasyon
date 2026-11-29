import type { ReactNode } from "react";

// Admin panelinden girilen ozel head/body kodunu (GA, GTM, Google Ads, Meta Pixel...) sayfaya basar.
// dangerouslySetInnerHTML ile verilen ham HTML icindeki <script> etiketleri calismaz; bu yuzden
// kodu etiketlere ayirip gercek <script>/<noscript>/<style>/<meta>/<link> elemanlari olarak
// sunucuda render ediyoruz. Boylece etiketler ilk HTML'de yer alir (Tag Assistant gorur).
// Girdi sadece giris yapmis admin tarafindan duzenlenir.

const ATTR_NAMES: Record<string, string> = {
  crossorigin: "crossOrigin",
  referrerpolicy: "referrerPolicy",
  nomodule: "noModule",
  fetchpriority: "fetchPriority",
  charset: "charSet",
  "http-equiv": "httpEquiv",
  class: "className",
};

function parseAttrs(src: string): Record<string, string | boolean> {
  const attrs: Record<string, string | boolean> = {};
  const re = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const name = m[1];
    const value = m[2] ?? m[3] ?? m[4];
    const key = ATTR_NAMES[name.toLowerCase()] ?? name;
    attrs[key] = value === undefined ? (key === "crossOrigin" ? "anonymous" : true) : value;
  }
  return attrs;
}

export function CustomCode({ html, id }: { html?: string | null; id: string }) {
  if (!html || !html.trim()) return null;

  const clean = html.replace(/<!--[\s\S]*?-->/g, "");
  const re =
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>|<noscript\b([^>]*)>([\s\S]*?)<\/noscript\s*>|<style\b([^>]*)>([\s\S]*?)<\/style\s*>|<(meta|link)\b([^>]*?)\/?>/gi;

  const nodes: ReactNode[] = [];
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(clean))) {
    const key = `${id}-${i++}`;
    if (m[0].toLowerCase().startsWith("<script")) {
      const inner = m[2].trim();
      nodes.push(
        <script
          key={key}
          {...(parseAttrs(m[1]) as Record<string, string | boolean>)}
          {...(inner ? { dangerouslySetInnerHTML: { __html: inner } } : {})}
        />
      );
    } else if (m[0].toLowerCase().startsWith("<noscript")) {
      nodes.push(<noscript key={key} dangerouslySetInnerHTML={{ __html: m[4].trim() }} />);
    } else if (m[0].toLowerCase().startsWith("<style")) {
      nodes.push(
        <style key={key} {...(parseAttrs(m[5]) as Record<string, string | boolean>)} dangerouslySetInnerHTML={{ __html: m[6] }} />
      );
    } else if (m[7]?.toLowerCase() === "meta") {
      nodes.push(<meta key={key} {...(parseAttrs(m[8]) as Record<string, string | boolean>)} />);
    } else if (m[7]?.toLowerCase() === "link") {
      nodes.push(<link key={key} {...(parseAttrs(m[8]) as Record<string, string | boolean>)} />);
    }
  }
  return <>{nodes}</>;
}
