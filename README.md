# vx-mods

naudh1r's mods for [Venus Extracurriculars](https://github.com/venus-extracurriculars/build), an
unofficial community build of Venus University. Each mod has a folder of its own here, and each
release is a tag with the mod's zip and `vxmod.json` attached.

| Mod | Folder | What it does |
|---|---|---|
| After Hours | [`after-hours/`](after-hours) | A Busy status, and a night in your room to text before you sleep |

## Installing

Once a release is on the [approved list](https://github.com/venus-extracurriculars/mods), open
**Mods → Browse** in the game and install it from there.

To try one before that, add this repo as a source under **Mods → Sources**. Its mods are not
reviewed until they are on the approved list.

## Building

Each folder is built with `vxmod`, the command that comes with the game's mod kit,
`@vx/modkit`. The kit is not on npm yet, so run it from a checkout of
[`build`](https://github.com/venus-extracurriculars/build)'s `core`:

```
cd build/packages/modkit
npm ci
npm run build
cd path/to/vx-mods/after-hours
node path/to/build/packages/modkit/bin/vxmod.mjs pack
```

`pack` writes `release/<id>-<version>.zip` and `release/vxmod.json`. The same source gives the
same zip, so a release can be checked by building its tag and comparing the sha256.

## Releases

A tag is `<id>-v<version>`, such as `after-hours-v0.7.20`, on `main`. A release's zip is never
replaced: a change is a new version.

## Licence

AGPL-3.0. See [LICENSE](LICENSE).
