import { readFile, writeFile } from "node:fs/promises";
import { chromium, expect, test, type CDPSession, type Page } from "@playwright/test";
import { browserLaunchOptions } from "./browser-options";

const DURATION_MS = 5_000;
const BASELINE_PATH = new URL("../performance/baseline.json", import.meta.url);

type Motion = "normal" | "reduced";
type Metric = { readonly name: string; readonly value: number };
type Baseline = {
  readonly gpuTaskBudgetMs: number;
  readonly lcpMs: number;
  readonly cls: number;
};
type TraceEvent = { readonly name: string; readonly dur?: number; readonly tdur?: number };
type Report = {
  readonly scenario: string;
  readonly durationMs: number;
  readonly gpuTaskMs: number;
  readonly gpuTaskWallMs: number;
  readonly taskDurationMs: number;
  readonly lcpMs: number;
  readonly cls: number;
  readonly fcpMs: number;
  readonly ttfbMs: number;
  readonly userAgent: string;
  readonly hardwareConcurrency: number;
};

async function metric(session: CDPSession, name: string): Promise<number> {
  const { metrics } = (await session.send("Performance.getMetrics")) as {
    metrics: Metric[];
  };
  const value = metrics.find((item) => item.name === name)?.value;
  if (value === undefined) throw new Error(`Missing CDP metric: ${name}`);
  return value;
}

async function installVitals(page: Page): Promise<void> {
  await page.addInitScript(`
    window.__aceVitals = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__aceVitals.lcp = Math.max(window.__aceVitals.lcp, entry.startTime);
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__aceVitals.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  `);
}

async function measure(motion: Motion): Promise<Report> {
  const browser = await chromium.launch(browserLaunchOptions());
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      reducedMotion: motion === "reduced" ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
    await installVitals(page);
    const session = await context.newCDPSession(page);
    await session.send("Performance.enable");
    await page.goto("http://127.0.0.1:4173/");
    await page.locator(".hero-halftone").waitFor();
    await page.waitForTimeout(1_000);

    const traceEvents: TraceEvent[] = [];
    const collectTrace = (event: { value: TraceEvent[] }) => {
      traceEvents.push(...event.value);
    };
    session.on("Tracing.dataCollected", collectTrace);
    const tracingComplete = new Promise<void>((resolve) => {
      session.once("Tracing.tracingComplete", () => resolve());
    });
    await session.send("Tracing.start", {
      categories: "devtools.timeline,disabled-by-default-devtools.timeline",
      transferMode: "ReportEvents",
    });
    const taskBefore = await metric(session, "TaskDuration");
    await page.waitForTimeout(DURATION_MS);
    const taskAfter = await metric(session, "TaskDuration");
    await session.send("Tracing.end");
    await tracingComplete;
    session.off("Tracing.dataCollected", collectTrace);
    const gpuTasks = traceEvents.filter((event) => event.name === "GPUTask");
    const gpuTaskMs = gpuTasks
      .reduce((total, event) => total + (event.tdur ?? event.dur ?? 0) / 1_000, 0);
    const gpuTaskWallMs = gpuTasks
      .reduce((total, event) => total + (event.dur ?? 0) / 1_000, 0);

    const result = await page.evaluate(() => {
      const vitals = window.__aceVitals;
      const navigation = performance.getEntriesByType("navigation")[0];
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      return {
        lcpMs: vitals.lcp,
        cls: vitals.cls,
        fcpMs: fcp?.startTime ?? 0,
        ttfbMs: navigation?.responseStart ?? 0,
        userAgent: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency,
      };
    });
    await context.close();
    return {
      scenario: `home-${motion}-1280x900`,
      durationMs: DURATION_MS,
      gpuTaskMs,
      gpuTaskWallMs,
      taskDurationMs: (taskAfter - taskBefore) * 1_000,
      ...result,
    };
  } finally {
    await browser.close();
  }
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

for (const motion of ["normal", "reduced"] as const) {
  test(`five-second home animation cost: ${motion}`, async ({}, testInfo) => {
    const iterations = process.env.ACE_PERF_ENFORCE === "1" ? 3 : 1;
    const samples: Report[] = [];
    for (let iteration = 0; iteration < iterations; iteration += 1) {
      const sample = await measure(motion);
      console.log(JSON.stringify(sample));
      expect(sample.gpuTaskMs).toBeGreaterThanOrEqual(0);
      expect(sample.lcpMs).toBeGreaterThan(0);
      samples.push(sample);
    }
    const first = samples[0]!;
    const report = {
      ...first,
      gpuTaskMs: median(samples.map((sample) => sample.gpuTaskMs)),
      gpuTaskWallMs: median(samples.map((sample) => sample.gpuTaskWallMs)),
      taskDurationMs: median(samples.map((sample) => sample.taskDurationMs)),
      lcpMs: median(samples.map((sample) => sample.lcpMs)),
      cls: Math.max(...samples.map((sample) => sample.cls)),
      fcpMs: median(samples.map((sample) => sample.fcpMs)),
      ttfbMs: median(samples.map((sample) => sample.ttfbMs)),
      samples,
    };
    await writeFile(
      testInfo.outputPath("metrics.json"),
      JSON.stringify(report, null, 2),
    );
    await testInfo.attach("metrics", {
      path: testInfo.outputPath("metrics.json"),
      contentType: "application/json",
    });
    console.log(JSON.stringify({ summary: report }));

    if (process.env.ACE_PERF_ENFORCE === "1" && motion === "normal") {
      const baseline = JSON.parse(
        await readFile(BASELINE_PATH, "utf8"),
      ) as Baseline;
      expect(Math.max(...samples.map((sample) => sample.gpuTaskMs))).toBeLessThanOrEqual(
        baseline.gpuTaskBudgetMs,
      );
      expect(Math.max(...samples.map((sample) => sample.lcpMs))).toBeLessThanOrEqual(
        baseline.lcpMs * 1.1,
      );
      expect(report.cls).toBeLessThanOrEqual(baseline.cls);
    }
  });
}
