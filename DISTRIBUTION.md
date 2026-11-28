# Production and release policy

This repository is the public production and installable distribution of Valhalla Multi-Angle Camera.

- Development and testing: private `darkvalley/ValhallaBeta`, main.
- Camera approved releases, Wiki, issues, branding and Registry distribution: public `darkvalley/Valhalla-Multi-Angle-Camera`, main.
- Batch Text production: public [darkvalley/Valhalla](https://github.com/darkvalley/Valhalla), main.

The original approved v1.7.7 was promoted from [this historical production commit](https://github.com/darkvalley/Valhalla/commit/e976ec6478f6758fd51bd44f80c33aadf1b835af). Legacy releases and closed issues remain preserved there, but new camera releases and issues belong here. Runtime and regression tests are unchanged in the repository separation.

## Release procedure

1. Develop and test in Beta.
2. After explicit approval, promote the camera source, increment the version as appropriate, update release notes, approved runtime hashes, and workflow version metadata here.
3. Run regression tests and publish the corresponding GitHub release ZIP. The Wiki workflow synchronizes the documentation.
4. Publish approved versions manually using [Publish to Comfy Registry](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/actions/workflows/publish-registry.yml). The repository secret `COMFYUICUSTOMNODES` must hold the publisher's Registry Publishing API Key; do not commit it. Registry versions cannot be republished. The first v1.7.7 Registry publication succeeded; subsequent version updates will include the revised links.

Never install both copies of the camera node. Its official banner is stored under `docs/branding/` and follows the [Valhalla style guide](docs/branding/VALHALLA-STYLE-GUIDE.md).
