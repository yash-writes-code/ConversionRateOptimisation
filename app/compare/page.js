"use client";

import { useEffect, useMemo, useState } from "react";

const RESULT_STORAGE_KEY = "troopod:last-result";
const VIEWPORT_WIDTH = 1440;

function tileOverlays(tile, changes, variant) {
  return changes.filter((change) => {
    const rect = change.rect;
    if (!rect) {
      return false;
    }

    return rect.y < tile.top + tile.height && rect.y + rect.height > tile.top;
  });
}

function WebsiteColumn({ title, subtitle, tiles, changes, variant }) {
  return (
    <section className="compare-column">
      <div className="compare-column-head">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div className="website-frame">
        <div className="website-scroll">
          <div className="website-stack">
            {tiles.map((tile, index) => (
              <div className="website-tile" key={`${variant}-${index}`} style={{ aspectRatio: `${tile.width} / ${tile.height}` }}>
                <img alt={`${title} section ${index + 1}`} src={tile.src} />
                {tileOverlays(tile, changes, variant).map((change) => {
                  const rect = change.rect;
                  const left = `${(rect.x / VIEWPORT_WIDTH) * 100}%`;
                  const top = `${((rect.y - tile.top) / tile.height) * 100}%`;

                  return (
                    <div
                      className={`change-floater ${variant === "after" ? "is-after" : "is-before"}`}
                      key={`${variant}-${tile.top}-${change.zone}`}
                      style={{ left, top }}
                    >
                      <strong>{change.zone}</strong>
                      <span>{variant === "after" ? change.new : change.original}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function ComparePage() {
  const [result, setResult] = useState(null);

  useEffect(() => {
    const raw = window.localStorage.getItem(RESULT_STORAGE_KEY);
    if (!raw) {
      return;
    }

    try {
      setResult(JSON.parse(raw));
    } catch {
      setResult(null);
    }
  }, []);

  const changedZones = useMemo(
    () => result?.changes?.filter((change) => change.changed && change.rect) ?? [],
    [result]
  );

  if (!result) {
    return (
      <main className="compare-shell">
        <section className="compare-empty panel">
          <h1>No comparison payload found</h1>
          <p>
            Run a Troopod personalisation first from the main page, then open this compare view
            again.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="compare-shell">
      <section className="compare-hero">
        <div>
          <span className="eyebrow">Full-Page Compare</span>
          <h1>Original and personalised website views, stacked and scrollable.</h1>
          <p>
            Each column behaves like a website window. Floaters mark the grounded text changes
            captured from the live DOM.
          </p>
        </div>
        <div className="compare-summary panel">
          <div className="compare-summary-item">
            <strong>Offer</strong>
            <span>{result.ad_intent.offer || "None detected"}</span>
          </div>
          <div className="compare-summary-item">
            <strong>Deadline</strong>
            <span>{result.ad_intent.deadline || "None detected"}</span>
          </div>
          <div className="compare-summary-item">
            <strong>UI Element</strong>
            <span>{result.ui_element?.should_add ? result.ui_element.text : "Not added"}</span>
          </div>
        </div>
      </section>

      <section className="compare-grid">
        <WebsiteColumn
          changes={changedZones}
          subtitle="Captured before injection"
          tiles={result.full_page.before}
          title="Original Website"
          variant="before"
        />
        <WebsiteColumn
          changes={changedZones}
          subtitle="Captured after deterministic text and UI updates"
          tiles={result.full_page.after}
          title="Personalised Website"
          variant="after"
        />
      </section>
    </main>
  );
}
