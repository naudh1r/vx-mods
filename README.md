# vx-mods

naudh1r's mods for [Venus Extracurriculars](https://github.com/venus-extracurriculars/build), an
unofficial community build of Venus University. Each mod has a folder of its own here, and each
release is a tag with the mod's zip and `vxmod.json` attached.

| Mod | Folder | What it does |
|---|---|---|
| After Hours | [`after-hours/`](after-hours) | A Busy status, and a night in your room to text before you sleep |
| Emoji Extended | [`emoji-extended/`](emoji-extended) | Every emoji on the phone, in place of the row of eight |

## Installing

Once a release is on the [approved list](https://github.com/venus-extracurriculars/mods), open
**Mods → Browse** in the game and install it from there.

To try one before that, add this repo as a source under **Mods → Sources**. Its mods are not
reviewed until they are on the approved list.

## Releasing

Raise the version in the folder's `package.json`, add a `## <version>` section to its README with
what changed, and push to `main`. Then run **Release a mod** from the Actions tab and pick the
folder. A new mod's folder is added to the workflow's `options` list first. It builds the folder with `vxmod` and publishes the tag `<id>-v<version>` with the
zip and `vxmod.json` attached, the README's section as its notes, and the zip's sha256.

A release's zip is never replaced: the workflow refuses a version that is already released.

## Building by hand

Each folder is built with `vxmod`, the command that comes with the game's mod kit, `@vx/modkit`.
The kit is not on npm yet, so build it from a checkout of
[`build`](https://github.com/venus-extracurriculars/build):

```
cd build
npm ci --ignore-scripts
cd packages/modkit
npm ci
npm run build
cd path/to/vx-mods/after-hours
node path/to/build/packages/modkit/bin/vxmod.mjs pack
```

`pack` writes `release/<id>-<version>.zip` and `release/vxmod.json`. The same source gives the
same zip, so a release can be checked by building its tag and comparing the sha256 its notes give.

## Licence

AGPL-3.0. See [LICENSE](LICENSE).
