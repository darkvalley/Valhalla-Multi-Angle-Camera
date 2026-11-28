# Publishing the Multi-Angle Camera Wiki

The [GitHub Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki) is a separate Git repository. The [Wiki publication workflow](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/actions/workflows/publish-wiki.yml) copies the explicit source pages in this directory on main, and can also be run manually.

If the Wiki has never been initialized, use the repository's Wiki tab, create its first Home page, then rerun the workflow. It replaces the managed pages and leaves other pages untouched. It never force-pushes.

Use the Markdown files under `docs/wiki/` as the authoritative editable documentation.
