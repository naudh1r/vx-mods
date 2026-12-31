# Private Affairs

By naudh1r. Standalone development mod for Venus University 0.9.4.

Requires a game build with `shopVendor`, `profileTab`, `inventoryAction`, `landingStatus`,
`botContact`, `slotStatusLines` with its scene, `noPeriod`, `reachOut` and `stuffCards`. Use the
fork's `main-next` integration including `hooks/inventory-actions`,
`hooks/landing-status`, `hooks/bot-contact`, `hooks/relax-scene`, `hooks/mod-backgrounds`, `hooks/slot-report`, `hooks/no-period`, `hooks/reach-out`, `hooks/stuff-cards`, `hooks/cold-cure`, `hooks/busy-reach-out` and the editor field placement change. Rebuild the game and the kit before loading
this package. The stock 0.7.0 kit and earlier vendor-only builds lack these
extensions.

Install the packed ZIP in Mods and enable Private Affairs. In BunnyShop,
choose Velvet, press Buy and confirm. Each purchase adds one package to
My stuff. The store has 13 products. Items are personal and cannot be
given as gifts. Turning the mod off hides the tab and owned items. Enabling
it again restores access to the saved quantities.

The mod makes no AI requests of its own. The icons use the game's emoji rendering.

## Menstrual care

Velvet sells menstrual pads (12 for $6), tampons (16 for $8), pantyliners
(20 for $4) and a reusable menstrual cup ($24). Each purchase counts as one
package in My Stuff and on the player profile. All players can buy them.
These supplies have no automatic use, cycle effects or contraceptive effects.

## Player profile

Open **Bunnyboard → Profile → Private Affairs**. All players can see the
tab immediately. Switch back to Profile to see Bio and Stats.

- **Overview** shows your cycle or confirmed pregnancy when applicable, reservations for the next 14 days, known family, protection settings and supplies. The schedule uses the same hearings, dinners and check-ups as the calendar and includes planned Saturday visits off campus.
- **Relationships** includes partners with the encounter milestone, including those who left campus. Upcoming commitments come first, then the latest recorded encounters. Names stay hidden until known. Dates missing from older saves stay unknown.
- **Inventory** groups owned Velvet items by use. Condom totals combine three per sealed pack with the loose units in opened packs. Buying a pill pack does not activate birth control. Use items through My Stuff as before.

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

The model reports a preference the NPC has told of, in whatever words, or a lasting, voluntary change, for which it quotes one NPC line.
The mod checks a change's quote against the new reply or the NPC’s
scene lines before updating the playthrough. The character default stays
intact. A one-time exception like “tonight only” should leave it unchanged.
A preference is never evidence of actual contraceptive use.

Indirect or non-English conversations can be missed. A keyword can also
match unrelated talk. The model judges intent, so a matching quote alone
cannot guarantee a correct interpretation. Regenerating a DM
takes back what the previous reply let on: a pregnancy, a decision, pills, a cycle, a preference or a check-up.

## Phase 2D · Private Affairs contact tab

Every NPC profile has the tab, including strangers without a phone number
and former partners. Before adding a contact, protection preference and history
show **??? — Unlocked after adding**. Female NPCs also have locked pill and
cycle fields. No other sections appear. Adding the contact reveals previously
recorded history and disclosures, even before a first encounter. Pill use and
cycle timing stay **Not shared** until disclosed.

The cycle tracker spans the top of the tab in all three states (locked, not shared and shared). A disclosed pregnancy takes its place. Below it, protection and living arrangements sit alongside upcoming commitments and a short history. History uses available dates for the last encounter, pregnancy disclosure, a known ending or a child's birth. Accepted accessories appear with their gift dates. Other history is reconstructed from existing records.

Protection preference starts as **Unknown**. A disclosure in an
eligible DM or one-on-one scene can reveal the current preference without
changing it. A verified lasting decision also reveals it. Phase 2C
overrides count as known. The tab never reveals an undisclosed editor
default, and an edit to a different default hides the old disclosure.

Last recorded encounter shows the game date (month/day) from the latest
scene ledger naming that NPC in a sex act while the mod was enabled.
Group encounters can record dates for multiple participants. **Last time together**
shows **Not yet** before a first encounter and **Date unknown** for an older
save with the milestone but no recorded date. The mod does not scan old
messages or infer pregnancy.

## Student Health

A bot contact in Bunnyboard's Chats. It introduces itself once, at the end of an evening, and
answers from its buttons with fixed text: contraception, and when the player's active pill pack runs
out, from the start date the player gives in the question. It is an official office, so it never
names Velvet or BunnyShop and knows only what it is told. The buttons are off during a scene. No
AI request is made and none carries the chat.

## My protection

**Bunnyboard → Profile → Private Affairs → My protection** sets the player's own
default for this playthrough, kept across semesters. It is locked during a scene.

| Setting | A scene that recorded sex and never mentions protection |
| --- | --- |
| Decide each time (default) | Stays unconfirmed |
| Always use condoms | Spends one of the player's condoms per partner. With none left it stays unconfirmed |
| Prefer without | Counts as unprotected if the partner is flexible, prefers unprotected, or prefers pills and whoever could get pregnant is known to be on them. Otherwise unconfirmed |

Where the scene shows him finishing inside her, it counts as unprotected in place of unconfirmed, whatever the
partner prefers. A condom offered through Items leaves it unconfirmed. A scene that shows only oral or anal sex carries no
risk, whatever the setting, and neither does one where two only hold each other. Oral takes no condom the scene does not show.

Any line naming protection, the player's own included, rules the setting out for
that scene, and so does evidence the scene disputes. Pulling out rules out only Always
use condoms. A condom offered through Items
rules out Prefer without. Vague wording such as "you sleep together" counts as
vaginal intercourse only when the setting decides, and never where the model calls every act of theirs something else. It decides only between male
and female characters. The contact tab marks such a result **Your default**.

