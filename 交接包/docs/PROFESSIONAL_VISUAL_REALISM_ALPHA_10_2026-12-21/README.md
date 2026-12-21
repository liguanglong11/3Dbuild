# MAIBuild Alpha 10 · Professional Visual Realism & Authenticity

**Round:** `3DBUILD-PROFESSIONAL-VISUAL-REALISM-ALPHA-10` · 2026-12-21  
**Fixed project:** KILN & CO · **Baseline:** Alpha 09 D′  
**Start here:** [`media.html`](media.html) · [`ALPHA10_REPORT.md`](ALPHA10_REPORT.md)

## Bottom line

Alpha10 actually tested six routes. **No route produced a client-grade photograph.** The **best human-free static result is F′** (small authenticity/detail pass + finish) — visibly close to Alpha09 D′ and still CG. For people: **A** scanned mesh reads real in texture but is a stiff A-pose and uncanny near; **B** photo cutout gives the most natural far/mid silhouette but has lighting, resolution, parallax and model-release limits; **C** rig/animation works only as stylized walk previs. **D AI human generation is BLOCKED** (no image provider/API key); **E is only a non-AI partial hybrid**. No paid API/video call was made.

![Alpha09 D′ vs Alpha10 F′ best](generated/compare/all-views-alpha09-vs-alpha10-best.jpg)

## Direct media

- **Best human-free:** [hero](generated/route_f/fp-hero.png) · [studio](generated/route_f/fp-studio.png) · [gallery](generated/route_f/fp-gallery.png) · [tea](generated/route_f/fp-tea.png)
- **Six routes overview:** [six-routes-hero-overview.jpg](generated/compare/six-routes-hero-overview.jpg) (D is an explicit BLOCKED card, not a forged result)
- **Humans far/mid/near:** [humans-far-mid-near.jpg](generated/compare/humans-far-mid-near.jpg) · [defect zoom strip](generated/compare/human-defect-zooms.jpg)
- **Dynamic preview (not walkthrough/promo):** [alpha10-rig-walk-preview.mp4](generated/video/alpha10-rig-walk-preview.mp4) · [contact sheet](generated/video/walk-loop-contact-sheet.jpg)
- **Failures/intermediate:** [failed-iterations-strip.jpg](generated/compare/failed-iterations-strip.jpg) + individual files in `generated/iterations/`

## What was delivered

| Route | Actual work | Outcome |
|---|---|---|
| **A** scanned person | Ten24 free full-body scan (100k OBJ, 8k texture→2k), placed in Alpha09 scene; far/mid/near; v2 smoothing + fill + camera fix | Real scan texture but static A-pose/uncanny; not near-grade |
| **B** photo composite | xoio photographic RGBA cutout on D′ hero; far/mid/near scales; shadow + color match; raw v1 kept | Best natural far/mid silhouette; 2D limits, no releases, near fails |
| **C** rig + action library | Quaternius 65-bone pedestrian + CC0 Walk_Loop; 3 stills + 16-frame walk preview; UAL2 library imported; idle retarget attempted | Stylized character; motion plausible preview, not photoreal; idle retarget failed |
| **D** AI human | `edit_image` actually called with a fixed-scene prompt | **BLOCKED_BY_EXTERNAL_DEPENDENCY** — missing Google Gemini key, no image output |
| **E** hybrid | Non-AI partial: A scan + deterministic photo finish; AI leg unavailable | Partial hybrid only; no AI claim |
| **F / F′** human-free | 15 glaze test tiles, 36 shelf labels, 3 apples/2 pears/1 lychee, DoF f/4.5, D′ lighting retained; 4×1400×900/64spp; F′ finish | **Best static human-free result**; modest gain; still CG |

## Key evidence

- [`evidence/routes.json`](evidence/routes.json): each route's tool, input, method, params, iterations, outputs, cost, licence, new problems, decision
- [`evidence/evaluation.json`](evidence/evaluation.json): 10-dim self-scores, per-distance person scores, product answers
- [`evidence/design-fidelity.json`](evidence/design-fidelity.json) + inherited architecture/furniture invariance JSON: 45/45 architecture hashes, 69/69 furniture anchors
- [`evidence/asset-licenses.json`](evidence/asset-licenses.json): source URLs, licence, model-release risk, hashes
- [`evidence/ai-blocked.json`](evidence/ai-blocked.json) · [`evidence/environment.json`](evidence/environment.json)
- [`evidence/motion.json`](evidence/motion.json) · [`evidence/final-metrics.json`](evidence/final-metrics.json) · [`evidence/image-index.json`](evidence/image-index.json) · [`evidence/file-hashes.json`](evidence/file-hashes.json)

## Statuses

- **SELF_REVIEW_PASS** — for the experiment/evidence/deliverable process only (to be recorded in Workbench).
- **HARNESS_REPORTED** — Workbench publication status after publish (see round record).
- **Professional visual quality** — **NOT_ACHIEVED**: no client-grade photoreal; F′ is best human-free CG.
- **Human realism** — **NOT_ACHIEVED overall**; far/mid only partial (B best natural, A best 3D texture). Near: no pass.
- **Design fidelity** — **PASS_WITH_NOTES** (source-scene evidence; independent design review not done).
- **Dynamic quality** — **PARTIAL PREVIEW ONLY**: 16-frame stylized walk loop; no full walkthrough/promo, no quantitative foot-slide/collision check.
- **AI route** — **BLOCKED_BY_EXTERNAL_DEPENDENCY** (no image provider/key); no paid call. **No statement that AI is better/worse.**
- **Unresolved** — uncanny/stiff scan; photo cutout lighting/parallax/release; rig/action retarget; near-range human; AI availability; independent review.

**Synthetic research project · not real client data · not for construction/compliance/procurement · no independent professional review.**
