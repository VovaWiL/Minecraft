# EFML tests

Run locally with Node.js 22:

```sh
node --check EFML/efml.js
node --test EFML/tests/*.test.mjs
```

The JAR inspector tests build small ZIP fixtures in memory; no downloaded mod archives are needed.

CI also runs these regression tests on every EFML change.

The metadata fixtures cover both Forge's legacy and modern descriptors.

Fixture tests intentionally use stored ZIP entries for deterministic cross-platform checks.
