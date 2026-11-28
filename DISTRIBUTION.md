# Distribution and release policy

This is the public installable distribution of Valhalla Multi-Angle Camera. It is not a separate development project.

- Beta development and testing: private `darkvalley/ValhallaBeta`, main.
- Approved source, shared Wiki, issues, and historical releases: public `darkvalley/Valhalla`, main.
- Distribution and unique Registry repository: public `darkvalley/Valhalla-Multi-Angle-Camera`, main.

Initial distribution: v1.7.7, promoted from [the approved stable source](https://github.com/darkvalley/Valhalla/commit/e976ec6478f6758fd51bd44f80c33aadf1b835af). Runtime and tests are unchanged. Only packaging, metadata, and distribution instructions differ. Do not develop directly here or install both copies of the same node.

The Registry workflow is manual. In the distribution repository, configure the existing Comfy Registry publishing key as an Actions secret named `COMFYUICUSTOMNODES` (do not commit it). The old monorepo Registry workflow must not be used for this camera package because the Registry reserves that repository URL for Batch Text. The metadata in this distribution points to this standalone repository instead. No new version number is needed for the first successful Registry publication of v1.7.7.

Before a new publication, update the source from the approved stable release, bump version when appropriate, update the release notes and the approved source hashes, run the regression tests, and manually run the Registry publication workflow. The current artwork uses the approved Mara banner and [Valhalla style guide](docs/branding/VALHALLA-STYLE-GUIDE.md).
