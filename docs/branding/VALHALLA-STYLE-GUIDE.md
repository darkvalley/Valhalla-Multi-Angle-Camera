# Valhalla visual identity

**Approved by Werner de Jong — 28 November 2026.** This is the permanent art direction for banners and other promotional artwork for the Valhalla ComfyUI custom nodes. It draws from [Darkvalley](https://www.darkvalley.nl/) and *Valhalla’s Calling*.

![Approved Multi-Angle Camera banner featuring Mara](multi-angle-camera-banner.jpg)

## Visual principles

| Element | Standard |
|---|---|
| Background | Deep charcoal / slate (`#111719`), with restrained classical ruins, stone or subtle engraved texture. |
| Main lettering | Elegant classical Roman-inspired serif capitals, high contrast, ivory (`#F3EFE6`). |
| Brand and accents | Letterspaced **VALHALLA** in antique gold (`#D5B47C`); thin gold lines, frames and technical diagrams. |
| Art | Historical monochrome engravings, detailed hatching and soft moonlit atmosphere, consistent with Darkvalley’s own artwork. |
| Character | Use approved character references from the creator’s artwork; preserve identity and costume. Mara is the approved character for Multi-Angle Camera. |
| Layout | VALHALLA heading and readable extension name on the left; on the right, an illustration showing the node's actual function. |
| Copy | English; concise, accurate feature descriptors. Keep the banner version-independent. |
| Avoid | Neon cyberpunk styling, generic replacement characters, fake logos, donation branding and unsupported feature claims. |

## ComfyUI Registry and Manager

- Banner ratio: 21:9 (7:3). Export a web-optimized PNG or JPEG; 1400 × 600 px is the reference size.
- Small thumbnails must remain legible. Keep titles, character, and functional diagrams inside the safe area.
- Use an externally reachable HTTPS image URL as the `Banner` field in the existing `[tool.comfy]` section of the node's `pyproject.toml`.
- The approved camera artwork lives in this public production repository. Beta previews may use the same approved public URL; do not use private raw URLs for Manager artwork.
- Code stays MIT-licensed as specified by each node. The artwork is original project branding; this guide does not change any asset's license.

## Approved reference

Multi-Angle Camera: Mara as the flat reference-image plane, antique-gold orbit and camera markers, four illustrative angle previews. Subtitle: “Orbit controls • Batch angles • LoRA prompts.” The node produces camera prompts; illustrative views are not a claim of built-in 3D reconstruction.

[Public banner](https://raw.githubusercontent.com/darkvalley/Valhalla-Multi-Angle-Camera/main/docs/branding/multi-angle-camera-banner.jpg)

Use these principles for future node artwork. Do not restyle existing node interfaces or change released software merely to apply promotional branding.