Ordinary scenes with a cast get a short stock count. Physical cues such as kissing,
getting into bed or undressing bring in the default and any break instruction. The player's action and the partner's wishes come first, and the partner may
refuse. DMs never get it.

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
During an active period, relevant story scenes and DM replies can give her a short private reminder, even before a first encounter. English cues include intimacy, overnight plans, cramps and period talk. Scenes also check physical cues such as kissing. In groups the reminder asks her to keep it private. A delayed period waits until it starts, and pregnancy suppresses the reminder. Existing cycle questions take precedence. The reminder makes no extra model call, spends no products and grants no tracker access by itself.

Her tab reads **Not shared** until a one-on-one scene or
DM shares cycle timing. This works before a first encounter, including with
strangers. On a cycle question she gets her timing and can share it or decline.
“Safe day”, “safe today” and “dangerous day” count, but “safe” alone does not.
When English cycle keywords appear in the new message,
the last twelve lines of the chat or the scene, the existing reply or scene ledger
also returns whether she has shared it. The model decides that, so a plain yes
counts, and a true answer unlocks ongoing estimates in this playthrough. A held
reply unlocks the tracker only when the phone releases it, even after reloading. Nothing
is asked in other calls or once she has shared. Older chats are not scanned, and the
model can misjudge a statement. Discovery is independent of protection preference.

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

For a female player, the landing automatically shows **On period** or **Late period**
under the date when applicable. Once she knows she is pregnant, it shows
**Pregnant** and adds **Check-up due** when needed. These labels follow the
date on the landing and cover only the player. Private Affairs has no options
in the mod manager.

These are game balance indicators only. They change no moods, stats, affection
or schedules. See Pregnancy for periods that come late.

## Phase 3A · Pill packs

On the landing, open BunnyShop → My stuff → Birth Control Pills → Start pack.
VU players classified as female can start a pack while inactive. It consumes
one pack and covers 28 game days including today. These are fictional game
rules. A pill takes three days to start protecting and still does for three once stopped, for the player and for NPCs alike. One taken back before
it counted changes nothing, and a refill leaves no gap. BunnyBot sends a reminder in the evening with three days left.
At expiry the game opens a spare automatically if available. Stop pills →
Discard pack on the player profile stops them without returning the pack.
Disabled days still count. There are no catch-up deductions over missed
refills or semester breaks.

Female NPCs manage their own supplies independently. Initial use is seeded
by playthrough and NPC, with chances of 80% for pills, 30% for flexible,
10% for condoms and 5% for unprotected. Preference edits do not toggle use.
The model says whether she has told of it, in whatever words; starting or stopping
takes words of her own that hold from now on, a plain promise included, and no maybe, wish, condition or later day. Both are read in
eligible DMs and one-on-one scenes. Scene changes apply after the current encounter. The contact tab hides use until disclosed.

Each girl on the pill has a reason of her own for it, seeded like the rest and told to the model once pills come up. The tab shows the
one she gave, never the seeded one.

One new cycle in eight has a girl start or stop by herself, if the reader is sleeping with her: a lover or a friend with benefits, or
anybody within the last month. She texts them so on the evening it begins, or on one of the four after it where somebody has weightier
news or a check-up to ask about, and nothing changes before that text has landed. Girls the reader is not sleeping with stay as they are.

One time in six something that has just happened has a girl think of it instead: a pregnancy of the reader's she has heard of, which has a
devoted girl wish it were hers, a condom that broke, a period three days late or more, getting together or breaking up. For two weeks
scenes alone with her and DMs carry one line about it, and what she does is the model's. Speaking of her pills either way leaves her
alone with them for two weeks. A DM can record her decision even if she first brings it up in that reply.

In group scenes an undisclosed pregnancy or baby stays out of the shared context. If asked, she deflects.
A family dinner reserves Saturday evening. She offers no other time for that visit.

## Phase 3B · Scene items

On a story turn with a partner, choose **Items** on the scene rail. Choose
an owned product to offer with the next action. The rail shows **Offering** and the product name. Reopen and select the same
item to cancel. A landed reply or transcript cut clears the pending choice.
Free-text use can also count. No selection, offer or refusal by itself spends
anything. The picker shows starting stock until settlement.

Each classic or premium pack yields three units. The first confirmed use opens
the pack. Further uses spend loose units before opening another of that type.
For unspecified reader stock the mod prefers an open pack, then classic.
Each supplier can spend one confirmed bottle of massage oil and one of lubricant per scene. Blindfolds and vibrators are reusable.

### NPC supplies

Each character starts with a preparation habit drawn independently of their protection preference. The four habits are equally likely. The same save always gives the same starting stock, weekly purchases and daily bag.

| Preparation | Initial classic condoms | Restock when combined count is | Weekly chance |
| --- | --- | --- | --- |
| Usually prepared | 2–3 | 2 or fewer | 85% |
| Sometimes | 0–2 | 1 or fewer | 45% |
| Rarely | 0–1 | Empty | 15% |
| Never | 0 | Never | 0% |

A purchase adds one pack of three, with a one-in-four chance of premium when there are none left of that type. Empty lubricant and oil each get one weekly check at half and a quarter of the listed chance respectively. Reusables are assigned once or received as gifts. Pills, tests and menstrual products stay separate. Existing saves start on their first active day. Stock carries across semesters, with one new weekly check on return.

Characters have access to their whole supply on their own room background. Elsewhere they have only what they brought that day, up to two condoms and a subset of other items. Items used from the bag also leave the total. For an off-screen couple in a room, only the host can reach stored supplies. If either insists on condoms and neither can provide one, the mod skips that encounter.

Only relevant turns give the model private supply information. Characters must reveal their own supplies in the scene before others know about them. The existing ledger identifies the supplier. A partner's unavailable condom leaves protection unconfirmed, without spending the player's stock. An unknown supplier costs nobody a unit. NPC pairs in group scenes need a supplier and evidence of use for a deduction. The encounter report previews deductions without saving them. Settlement applies them once.

### Giving a reusable accessory

