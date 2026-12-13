# v2.15.35 — Prompt rotation hotfix
- Fix crash when parse_pose returns (width, height, rows, None, True) for fit_rotation, including identity rotations normalized to None. Both single and multi-person prompt paths use the optional rotation safely.
- Preserve v2.15.34 prompt wording and all renderer behavior. Update release identity and frontend cache paths consistently.
- Add regression coverage for single and multi-person, missing/identity/nonidentity rotation, all gaze modes, multiple angles and facing lock.
