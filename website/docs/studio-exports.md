# Studio export validation

GIF and APNG encoding runs in a module worker. APNG chunks are emitted incrementally, with one raw frame in flight. Browsers without OffscreenCanvas render one frame on the page and transfer it to the worker.

The UI shows frame progress and cancellation. Completion, errors, cancellation and unmount terminate workers. Video exports retain MP4 preference and WebM fallback; recorder errors, construction errors and cancellation stop capture tracks. Download URLs are revoked by their timer or immediately on unmount.

## Checks

- `npm run test:unit`
- `npm run test:browser`
- `npm run test:studio:stress` (opt-in, approximately 8 minutes on SwiftShader)

The stress suite is separate from animation performance gates. It exports the maximum horizontal format at 3x for 30 seconds and reads the final frame with native ImageDecoder.

## Observed maximum APNG sample

Headless Chrome 159, forced SwiftShader, Linux:

| Measurement | Result |
| --- | ---: |
| Dimensions | 5760 × 3240 |
| Frames | 360 |
| Export time | 437,738 ms |
| Encoded bytes | 61,025,821 |
| Page heap before GC measurement | 3,885,180 bytes |
| Page heap after export and GC | 4,197,512 bytes |

Heap figures cover the page, not peak worker memory. These are synthetic software-renderer measurements, not real-device performance guarantees. GIF and APNG small exports, including the true worker fallback, decoded as six 128 × 128 frames. MP4/H.264 and WebM/VP9 samples decoded with FFmpeg; this harness's HTML video reader refused both containers.