The reader can give a purchased blindfold or vibrator to someone in an ordinary scene, even without sex. Using it together leaves ownership alone. To give it away, name the item and make the offer clear. A recent mention or an Items selection sent with a turn can also identify “keep it”. Cutting the turn removes the selection from consideration.

The existing scene ledger asks about transfers only with eligible stock and a sent offer, relevant item reference or possible gift language. The engine checks a reader line and a later acceptance by the recipient or named in narration. Unclear evidence, loans, conflicting recipients and returns can prevent a transfer. English evidence checks are conservative and can miss paraphrases. There is no extra model call.

At settlement at most one copy of each kind changes hands. A successful deduction records the recipient, item, semester and slot together. Gifts survive breaks and show on the recipient’s Private Affairs tab when unlocked. In later one-on-one scenes, relevant item talk can remind the model who owns it, without assuming it is on hand. There is no automatic return or reverse gift into My Stuff.

## Phase 3C · Encounter ledger

The existing scene ledger asks for evidence per partner outside hearings, family dinners, births and DNA tests. Check-ups and doctor visits still count because the scene may continue elsewhere. Only the final
transcript matters. The mod requires a sex act in the game ledger for that
participant and the game's milestone, even for strangers. It checks narration
or partner lines, ignores reader claims and repeated evidence, and guards
against duplicate settlement of a slot. The model's label stands when its
quotes appear in the scene, whether or not they say "condom", unless the quote or
another line contradicts it.
A scene that shows him finishing inside her with no condom on counts as unprotected, whether one came off
partway or none was ever mentioned. One that came off is still spent. While the scene has a condom
on and never says it came off, it counts only if the model also answers that none was worn. The player's own typed words are never enough.
A disputed label counts as unconfirmed and spends nothing. A bottle can be used independently
of the milestone. Replays and created scenes do not spend inventory.

Only one result per partner is retained: the riskiest encounter of the latest
scene, so a later protected one cannot hide it. Without vaginal sex it is the most there was: anal, then oral, then
touching, which the contact tab names. The tab shows condom
use separately from preferences. The mod stores a fictional cycle-based
exposure estimate privately for explicit vaginal intercourse without a condom
between male and female characters. Pills that protect or confirmed condom use
give zero exposure in this model. Unknown exposure stays unresolved. What it
leads to is under Pregnancy. Evidence uses English terms and model classification.
The checks catch common contradictions, not every wrong label. Vague wording
such as "you sleep together" stays unresolved. Ambiguous speakers, indirect
wording and translation can cause missed or misclassified events. No raw evidence is copied into the mod save.

## Local checks

Build the modified kit following the repository README. From vx-mods run
`node .github/test-mods.mjs path/to/build private-affairs` in a test checkout.
From this folder run the kit's `bin/vxmod.mjs pack` with Node, then use
`check` on the resulting ZIP. Version 0.0.0 marks a local development package.

## Phase 4A · Pregnancy

An encounter recorded with a risk above zero waits three days, then rolls once
at half its cycle band, except on days 13, 14 and 15, which use 40%, 40% and 60%
respectively. These fictional odds apply to either player role and to NPC partners
in a scene with the player. Pending rolls keep their saved percentages. One chance waits per partner and half-day. The roll belongs
to the encounter, so loading a save does not change it. Pulling out leaves a quarter of it, where the scene shows it for
every round without a condom; her tab and the closing report say so. A period that comes
within the wait, one that was already due, or a pregnancy already begun, ends the chance. Encounters from
before this version never roll, and neither does an unconfirmed one. Only
encounters between the player and an NPC count, for whichever of them is female.

At four unprotected encounters a cycle, on random days, a simulation gives about
a 51% chance over one semester (16% at one, 77% at eight).

Female players use these from My stuff on the landing:

- **Emergency contraception** takes 95% off every waiting chance within a day,
  85% within two and 60% within three. It does nothing for a pregnancy.
- **Pregnancy Test Kit** is always negative before day 10, a coin toss on days
  10–13 and sure from day 14. It is never falsely positive.

Three ordinary periods in ten come one to five days late. A pregnancy the player
has not found shows only as a late period, on the landing and in the tracker. After a
positive test the landing reads **PREGNANT** and the profile counts the weeks. Breaks
between semesters add no weeks.

An NPC can conceive too; see part 2 of Phase 4B, and part 3 for what either does about it.

## Phase 4B, part 1 · Sickness and the clinic

Anybody can wake up queasy, about one morning in thirty. From day 18 to the end of
week 8 of a pregnancy it is one in three. Evenings are never affected, and a save
always gives the same mornings.

For the player the landing reads **QUEASY**, and an activity done alone that
morning loses its extra point for focusing. Company, classes, shifts and grades pay
as usual. A morning scene is told that a queasy character feels unwell, and never why.
It has nothing to do with the game's colds.

**Go to Student Health** stands under Relax on a queasy morning, and for a female player for a week after one,
with a late period or with a cold. Being seen settles it until
the next queasy morning, and a late period for a week. It is a scene of its own, written like any other: the mod tells it who the player runs into
in the waiting room, what the doctor finds and what it costs, and leaves the rest to the writer. It cannot end before the doctor. Every visit to a doctor, a check-up on campus or at Hartwell and the day a baby comes unfold at
one pace (`src/pace.ts`): the first reply only gets them there, being called in waits for the reader's answer, and nothing after the visit is told of before then. The save decides who
sits there: at most two, of those whose cold is felt or who woke up queasy, with one the player has never met first (`startStagedScene` with
`strangers`). Whoever has decided to end a pregnancy is not among them. Why somebody is queasy is said only where the player knows.

A visit costs $40, medicine included, which the closing report counts as money spent (`src/bills.ts`). It ends a cold with that morning, its
cough and all (`treatReaderCold`), where cold medicine only ends the stage it is taken in.

The doctor says a cold or an upset stomach to the player's face. For a female player she also takes blood, and Student Health texts the
result that evening:

