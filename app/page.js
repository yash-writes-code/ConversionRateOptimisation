"use client";

import { useMemo, useState } from "react";
import { ImgComparisonSlider } from "@img-comparison-slider/react";

const SAMPLE_AD_PATH = "/sample-ad.png";
const RESULT_STORAGE_KEY = "troopod:last-result";

function createPreviewUrl(file) {
  return file ? URL.createObjectURL(file) : null;
}

function ChangeCard({ change }) {
  return (
    <article className="change-card">
      <span className="zone-label">{change.zone}</span>
      <div className="change-copy">
        <div className="change-block">{change.original}</div>
        <div className="change-arrow">-&gt;</div>
        <div className="change-block">{change.new}</div>
      </div>
      <div className="selector-line">{change.selector}</div>
      <div className="overflow-line">Overflow: {change.overflow ? "detected" : "none"}</div>
    </article>
  );
}

export default function HomePage() {
  const [adFile, setAdFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [pageUrl, setPageUrl] = useState("");
  const [status, setStatus] = useState("Ready to analyse.");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  const changedZones = useMemo(
    () => result?.changes?.filter((change) => change.changed) ?? [],
    [result]
  );

  function applyFile(file) {
    setAdFile(file);
    setResult(null);
    setError("");
    setStatus(file ? "Ad creative attached." : "Ready to analyse.");

    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }

    setPreviewUrl(createPreviewUrl(file));
  }

  function useSampleAd() {
    setAdFile(null);
    setResult(null);
    setError("");

    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }

    setPreviewUrl(SAMPLE_AD_PATH);
    setStatus("Sample ad selected.");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!pageUrl.trim()) {
      setError("Landing page URL is required.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setResult(null);
    setStatus("Running ad extraction and page rendering in parallel...");

    try {
      const formData = new FormData();
      formData.append("pageUrl", pageUrl.trim());

      if (adFile) {
        formData.append("adFile", adFile);
      } else {
        formData.append("adUrl", new URL(SAMPLE_AD_PATH, window.location.origin).toString());
      }

      const response = await fetch("/api/personalise", {
        method: "POST",
        body: formData
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Personalisation failed.");
      }

      setResult(payload);
      window.localStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(payload));
      setStatus(
        payload.success
          ? "Personalisation complete."
          : "Personalisation finished with a graceful fallback."
      );
    } catch (submissionError) {
      setError(submissionError.message || "Personalisation failed.");
      setStatus("Run failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="troopod-shell">
      <section className="hero">
        <span className="eyebrow">Troopod Pipeline</span>
        <h1>Message-match landing pages without handing DOM control to the model.</h1>
        <p>
          Upload an ad creative, add a landing page URL, and Troopod will extract
          deterministic zones, rewrite only approved copy with local Gemma via
          Ollama, validate every change, and return before/after evidence.
        </p>
      </section>

      <form className="panel" onSubmit={handleSubmit}>
        <div className="input-grid">
          <div className="field-column">
            <label className="field-label">Ad Creative</label>
            <label
              className={`dropzone${isDragActive ? " is-active" : ""}`}
              onDragEnter={() => setIsDragActive(true)}
              onDragLeave={() => setIsDragActive(false)}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragActive(true);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragActive(false);
                applyFile(event.dataTransfer.files?.[0] ?? null);
              }}
            >
              <input accept=".png,.jpg,.jpeg,.gif" type="file" onChange={(event) => applyFile(event.target.files?.[0] ?? null)} />
              {previewUrl ? (
                <img alt="Ad preview" className="dropzone-preview" src={previewUrl} />
              ) : (
                <div>
                  <strong>Drop JPG, PNG, or GIF here</strong>
                  <p className="hint">
                    Troopod stores the ad as <code>/output/ad_input.*</code> before
                    extraction. No external model APIs are used.
                  </p>
                </div>
              )}
              <div className="dropzone-actions">
                <span className="ghost-button">Choose file</span>
                <button className="ghost-button" onClick={(event) => { event.preventDefault(); useSampleAd(); }} type="button">
                  Use sample ad
                </button>
              </div>
            </label>
          </div>

          <div className="field-column">
            <label className="field-label" htmlFor="pageUrl">Landing Page URL</label>
            <input
              className="text-input"
              id="pageUrl"
              onChange={(event) => setPageUrl(event.target.value)}
              placeholder="https://example.com/landing-page"
              type="url"
              value={pageUrl}
            />
            <p className="hint">
              The backend accepts <code>multipart/form-data</code> with <code>adFile</code> or
              <code>adUrl</code> plus <code>pageUrl</code>, then runs the pipeline in the exact
              order defined by the blueprint.
            </p>
          </div>
        </div>

        <div className="submit-row">
          <div className={`status-line${error ? " error" : ""}`}>{error || status}</div>
          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Running pipeline..." : "Analyse and Personalise"}
          </button>
        </div>
      </form>

      {result ? (
        <section className="results">
          <div className="results-head">
            <div>
              <h2>Run Output</h2>
              <p className="hint">
                {result.success
                  ? "Before and after screenshots were captured successfully."
                  : "Injection failed gracefully, so the after image may match the before state."}
              </p>
            </div>
          </div>

          <div className="panel comparison-frame">
            <ImgComparisonSlider>
              <img alt="Before personalisation" slot="first" src={result.images.before} />
              <img alt="After personalisation" slot="second" src={result.images.after} />
            </ImgComparisonSlider>
            <p className="slider-caption">Slide to reveal the changes.</p>
          </div>

          <div className="compare-launch-row">
            <a className="primary-button compare-launch-link" href="/compare" rel="noreferrer" target="_blank">
              Open full-page compare
            </a>
            <p className="hint compare-launch-hint">
              Opens a dedicated page with scrollable side-by-side website captures and change floaters.
            </p>
          </div>

          <div className="comparison-fallback">
            <div className="panel comparison-card">
              <h3>Before</h3>
              <img alt="Before screenshot" src={result.images.before} />
            </div>
            <div className="panel comparison-card">
              <h3>After</h3>
              <img alt="After screenshot" src={result.images.after} />
            </div>
          </div>

          <div className="panel meta-grid">
            <div className="meta-item">
              <strong>Offer</strong>
              <span>{result.ad_intent.offer || "None detected"}</span>
            </div>
            <div className="meta-item">
              <strong>Deadline</strong>
              <span>{result.ad_intent.deadline || "None detected"}</span>
            </div>
            <div className="meta-item">
              <strong>CTA</strong>
              <span>{result.ad_intent.cta || "None detected"}</span>
            </div>
            <div className="meta-item">
              <strong>Zones Changed</strong>
              <span>{result.meta.zones_changed}</span>
            </div>
          </div>

          <div className="panel diff-grid">
            <h3>Structured Diff</h3>
            {changedZones.length > 0 ? (
              changedZones.map((change) => <ChangeCard change={change} key={change.zone} />)
            ) : (
              <div className="empty-state">
                No zones changed. This can happen when the model output was invalid, all changes
                failed validation, or injection was blocked.
              </div>
            )}
          </div>
        </section>
      ) : null}
    </main>
  );
}
