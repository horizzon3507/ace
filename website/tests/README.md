# Website browser and performance checks

The production build is served on port 4173 for all browser checks.

## Setup

Install dependencies and a Playwright Chromium binary:

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

An existing Chromium can be selected instead:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chrome npm run test:browser
```

The launch arguments force SwiftShader so the WebGL and performance scenarios are reproducible on machines without a GPU. This is a synthetic software-renderer measurement, not a real-device performance claim. Do not calculate speedups by comparing numbers from different browser builds or launch flags; recapture a same-configuration baseline first.

## Visual regressions

`home.visual.spec.ts` pauses Playwright's clock, advances it by 1200 ms, and compares the hero canvas at a fixed timestamp. The matrix covers light/dark, WebGL/forced 2D fallback, and normal/reduced motion.

Update snapshots only after inspecting the changed frames:

```sh
npx playwright test tests/browser/home.visual.spec.ts --update-snapshots
```

## Performance

Each performance scenario starts a fresh Chromium process, waits one second for startup work, then measures five seconds of CDP `GPUTask` and `TaskDuration`. LCP, CLS, FCP, and TTFB are recorded in the same run.

```sh
npm run test:perf
ACE_PERF_ENFORCE=1 npm run test:perf
```

Report mode writes `metrics.json` to Playwright's output directory. Gate mode runs three fresh processes per scenario and checks the worst normal-motion sample against `tests/performance/baseline.json`: at most 45.1 ms incremental GPU task time, no more than 10% LCP regression, and no CLS regression. The JSON report includes every sample and median values. Reduced motion is measured but is not compared with the normal-motion GPU budget.
