export async function extractZones(page) {
  return page.evaluate(() => {
    const ZONE_QUERIES = {
      headline: ["h1", '[class*="hero"] h1', '[class*="header"] h1', "header h1", '[class*="title"]:not(title)'],
      subheadline: ['[class*="hero"] p', '[class*="hero"] h2', '[class*="subtitle"]', '[class*="sub-headline"]', ".hero-sub", "h2"],
      cta: ['a', 'button','[class*="cta-button"]'],
      badge: ['[class*="trust"]', '[class*="badge"]', '[class*="social-proof"]', '[class*="guarantee"]', '[class*="secure"]']
    };

    function escapeCssIdentifier(value) {
      if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
        return CSS.escape(value);
      }

      return String(value).replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
    }

    function getSelector(el) {
      if (el.id) return `#${escapeCssIdentifier(el.id)}`;

      const parts = [];
      let node = el;

      while (node && node !== document.body) {
        let selector = node.tagName.toLowerCase();

        if (node.classList.length > 0) {
          const stableClasses = Array.from(node.classList)
            .filter((cls) => !["active", "open", "hover", "focus", "visible", "hidden", "show"].includes(cls))
            .slice(0, 2);

          if (stableClasses.length > 0) {
            selector += `.${stableClasses.map((cls) => escapeCssIdentifier(cls)).join(".")}`;
          }
        }

        parts.unshift(selector);
        node = node.parentElement;
      }

      return parts.join(" > ");
    }

    const result = [];

    for (const [zoneName, queries] of Object.entries(ZONE_QUERIES)) {
      for (const query of queries) {
        try {
          const el = document.querySelector(query);
          if (!el || el.innerText.trim().length < 3) continue;

          const currentText = el.innerText.trim();
          result.push({
            zone: zoneName,
            selector: getSelector(el),
            current_text: currentText,
            max_chars: Math.ceil(currentText.length * 1.4)
          });
          break;
        } catch {
          continue;
        }
      }
    }

    return result;
  });
}
