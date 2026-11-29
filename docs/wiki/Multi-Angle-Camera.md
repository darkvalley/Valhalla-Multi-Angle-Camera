# Valhalla Multi-Angle Camera

**Stable v1.7.9** — image-based camera editor for ComfyUI. Created by Werner de Jong, free to use under MIT.

![Schematic of the camera editor](https://raw.githubusercontent.com/darkvalley/Valhalla-Multi-Angle-Camera/main/docs/images/camera-editor.svg)

*Illustration of the controls, not a screenshot or generated result.*

## Why I created it

I was kinda fed up that I had to remember what prompt to use and which trigger etc. + that I could only generate one image at a time, from a certain camera angle. So I combined the two in a camera angle editor that is able to create the prompts needed, from the supported camera angles and feed all desired angle shots into the comfyUI engine to create the images. 

As I am very bad in imagining text to the effect I added an omni directional viewer for the flat object and in batch mode create the camera angles "in space" around the object so you know what is generated.

Position a camera around a flat reference image, select a LoRA profile, and obtain the matching prompt and suggested sampling steps. Select multiple positions for batch list processing. The node never modifies the input image, reconstructs the subject in 3D, loads LoRA weights or performs inference.

Happy camera snapping!

And if you like it... https://ko-fi.com/darkvalley coffee tips are always welcome. :)

P.S. If you want more profiles for another LoRA or engine, you can add them to the node's JSON catalog. See [Custom catalogs](Camera-LoRA-Profiles#custom-catalogs) for how to create a higher-versioned copy and keep your existing profiles.

## Start
- [Installation and quick start](Camera-Installation-and-Quick-Start)
- [Camera controls](Camera-Controls)
- [Batch angles](Camera-Batch-Angles)
- [LoRA profiles and steps](Camera-LoRA-Profiles)
- [Workflow examples](Camera-Workflow-Examples)
- [Troubleshooting](Camera-Troubleshooting)

[Full source guide](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera) · [Download v1.7.9](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases/tag/v1.7.9)
