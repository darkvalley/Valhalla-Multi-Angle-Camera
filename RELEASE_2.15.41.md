# v2.15.41 — P2 Visibility and Projection

Follow-up to the eight v2.15.40 P1 corrections. No new sockets, dependencies or changes to saved library poses. Batch Poses, Camera Height, Aim, Facing Lock, projection, conditioning modes and artifact isolation are retained.

## P2-01: actual arm height

Elbow and wrist are measured independently against the corresponding shoulder. World-space height and actual projected image height are separate facts. If they agree they are stated once; ordinary lowered arms need no extra redundant height paragraph. An absent/clipped landmark does not generate an invented projected height. No inference from wrist spread or nominal camera angle. In perspective, all gaze modes use the actual segment projection and local-ray foreshortening analysis.

## P2-02: regional visibility

A bounded 128-pixel diagnostic raster uses the same canonical anatomical ellipsoids, ray/ellipsoid intersections, projection, volume scale, and camera depth convention as the export renderer. It estimates in-frame visible area for head/neck, chest, abdomen, pelvis, and left/right upper arms, forearms, hands, thighs, shins and feet. All people share the depth comparison. Equal-depth surfaces do not produce arbitrary occlusion. Regions with fewer than eight sampled pixels or touching the frame edge are not classified as hidden. The prompt mentions only fully overlapped or substantially occluded regions, without instructing repositioning to expose them. A heavily occluded head cannot trigger a new eye-contact instruction. Batch diagnostics include `regional_visibility` (per-person dictionaries with sample counts, fraction and frame-edge flag); prompts reuse these estimates during normal execution.

This is a low-resolution estimate of visibility of the simplified guide geometry, not an exact skin/garment surface, per-eye visibility solver or skeletal axial-twist reconstruction. The exported conditioning pixels themselves are unchanged. Skeleton-only exports still use the anatomical volume approximation for the semantic visibility estimate.

## P2-03: local perspective rays

The P1 region-frame implementation already used local rays for chest, pelvis and face. All gaze modes now use the same local ray model for segment foreshortening in perspective, and face-direction depth cues use the ray through the head. Actual projected joint coordinates are used for arm heights and perspective head/ankle screen placement. Orthographic rays remain parallel. Regional anterior direction remains a conservative landmark-based estimate; the camera-relative depth coordinate is not a Euclidean distance to the lens.

## P2-04: regression coverage

`tests/test_p2_41.py` covers joint height, missing/occluded regions, equal-depth surfaces, cross-person occlusion, local perspective camera position including height and rigid rotation, and the complete library in 12 views and both projection modes. The library sweep checks all three gaze modes and preserves count, support and isolation constraints. Real image model adherence and browser interaction are separate integration tests.
