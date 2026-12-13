# Publishing the Multi-Angle Camera Wiki

The [GitHub Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki) is a separate Git repository. The [Wiki publication workflow](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/actions/workflows/publish-wiki.yml) copies the explicit source pages in this directory on main, and can also be run manually.

If the Wiki has never been initialized, use the repository's Wiki tab, create its first Home page, then rerun the workflow. It replaces the managed pages and leaves other pages untouched. It never force-pushes.

Use the Markdown files under `docs/wiki/` as the authoritative editable documentation.

## Version-aware publication

The managed guide covers v2.15.42 production source. Do not advertise a v2.15.42 release download until the release workflow succeeds and the asset exists. The strict release validation is distinct from Wiki synchronization. Keep the version scope current. Updating these Markdown files triggers the existing push-to-main Wiki synchronization; verify its Actions result rather than assuming a commit means the Wiki push succeeded. The workflow manages 17 pages including Home and _Sidebar; this publishing guide remains in the source directory only.
