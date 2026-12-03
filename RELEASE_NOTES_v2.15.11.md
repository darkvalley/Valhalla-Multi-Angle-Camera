# Valhalla Multi-Angle Camera v2.15.11

Approved promotion from the BETA development package to standalone production.

- Fine-to-fast Orbit sensitivity slider; direct tracking at minimum, original speed at maximum.
- Fixed world axes in Desired and Composer, continuous full-character Local orbit, independent Front Lock target projection.
- 3D Current/Desired pose editing, contextual anatomical Quick Poses, detail gallery, 371 full-body presets, 29 head postures and 32 expressions.
- Four/six sheet masks or separate mapped reference images, detector input, ordered batch image/prompt/pose outputs, JSON/KPS switching.
- Upgraded installation/wiring, workflow migration and cache-isolated frontend.
- Comprehensive [user manual](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki), including complete preset index.

Upgrade with a clean folder and preserve the ComfyUI user pose library and custom profile JSON sidecars. See INSTALL.md and the Wiki. The clean release ZIP excludes regression tests and development tooling; tests remain in the repository.

Local regression verification: 59 Python tests, 36 JavaScript test suites and JavaScript syntax checks passed. Live ComfyUI inference and optional real-browser harnesses are not included in that count. No Comfy Registry publication is triggered automatically.
