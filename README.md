# vx-mods

naudh1r's mods for [Venus Extracurriculars](https://github.com/venus-extracurriculars/build), an
unofficial community build of Venus University. Each mod has a folder of its own here, and each
release is a tag with the mod's zip and `vxmod.json` attached.

| Mod | Folder | What it does |
|---|---|---|
| After Hours | [`after-hours/`](after-hours) | A Busy status, and a night in your room to text before you sleep |
| Emoji Extended | [`emoji-extended/`](emoji-extended) | Every emoji on the phone, in place of the row of eight |
| Private Affairs | [`private-affairs/`](private-affairs) | Nights together have consequences. Needs its own core patch: see its page |

## Installing

Once a release is on the [approved list](https://github.com/venus-extracurriculars/mods), open
**Mods → Browse** in the game and install it from there.

For the covers, screenshots and changelogs, paste this address into **Mods → Sources**,
choose **Add source**, then open **Browse**.

```text
https://raw.githubusercontent.com/naudh1r/vx-mods/main/vxsource.json
```

This is a custom source. The game marks its mods as unreviewed. If you already added the
GitHub repository address, remove that entry to avoid duplicate listings.

## Releasing

Raise the version in the folder's `package.json`, add a `## <version>` section to its README with
what changed, and push to `main`. Once **Test the mods** passes on that push, run **Release a
mod** from the Actions tab and pick the folder. Enter the same version without a leading `v` for the run title. The workflow checks
it against `package.json` before building with `vxmod` and publishes the tag `<id>-v<version>` with the
zip and `vxmod.json` attached, the README's section as its notes, and the zip's sha256.
It then adds the release to `vxsource.json`.

Write one bullet per change (up to 40, each at most 500 characters). For a new mod, add its
folder to the workflow's `options` and its entry to the catalogue with an empty `releases` array.

A release's zip is never replaced: the workflow refuses a version that is already released.

## Testing

A mod's tests go in a `test/` folder beside its `src/`. They run inside the game, not here:
**Test the mods** copies every folder as it is into a checkout of
[`build`](https://github.com/venus-extracurriculars/build) at `vxmods/<id>/`, runs all the mods'
tests together with the game's Vitest setup, then packs and checks each mod with `vxmod`. It runs
on every push and pull request against `core`, whose kit builds the releases, and once a week
against `core` and `main`. Private Affairs needs hooks VE doesn't have, so it is tested and built
against the `ve-patch/0.9.4` branch of naudh1r's fork instead. Run it from the Actions tab to test against either. A test's folder
never reaches the zip.

In a test, `@vx/modkit/*` is the kit, as in the mod, and `@game/*` is the checkout's root, for the
game's test fixtures (`@game/test/fixtures`). To run them by hand, with the kit built as below:

```
node .github/test-mods.mjs path/to/build [mod...]
```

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