- A pregnancy from day 10, which the player then knows of.
- Too early to tell, for anybody whose last risk was under ten days ago, pregnant or not.
- A cold, for as long as it shows, cold medicine taken against it included.
- Otherwise a period that is only late, or something eaten.

The clinic is a background too, `student_health`, in Change BG and the lorebook's Add BG, with day,
night and rainy pictures. The writer has its name in every scene, as it has every background's, and is
told what the place is once a scene mentions it or stands there. A background the player uploaded under the same name
is used instead. The pictures are `src/clinic/`, by naudh1r.

## Closing report

After a scene with sex the report says, for each partner, what it means for pregnancy: no condom, and
whether whoever could get pregnant is on the pill. It says only what the player knows, so an NPC's
pills read as unknown until they are shared. A condom of the player's own is counted off with what is
left, whoever the partner is. One that came off before the end has lines of its own. Unconfirmed use gets no line, and pairs who cannot conceive get none about pregnancy. The report works out the scene
exactly as settling it will, and spends nothing itself. Neither the report nor the contact tab changes with
pills she has not mentioned.

## Condoms that break

One scene in ten is told ahead that a condom worn in it breaks, so it happens on the page. The scene
ledger then says whether one did. A broken condom is spent, and counts as none for conception; active
pills still cover it. A break counts once the scene shows it: the model's word for one nobody sees does not, nor does one the scene says held.
The save decides which scenes, so a retry repeats it.

## Phase 4B, part 2 · NPC pregnancies

An NPC's pregnancy follows from the encounter and the save alone:

1. Her period stays away. The game's cramps and stay-in days for it are left out, and a shared tracker shows it late.
   Three ordinary periods in ten come one to five days late for every NPC who has them, so late alone proves nothing.
2. Three to seven days late she worries, and one or two days later Student Health confirms it off screen.
   If she agrees in a scene or a DM to get checked, that happens the next day, from day 10 on.
3. She decides whether to tell the player: 95% for a lover within one to three days, 85% for somebody
   devoted or trusting within two to seven, 50% for a friend within three to seven, and otherwise not.
   The draw is fixed and how she feels is not, so a change of heart can change the answer.
4. She tells him alone in a scene, in a DM, or by texting first as a slot opens, at most every two days.
   The reply or ledger already being asked for says whether she did.

What a DM tells the player counts once it can be read. A held reply that is dropped or replaced before that
never counts, and one written again without the news takes it back.

The model is told only what she knows herself. In a group it is told nothing the player does not know,
unless somebody brings pregnancy up. Where nothing
has happened and pregnancy comes up, it is told not to invent one. Until she tells, the contact tab
shows nothing. Then it opens on how far along she is, when the baby is due after nine real months, her check-ups, any DNA test and who is known to have heard, in place of the tracker.
Every pregnancy, and every chance still waiting, pauses over breaks between semesters.

## Phase 4B, part 3 · Decisions

A pregnancy can be registered with Student Health until week 8, ended until week 10, or left
unregistered, at the risk of a letter from the Dean. While she is undecided and could still end it, she knows what a birth costs, and only what the player
tells her of how they would pay. Nothing reads the player's balance.

One who decides to end it goes the next morning, or on the morning of the weekday she has named in that text or scene. With the player there, the scene is that appointment
and she has nothing left to tell. Otherwise she texts which day it was.

**The player's own.** Once she knows, Student Health's chat offers *What are my options?*, *Register* and
*End the pregnancy*, the last two after a second yes. Somebody who finds out later than week 8 may still
register for a week. Registering asks for a check-up every two weeks, which takes a morning and stands above the day's plans;
the landing reads **CHECK-UP DUE**, Student Health texts once for each, and five weeks without one closes
the registration. Ending it is a visit that stands there too, on any morning after booking and before week 10 is out, and can be cancelled
before. The player tells the father, or anybody else, in their own words in a scene or a DM. The profile lists who knows.

