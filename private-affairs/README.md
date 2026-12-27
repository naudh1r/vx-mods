# Private Affairs

By naudh1r. Local shopping and character preference prototype for Venus University 0.9.4.

Requires a game build with the `shopVendor` and `profileTab` hooks. Use the
fork's `main-next` integration including `hooks/player-profile-tab` and the
editor field placement change. Rebuild the game and the kit before loading
this package. The stock 0.7.0 kit and earlier vendor-only builds lack these
extensions.

Install the packed ZIP in Mods and enable Private Affairs. In BunnyShop,
choose Velvet, press Buy and confirm. Each purchase adds one package to
My stuff. The store has 13 products. Items are personal and cannot be
given as gifts. Turning the mod off hides the tab and owned items. Enabling
it again restores access to the saved quantities.

There are no item actions, contraception effects, pregnancy rolls or additional AI
requests in this prototype. The icons use the game's emoji rendering.

## Menstrual care

Velvet sells menstrual pads (12 for $6), tampons (16 for $8), pantyliners
(20 for $4) and a reusable menstrual cup ($24). Each purchase counts as one
package in My Stuff and on the player profile. All players can buy them.
These supplies have no automatic use, cycle effects or contraceptive effects.

## Player profile

Open **Bunnyboard → Profile → Private Affairs**. All players can see the
tab immediately. The original portrait and name stay above the panel.
Switch back to Profile to see Bio and Stats.

Each Velvet tile reads the number of packages owned from the game inventory,
including zero. Each condom pack contains three. Buying a pill pack does
not activate birth control. This dashboard is read-only and has no separate
inventory save. The encounter section uses the same latest recorded dates
as the NPC tabs, with names hidden until known.

## Protection preference

In the desktop game open Manage Characters, edit a character, expand More
settings and find Protection preference below Sexual Preferences. Select a value and
save. Cancelling leaves the original choice intact. Private Affairs can be
enabled in an existing game and works independently of Photo Feature.

| Character default | Chance |
| --- | ---: |
| Condoms only | 30% |
| Prefers pills | 25% |
| Prefers unprotected | 20% |
| Flexible | 25% |

The same choices apply to male and female NPCs with any player pronouns.
They describe a preferred method between partners. They do not establish
consent, who takes medication, current protection or pregnancy eligibility.

New character drafts receive a local draw after generation, with no extra
prompt fields or requests. Generating a fresh draft draws again. Characters
without a saved choice get a repeatable default from their character ID.
Reading it leaves character files untouched. Saving the character stores
the selection under the mod’s own character data.

The playthrough save can carry changes to an NPC’s preference with that
player across semesters. A saved override takes priority over the character
default. The editor only changes the default. Affection alone never changes a preference.

## Phase 2B · Scene and DM context

In one-on-one scenes and DMs, the existing prompt gets one private line
when the NPC has a crush, is a lover, has benefits or has previously had
sex with the player. Before a first encounter, English intimacy cues in
the one-on-one scene action, summary or dialogue can also trigger the line.
These cues are approximate. Solo and group scenes omit the line. Disabling the mod stops new prompts from adding it.

The line asks the model to mention the preference only when relevant.
It establishes neither consent nor actual contraceptive use. No additional
AI requests, item consumption or pregnancy checks occur.

## Phase 2C · Lasting decisions

For the same eligible relationships, the mod checks the latest six DM
messages (including the new text) or the transcript in the scene ledger
for English protection terms such as condoms, pills or birth control.
Only a match adds a decision field to that existing request. Scene opening,
continuation and closing dialogue do not request it.

The model must report a lasting, voluntary change and quote one NPC line.
The mod checks the choice and quote against the new reply or the NPC’s
scene lines before updating the playthrough. The character default stays
intact. A one-time exception like “tonight only” should leave it unchanged.
A preference is never evidence of actual contraceptive use.

Indirect or non-English conversations can be missed. A keyword can also
match unrelated talk. The model judges intent, so a matching quote alone
cannot guarantee a correct interpretation. Regenerating a DM does not
undo a preference already saved by the previous reply.

## Phase 2D · Private Affairs contact tab

Open an NPC's profile after the game records the sex milestone. The tab
uses the game's hadSex flag, even for strangers without a phone number.
It stays available through a breakup. Editing the milestone off hides
the tab again. Enabling the mod mid-game honors existing milestones.

Protection preference starts as **Unknown**. A quoted disclosure in an
eligible DM or one-on-one scene can reveal the current preference without
changing it. A verified lasting decision also reveals it. Phase 2C
overrides count as known. The tab never reveals an undisclosed editor
default, and an edit to a different default hides the old disclosure.

Last recorded encounter shows the game date (month/day) from the latest
scene ledger naming that NPC in a sex act while the mod was enabled.
Group encounters can record dates for multiple participants. Older saves
without a recorded date show **Date unknown**. The mod does not scan old
messages, infer pregnancy or track active contraception.

## Phase 3A.0 · Cycle tracker

The player dashboard shows a fictional 30-day cycle when VU's
`readerGenderOf` returns female. In this build VU maps she/her to female,
he/him to male and they/them to unspecified. The last two keep the inventory
and encounter panels without a cycle. This is a game convention.

A seeded starting day depends on the playthrough ID. The mod stores the offset
on game entry, when opening the tracker or at slot settlement. The game date
advances the tracker once per day. Semester carry advances the offset by
the game's calendar shift. No daily inventory or AI action is needed.

Female NPCs follow the game's mood cycle using their own `moodCycleOffset`.
An eligible contact's tab reads **Not shared** until a one-on-one scene or
DM shares cycle timing. The existing reply or scene ledger can return a
verbatim NPC quote when English cycle keywords appear. Only a matching
first-person timing statement unlocks ongoing estimates in this playthrough.
No old chats are scanned. Indirect phrasing may be missed and the model
can misinterpret a statement. Discovery is independent of protection preference.

| Cycle days | Phase | Risk if unprotected |
| --- | --- | --- |
| 1–4 | Menstruation | Very low |
| 5–9 | Follicular | Low |
| 10–12 | Follicular | Moderate |
| 13–14 | Follicular | High |
| 15 | Ovulation | Very high |
| 16 | Post-ovulation | Moderate |
| 17–23 | Post-ovulation | Very low |
| 24–30 | PMS | Very low |

These are game balance indicators only. This phase makes no pregnancy
rolls and changes no moods, stats, affection, schedules or period events.

## Local checks

Build the modified kit following the repository README. From vx-mods run
`node .github/test-mods.mjs path/to/build private-affairs` in a test checkout.
From this folder run the kit's `bin/vxmod.mjs pack` with Node, then use
`check` on the resulting ZIP. Version 0.0.0 marks a local development package.