**An NPC's.** It is hers to decide. What she says in a DM or alone with the player in a scene settles it,
and one who only means to keep it hidden may still change her mind. One who has registered and said so has a check-up at
Student Health about every two weeks, and the player is expected at it as at a shift: it is on the calendar as soon as it is set (`readerBooked`), nobody
invites the player out then, no plan can be moved onto it, and the landing of that morning reads **CHECK-UP**. It goes on a weekday morning both have free, or else on a Saturday,
or else on one the player has class or she has to skip something herself; never on one with a shift, a plan, another's check-up, a hearing, a DNA sample or
somebody out of town to visit. It moves if one of the Dean's does come to fall on it. She reminds the player the evening before, and the scene is an ordinary one, with one doctor of its own.
Missing one is a strike unless the player has a cold, and she texts about it that evening, in the opening's own call, or at the next landing she can. What cannot wait, like this, the evening-before reminder and news of the pregnancy or the baby,
she texts through a class or a shift too, and can be answered there: `textWhileBusy` opens her thread for that half-day, and her reply comes at the next landing. Coming takes a strike
back. The count is never shown: on the second she says herself that one more would be the last. After the third she ends things, or goes without the player if they are no couple; what her text says is read by the game's own bookkeeping. A lover who is still there a week
later gives them another chance, on two strikes. The Dean's hearings are on the calendar too. Ten days after telling the player she
settles it herself, two weeks after finding out if she has not told (three where she means to and has the player's number), and then says so in person, by DM or
by texting first. Ending it takes until the next day, or the day she has named. One who never told the player shows nothing.

**After ending one.** Nothing is lost for good and nobody is punished. For two weeks an NPC is written as
quieter and more easily tired. One whose pregnancy the player never knew of only seems down. The player rests for three
days, the visit's own among them: the landing reads **RESTING**, and an activity done alone loses its extra point for
focusing, as on a queasy morning. Student Health texts once as they end, and answers *Ask about recovering* for the two
weeks. Whoever the player had told, the father among them, learns that it is over only from the player.

A partner can ask Student Health too: *She’s pregnant. What can we do?* while somebody has told the player so, and
*How do I look after her?* in the two weeks after she ended it, once the player knows. It explains, and neither
settles anything for her nor says whether she has been in.

Each pregnancy stands alone, however many there are. No birth is ever shown: one eight weeks along on a semester's last day is
over when the next begins, with one line in the first report and nothing on how. An earlier one carries on.

## Phase 4B, part 4 · Rumours

A pregnancy, the player's or an NPC's by the player, passes from friend to friend once its carrier knows of it.
Who the father is is a second secret, which may stay behind. It has nothing to do with the game's own gossip.

- **How it starts.** The player tells somebody, alone, in company or in a DM. An NPC may tell her closest friend. After eight
  weeks it shows, and somebody on campus may notice, those around her first.
- **How it travels.** Each evening somebody who knows may tell one friend: 1% for one who is close or has promised to keep it
  secret and 4% for anybody else, one person each, and 10% for one who dislikes or was hurt by those it is about, up to three in all and one an evening.
  Two weeks on it is old news to all but the last. The save decides, so a reload repeats it.
- **What it does.** Somebody who has heard may bring it up alone, and never before anybody who does not know. The father, a
  lover or a crush who hears it from somebody else keeps one bad memory of it and may text about it. What an NPC has not
  told the player herself, nobody gives away.
- **What the player sees.** Whoever they know has heard, on the profile or her tab. Once six people know, the next report says
  so and both read *Everyone's talking*, and the Dean's office hears of it.

A pregnancy that ends stops the talk, but nobody forgets. Nothing is asked of the model in a call of its own.

## Phase 4C, part 1 · Letters from the Dean

Once everyone is talking about a pregnancy nobody has registered, the Office of the Dean of Students writes. Two
mornings later the slot's opening tells of a letter, which opens by itself once the narration is read. The envelope
among the landing's tools holds the newest one over each pregnancy to read again, with how many are still unopened, and is the only
place that says whom one is about. Those of somebody expelled are gone. An opened one can be shown to whoever is in a scene, through Items, with something said as a gift is given, once to each.

1. **The first** gives a week to register, even past week 8. A registration past it is late, and goes on the record for good.
2. **The second** comes if that week passes, with the day of a hearing. The landing then reads **HEARING** and the day.

No two hearings share a morning. Registering or ending the pregnancy closes the case, and the letters are gone. The father keeps his until she has told him. The office is shut on weekends, holidays
and in the break, and calls no hearing past the last day of classes. A new semester starts over, but for the record.

An NPC gets letters of her own. A few days into the first she may register, or end the pregnancy, by herself; talking to her can settle it
sooner. The player is written to as well once three people name him as the father, whether she has told him herself or not. No letter
says whose pregnancy it is before a hearing has been held; the ones over a DNA test do. The paper is `src/letter/letter.webp`, by naudh1r.

## Phase 4C, part 2 · The hearing

On the morning of a hearing *Go to your hearing* stands above the day's plans. It opens a window: go alone, bring somebody, or not
now. The letter opens it too. Spending the morning on anything else is not going, and that means expulsion.

- **Who may come.** One of up to three contacts who know of the pregnancy and like the player. Somebody close skips class or
  work for it, anybody else who is busy is greyed out. Whoever was there knows of it from then on, and never comes to the player as if they had only heard. When the player is called in as the father, she always comes too.
- **The scene.** An ordinary scene in the Dean's office with free typing. The Dean is written by the scene call itself, with a
  name box and a picture at his desk in three moods; whoever has come speaks without a sprite. The call is given the facts of the
  case, and the Dean finds out three things in any order: whether the player knew, why it was not registered and whether anybody
  was asked to keep it quiet.
- **The decision.** Each reply marks what the player has answered as honest, dodged or a lie, and the last word on each counts.
  With all three marked, or after eight turns, the mod decides and the Dean says it in his own words. Two bad answers expel, one
  at a second hearing, and whoever came along makes up for one. Anything never answered is dodged. Otherwise the pregnancy is
  registered there and the hearing stays on the record.
- **Denying it.** A player called in as the father may say that they are not. She backs them, contradicts them or says nothing, and the
  Dean offers a DNA test, which takes a yes from both. With both, nothing is decided about the player that day and the pregnancy is
  registered; a denial left standing counts as one bad answer, turning the test down as two, and hers to refuse as none. There are
  three weekday mornings to give a sample at Student Health, from the top of the day's plans, with a window on the last, and letting them
  pass is refusing. Giving it is a scene of the player's own that takes the morning and trains Heart, and no post or text hints at it that evening or the day after, as with the hearing itself. The result
  comes a week later by letter and calls a second hearing, over the denial alone. Until it comes, *Write back* on the Dean's
  letter calls it all off, and gives 1 Heart at the end of that slot. She remembers being denied unless she had backed it. No test is offered where the result would come after
  the last day of classes, or to a player who carries; a denial is then a lie like any other.
- **What it does to Heart.** Nothing more is asked of the model: the marks above decide. Any lie left standing costs 1, denying the child
  without her backing it 2 and putting it on her 2, never more than 3 in all, and a hearing that costs Heart trains none. All three answers
  honest, with the blame taken on oneself, give 1.
- **Whoever was called in too.** The Dean decides about her apart. If the player is expelled, she can stay, unless she gave him no
  straight answer or the player put it all on her; taking the blame speaks for her. If the player stays, she goes on the same terms: see part 2A.
- **Without the player.** Somebody the player is not called in with goes alone, off screen. The next report says how it went if
  she has told of the pregnancy. One who has to leave gets part 2A as well.

A scene post made of a hearing is kept off the feed where its words give it away, as is any comment that does, an opening is told that it is private, and the scene's summary ends on the same. No hearing falls in midterm
week. An expulsion ends the playthrough on words of its own: leaving with her, each alone where the player blamed her, leaving her
behind, never having come, going alone, or with the father who came along and loves her. The call the game sends for the evening nobody
will see writes that goodbye instead, and authored lines stand in where it does not. The hearing asks for no call of its own.
The pictures are `src/dean/`, by naudh1r.

## Part 2A · Somebody has to leave

An NPC can be expelled while the player stays: called in with him and put on her or left without a straight answer, or at a
hearing of her own. She never studies at VU again.

- **Three days.** She has no more classes or shifts and packs in her dorm room. Her place on the roster is free for a transfer student.
- **The last evening.** A window opens by itself: go with her, be there for her, or let her go. It
  opens again from the tram button on the landing. Each is said to her in a scene at the tram stop that takes the evening.
  Going with her ends the game with a goodbye of its own, and a look at the two of them some months later: a baby, no jobs and no regrets. Being expelled together ends the same way. Spending the evening on anything else leaves her without one, and she
  remembers it, unless it is spent with her. Nobody asks for a goodbye over somebody who never told the player and is no lover.
- **Afterwards.** She has moved away as a graduate has: she texts and posts, her memories stay, and everybody's prompts know how
  she left. What she does now comes from the goodbye. Somebody let go is no longer a partner and never texts first.
- **Saves.** It is kept on the save alone. An earlier save of the same semester still has her in class. In the next semester she
  is among the graduates.

No model call is added. It needs the game's `leaveCampus`.

## Part 2C · The break between two semesters

- **It goes on.** An NPC's pregnancy counts every day of the break. The player's own still waits it out, and ends if it was two months along.
- **Moving out.** As the player goes on from an ending, everybody pregnant by them does not come back (`semesterEnds`, `leaveCampus`): not expelled, but living
  in a small town up the tram line and finishing her degree from home, or graduated if she has. A night still waiting for its roll is rolled first. Her place on the roster is free, and what is said of her
  everywhere names no pregnancy but keeps her break posts to quiet evenings. A visit already booked to end it is taken as done.
- **Writing first.** On the first landings of the semester she texts how the break was and where she lives, up to three of them at once. One who had not told the player says so then instead,
  whatever they are to each other, if she has their contact. One who was done with the player over the check-ups writes this once and no more.
- **After that** she is as in Part 2B, with nothing promised until the first visit: Saturdays, check-ups at Hartwell every fourth week, and giving up after three missed in a row. The Dean's office
  has no say in it any more, and somebody left on her own is held against the player as anybody expelled is.

## Part 3 · The day the baby comes

- **When.** Within five days either way of the due date, in a morning or an evening, rolled off the pregnancy itself: no reload moves it, and nothing the player has on is spared.
- **Getting there.** She texts from Hartwell Hospital as that half-day opens, and the landing reads **BABY** above everything else. Three in four take hours, and leave the player two landings to come;
  one in four comes fast and leaves one. Her text says which. Going costs the half-day, an exam or a shift in it included. Only somebody whose door is open to the player asks for them.
- **The scene** is staged by the mod and written as any other: the two in her room, one line of narration over the birth, which is never shown, and the quiet after. She asks the player
  for a name and picks none herself.
- **Boy or girl** is settled as the pregnancy begins. The doctor says it at the first check-up from week 18 on, at Student Health or Hartwell. Where the player was not there she texts it, and where nobody has been told by then it is a surprise at the birth.
- **The name** is the player's. One given in the scene stands, and can be changed once on her page. Without one, a window on the next landing asks for it; after a missed birth or a break it waits until her text has been read. Put away, it stays
  open to them on her page. Only somebody who was let go names the baby herself.
- **The bill** is $1,000, check-ups included, for whoever was there or came late. Somebody brings it before the player leaves and the closing report counts it as money spent, into debt if need be. One who never came
  has left her to pay alone, which she remembers, and a birth over a break costs nothing.
- **Missing it.** The player can still come at the next two landings and meet the baby. Coming, coming late, missing it and never coming are each remembered. A cold is held against nobody.
- **Over a break** the player was there, and she writes of it as the semester opens. Somebody who was let go writes once that it has been born, and no more. One who never told the player keeps it to herself.
- **After.** The baby is on her page and in what her scenes and texts are told, never shown or mentioned around anything intimate. She keeps to herself for four days, cannot conceive for
  six weeks, and is then met on Saturdays as before.
- **Its looks.** The colour of its hair and eyes is settled at birth and kept: each is its mother's or one of a few common ones, as the game never says how the player looks.
- **Photos.** With Photo Feature on, a mother can send one of the baby when the talk comes to it, with her in it or of the baby alone. It is always an everyday one, drawn again or not, and the baby looks the same in each.
  The detailed photo instructions follow recent talk of the child or photos. The first comes by itself: at the landing right after the birth for a player who was there, with the news for one who missed it, and with her first text back after a break.
  Nothing with the baby goes on the feed, and a day at the hospital leaves no photo behind.
- **After-scene posts** (`src/feed.ts`). One made of a scene a pregnancy or a baby came up in stays off the feed, unless the pregnancy is registered and still going on. There, a post
  whose words or replies give it away, her own already by talk of names or a congratulation, is an announcement: word is out on campus, whoever answered knows, and one in three of the player's other lovers has read it.
  Their ordinary posts are told to leave it out, and kept off where their words still give it away.

No model call is added. The player's own pregnancy is left as it was.

## Part 3B · Couples of their own

A man and a woman on the roster who are dating can have a pregnancy the player is no part of (`src/couples.ts`). It lives in
`couples`, apart from the player's `pregnancies`. Each couple's is its own, however many are under way, and a man who dates several women may have one with each.

- **How it begins.** On a half-day the game has the two keep to one of their rooms, rolled there and then from her cycle, her pills and
  whether either insists on condoms. Off-screen nights retain the original day 13–15
  bands of 25%, 25% and 30% before the existing 1.5× multiplier. About one couple in three that lasts a month has one. Nobody who carries the player's child can conceive this way, and nobody already
  pregnant by another can by the player.
- **What comes of it.** She finds out four to nine days after a missed period and tells him. The two decide a few days later, later still where one of them is close to the player:
  hidden 40%, registered 35%, ended 25%. One of them saying so to the player, alone in a scene or a chat, settles it instead.
- **How the player learns.** Whoever of the two is close enough texts first and asks what the player thinks, then writes again as things move on. Otherwise campus hears within two weeks, four times in five,
  and the closing report says so. Both are told of it in every scene and chat; anybody else only once it is out, for two weeks, and only where one of the two is named.
- **Their posts are their own.** The poster is told how things stand and that what goes into the post is up to them. Nothing is held back, and one that gives it away puts it all over campus.
- **The Dean.** A hidden one that is out is called to a hearing some two weeks later, held off screen, unless the two register four days before it, one in five. Both stay 40%, he goes 25%, both go 20%, she goes 15%.
  Whoever goes is gone at once, with no goodbye. A hearing that would fall after the last day of classes waits for the next semester.
- **Left out.** No check-ups, bills or birth scene. The report says when the baby has come.
- **In the waiting room.** Two in five mornings the player sees the doctor for something of their own, one couple who are expecting sit there together in place of whoever else is unwell.

**Whose is it?** (`src/doubt.ts`) Where the player and another man, her boyfriend or one from a shared night, both had a real chance within one of her cycles, a night on the pill or with a condom not counting unless it took, the father is in doubt.

- The save knows, and nobody else: the pregnancy waits among the couples' with `doubt`, and no scene, text, post or page is told which it is.
- She tells the player that it could be either. Her boyfriend takes it for his until he learns otherwise, in a chat, in a scene or from campus. He holds it against the player.
- **Who gets the blame.** Campus takes it for her boyfriend's. The player is named beside him (`doubt.named`) only once somebody lets it out: her closest friend, who has heard both names from her about one time in three and whose word goes round with the rest,
  her boyfriend two days after he learns of it, or a post of hers that names the player.
- From week 8 the two can go for a DNA test, once both have agreed to it, on any morning she is free but that of a hearing of the player's. That costs the player $100, and nothing where the Dean has asked for it. Agreement is checked against the visible chat or scene transcript. The result comes a week later in a text of hers or a one-on-one scene. Group prompts and reports withhold her private result, even with both possible fathers present.
- **The Dean.** With the player named, the office writes to them as a possible father, whether she ever told them or not, and calls the two in: the hearing of Phase 4C, which `src/named.ts` shows it through `asDean`. Not knowing is an honest answer there. Both agreeing to a test, or having given samples by themselves already, puts it off,
  with the letter, the three mornings and the week's wait as for any other. A result that clears the player, or bears out what they never flatly denied, comes in a last letter and ends it; one that proves a flat denial wrong calls the second hearing. Her boyfriend then answers for his alone, off screen, and goes one time in two.
- With only her boyfriend named, the two are heard without the player. Asked for the father, she names the player 25% of the time where she is close to them, 85% where she cannot stand them and else 50%. Nothing is decided then, and the Dean asks the player for a sample by letter. Giving none calls them in.
- Untested by week 35, she has it done on her own, and a semester's end settles whatever is left.
- One that is the player's then becomes theirs in every way, with what she has decided. Any other stays with the two. Who dates whom is the game's own to change.
- Where she has never given her boyfriend a chance of it, she knows that it is the player's and it is theirs from the start. Campus still says it is his. He knows better the day after he hears, and has it all over campus that it is the player's within three.

No model call is added, and one more field is asked for only in a scene or chat alone with one of the two while it is open.

## Part 3C · Nights with more than two

Where a man and a woman of the cast are both there and the scene kisses or more, the ledger call is asked two things besides (`src/partners.ts`): whether each character
of the player's own gender kissed or slept with the player themselves, and which man slept with which woman. Every yes and every pair comes with a line of the scene.

- **Milestones.** The game gives everybody in an act the player's milestones. `actWithReader` leaves out whoever only shared a partner. Left unclear, whoever could have been there for the
  other gender was, by their own profile; anybody else was there for the player.
- **Partner in crime.** Somebody of the player's gender who slept with the same partner in one scene. The report says so once, `editMilestones` puts it on the character's milestones panel, where it can be ticked and
  taken off by hand, and a scene or chat with them is told in one line. It stands beside *Slept together before*.
- **The panel.** Whoever is not attracted to the player's gender by their own profile shows no romance there, but for what is already ticked. Whether New Game has everybody attracted to the player makes no difference.
- **Whose child.** A shared line can count for both pairs when it explicitly describes the player and the other man participating together. Watching or being mentioned is insufficient. He counts at the player's odds, dating or not: without a condom, in full or at a quarter where he pulls out. Of two on one night either may be first. One nobody was dating (`fling`)
  is kept among the couples: campus names nobody, or takes her boyfriend for the father, until the player is told, a hearing says so or the player is named. He was there, so he knows from the start that it may be the player's, and holds nothing against them.
- A pregnancy keeps two names at most, the player and the first other man of that cycle. The player's own, for a female player, stays as it was.

## Part 4 · Life with a child

`src/kin.ts`. It is about whoever has the player's child or is having it. No model call is added.

- **Growing up.** What scenes and texts are told of the child follows its age: a newborn, one that laughs and grabs, one that crawls, walks, talks. A first smile, crawl, step and word each come on a day of their own.
  A Saturday in the week before has it happen in front of the player; otherwise she texts of it once. A Saturday within three days of a birthday is kept as one, and her asking for it says so.
- **Knowing the player.** From six months on the child lights up at the player, needs a while or is shy, by how often they have come out and how lately.
- **Photos** of it end with its first birthday, as they only know babies.
- **There for good, or not.** Any scene alone or chat with her can settle it, from the day the player knows (`vows`, `partings`). A promise holds until it is taken back or broken by leaving her without a word, and then only a new one mends it. She asks herself, once a semester at most: in the last days before
  the break where she is still on campus, with her first text from her new home, and otherwise as the semester begins.
- **Separate ways.** Only where the player has said that they will not be there and she has accepted it. What becomes of her is the model's pick among somebody new, her family and, before the birth or in its first six weeks and never
  against a promise, an adoption that she has to bring up herself. A couple breaks up with it. There are no more Saturdays, nobody hears of it as somebody left on her own, and it counts for nothing with the Dean.
  It is done once the half-day is over, so a reply written again takes it back; on campus it waits for the break. She writes once more for the child's first birthday.
- **Growing apart.** After five Saturdays asked for in vain, or three where the player has never come at all, somebody the player still writes to says that she is thinking of a life without them. Ten days later she goes, unless
  the player promises to be there or comes out, which until then they can on any Saturday. Whoever is left without a word gives up as in Part 2B, with all it costs, and has a life of her own after it too.

## Part 4B · Her family

`src/family.ts`. Whoever has the player's child, or is having it and has told them, may have a family with something to say about it. No model call is added.

- **What they are like** (`families`) is asked once, with a scene or chat that is read anyway, and from her backstory alone: nothing, warm, strict, broken or, rarely, furious, who they are in a sentence, and the one or two who speak for them. Most say nothing of a family and never hear of any of this. It is not asked where the father is in doubt.
- **They find out** some weeks after the player does. A warm family hears it from her: in three to five weeks where the player has promised to be there, and in one or two where not, as she is afraid and alone with it. Any other finds out in two to four, by what has really happened (`by`): she has the baby, moved out or was expelled, it has got around campus, it shows, or else something small gave her away. She texts of it once, with a dinner on the first free Saturday evening. A broken family wants nothing to do with it, so there is no dinner: she tells them herself, if any of them are left, and only says how it went.
- **The dinner** is on the calendar and takes the evening. The ones who speak for them have a name box and no picture. They want to know what the player means to do, how the two will be looked after and what she is to the player; each answer is judged good, weak or dodged as it is given. A warm family needs one good answer and a strict one all three, being rude takes one away, and somebody close to the player speaks up for them once.
- **Not coming.** Told so in the chat, she moves it to the Saturday after, once. Being ill moves it for free. Not turning up is held against the player.
- **A furious family** never meets the player. She texts that they come for her on a Saturday, at least three days off. That evening she turns them away if the player has promised to be there or the two are close, and they cut her off for good. Otherwise they take her home: her place on campus is gone and nobody can visit, but she can be texted. A promise within ten days has her walk out on them and live up the tram line, as whoever has moved out does; after that the two have gone separate ways.
- **What comes of it.** Won over, they are on the side of the two. Otherwise they want her home: somebody close to the player stays, and anybody else begins to think they are right, with ten days from her text about it for the player to promise to be there or come out on a Saturday, which counts as much, as in Part 4. Her family is never among the ways to part for somebody whose family is broken or has cut her off.

## Part 4C · Going home

`src/home.ts` and `src/HomePanel.tsx`. On the evening of the goodbyes that ends any semester, a player with a family of their own is asked where home is, in a window that comes up by itself once and stays behind a button among the landing's tools.

- **Who counts:** whoever has the player's child, or is having it and has told them, where the player has promised to be there, nothing is ending between them, and the two are a couple or she likes them at least well enough to be friendly. Two or more only where each of them has agreed to an open relationship.
- **The ending** is written then, by the one model call the mod makes itself: tonight's tram up the line, and one ordinary day three years on. The writer gets up to eight filtered memories per mother. It is kept on the save (`home`), with every other one written that evening, so only a pick that is new costs a call. A pick that no longer holds is not played. A call that fails leaves everything as it was and can be tried again.
- **"Go home"** on the game's own menu then plays it in place of the flight home. The picture, the last window and Continue are the game's, and a semester continued into knows nothing of it.

## Part 2B · Saturdays, and what leaving her costs

- **Asking.** On a Friday evening whoever the player has promised to be there for texts to ask for the day after, two of them at
  once if need be, whatever the game's own roll says. While she is pregnant it is for a check-up every fourth week, brought
  forward by up to two weeks to fall together with another's. The other weeks it is something small of her own.
- **Agreeing.** Nothing is settled before that text: until Friday evening she does not bring the next visit up, and puts it off if the
  player does. The player answers by text, morning or evening. The game's own bookkeeping of the evening's texts puts it on the
  calendar, and from then on it is a plan like any other, with her reminder and its button on the landing. Where
  both have agreed to come together, two of them share one plan. No answer makes no plan.
- **Going.** The scene is out of town: nobody from campus is run into. It takes its half of the day and no more: after a
  morning out the player goes home on the tram, to the evening's landing. An evening ends as any other does, and After Hours decides on
  a night over there as it does anywhere. Nothing said in it or texted during it becomes a plan with her, as with
  a graduate, and she cannot be met again before the next Saturday. A check-up is at Hartwell Hospital, which serves the towns out
  there and has a waiting room and an exam room of its own (its lore is told when it comes up, and its maternity ward only to a scene that is there), with a doctor in the narration as a professor is in class, the same one every time. Two at the same check-up know of
  each other where both agreed to it, and otherwise learn it in the waiting room, as does anybody the player brings along. Then the player goes in with one while the other waits outside, and the doctor has something to
  say about seeing the player twice. It does not end before both have been seen, and in the evening
  either may have the other and the player over to hers.
- **Staying away.** Standing her up is remembered as the game has it for any plan, and she texts to ask why. A
  Saturday she asked for and did not get counts as missed. After three in a row with no text from the player in three weeks she
  gives up: she says so by text, and a relationship ends with it.
  She still answers texts after that, but agrees to no visit, as none could take place. The same goes for anybody no Saturday is open for.
- **Leaving her on her own** is letting her go, never saying goodbye, or having her give up. Her friends hear within four days, and
  whoever knows on campus that the player is the father within a week. They remember it, and insist on a condom until they
  have had it out. The Dean remembers too: one bad answer at a hearing is enough.
- **A partner among them** texts to confront the player. What the player answers decides: the model plays whether they stay, and a breakup
  counts as any other does. An open relationship makes no difference to it.

No model call is added here either.
