# MM.js fidelity review

The target is the supplied Mortar Mayhem Pascal game, including approved quirks. The review covers all 18 supplied Pascal files, automated tests, browser checks and an external copy of the original DOS game. Options, Pause and MenuCols are missing from the source tree. Runtime observations below supplement those gaps.

## DOSBox reference run

Mortar Mayhem v1.0, DOSBox 0.74-3, 30000 cycles, frameskip 0. The external mortar.exe SHA-256 was `C18D84F56F5DA0337E17421DEA83A6131821616B6E33222DD5555DB9061748AA`. Run a disposable copy with its own Gfx directory, SVGA driver, configuration and catalogues. Options writes to mortar.cfg. The executable and original download were left unchanged.

### Observed with stock catalogues

- **Startup and menu.** The default playfield was 640x480. Setup opened with 4 players, 15 rounds and Survival. Escape from setup returned to the menu. About showed the v1.0 credits and Turbo Pascal quotation. Space dismissed it. Escape at the main menu terminated the game under DOSBox with `-exit`. The Quit check below captured the farewell with the DOS shell left open.
- **Options.** Gameplay defaults were Losers first, Random first round, Rich, wind Off, Tank color tracers, Fast shot On, 1.2 sec. comment delay and pass turn On. Land generator showed 35 segments and Hilly. Audio/Video showed sound On, fading On and 640x480. Enter applied changes. The test used Wealth, wind On and fading Off. The first-round selector displayed By Playernumber after Right, yet the saved FStartOrder was still true. Repeating the change in the separate fixture and reopening Options showed Random again. Preserve this behaviour as approved below.
- **Setup persistence.** After a completed two-player, three-round match, setup reopened at 2 and 3. The file still contained 4 and 15. Typing a, hyphen, b, period and 1 produced `ab.1`. Extended DOS letters were not exercised.
- **HUD and controls.** Round 1 showed 500/1000 power and 45 degrees. Combining coarse and fine increases produced 526 and 50 degrees. Tab showed Mortar 99, Large Mortar 5 and Missile 1 with description and image. Page Up from Mortar selected a purchased GM x-1 with three rounds and a guidance bar. P passed the turn.
- **Pause.** Escape opened Continue, Mass kill, Controls and End game. Controls scrolled from power and angle keys through Home, End, Pg Up/Down, Tab, Space, P and Esc. Escape returned directly to the field. Mass kill removed live tanks and advanced to statistics. Up from Continue wrapped to End game. Selecting it returned to the menu without awards.
- **Scoring and transitions.** A self-kill with Wealth yielded -1 frag, one miss, zero credited damage and 8000 for the shooter. The survivor earned one point and 12000. Space switched to damage statistics. Escape opened the shop with the loser first. The same wind bar was visible across the first round boundary. A two-way Mass kill tie gave each player rank 1, zero points and 10000.
- **Final round.** Escape skipped the shop and opened The Winner, Mayhem, Assassin and Sniper panels over a dark background with sparks. The one-point winner was shown as '1 points'. Both players shared Mayhem at zero damage and Sniper at 0%. The zero-frag player beat the player with -1 for Assassin. Escape returned to the menu.

### Transaction evidence from normal play

| Test | Result in DOSBox |
| --- | --- |
| Overflow | Start with 48000 and five Large Mortar rounds. After 31 packs the count was 98. Pack 32 displayed FilledMsg with 1500 still visible. Return left zero balance and 98 rounds. Both description panels changed to Unknown. |
| Shifted refund | With a Missile next, four Large Mortar sales raised 12000 to 13000. The last round still showed 250 but raised the balance to 13400. Selling the remaining Missile yielded another 400. |
| Repair | A Titanium kit raised 865 to 1432 for 2333. In a separate match repeated repairs reached 1999/2000. One more kit reduced 11337 to 9004 and left durability at 1999. |
| Validation | Selecting repair without armour displayed the armour requirement. An unaffordable shield left the shop active without a warning. Escape showed the all-players confirmation. N cancelled and Y started the next round. |

### Controlled boundary test

In a second disposable copy only, set Heavy Armour capacity in ITEM.ETX to 1135 instead of 1000. The value came from the stock Titanium run below. The executable was byte-identical. Use three players, four rounds, Wealth, wind off, player-number first order and fading off.

1. Enter a, b and c. Mass kill in round one gave each 8000, zero points and rank 1 in c, b, a order on both lists. The shop began with a.
2. Buy Heavy Armour for a. In round two use the standard Mortar at zero power and 89 degrees, without a shield. Pass twice to return to a. Armour showed zero and Home restored the power setting to 1000, demonstrating no excess damage.
3. Mass kill and enter the shop. Heavy Armour was still listed at 0/1135 with resale value zero. A shield cost 5000 and reduced the balance from 12000 to 7000. A kit then restored 567/1135 and left 5667.

This verifies tier retention, shield eligibility and repair at zero durability. It does not independently verify clearing an already active shield on exact depletion. That part still rests on COMBAT.PAS and the JavaScript regression test.

### Additional observations for discussion

- With stock Titanium, one parachute, wind enabled and the same zero-power shot, the tank fell and retained the parachute. Armour went from 2000 to 865. That is consistent with 1100 direct damage and 35 fall damage. The JavaScript survival check would deploy the parachute for that impact. The observation does not establish which memory value the original read.
- In the controlled test with a magnetic shield already on, zero wind, power zero and 89 degrees, the projectile remained above the tank across repeated observations and Escape did not open Pause. DOSBox was restarted. This suggests a stalled shot. An infinite loop has not been established.
- No changes to the port were made for these cases. Review them before deciding how to reproduce them.

### Limits of the comparison

The remaining sections record source comparisons unless explicitly confirmed above. The DOSBox title reported 30000 cycles, which does not establish exact DOS timings. The screenshots verified screen contents and order. They do not measure key repeat, frame durations, VGA colour conversion, sound or per-step guidance. The weapon smoke tests below run in JavaScript only.

## Combat corrections and comparison run

The original v1.0 executable above ran in DOSBox with stock catalogues, two players, Survival, Wealth, no wind, sound on, FastShot off and fading off. The browser used the same temporary configuration. The repository defaults are unchanged.

1. Buy GM x-5 and select it with Page Up in round two. Set power to 400 and aim vertically. Both games displayed 90 R, three rounds and a full guidance bar before launch.
2. Fire and tap Left once early in the ascent. Both shots curved left and left the shooter alive. From the visible tracer and crater, the horizontal offset was roughly 33 pixels in DOSBox and 36 in the browser. The terrain, screen sizes and precise keypress times differed.
3. Pass the other player's turn and fire again without steering. Both shots returned to the shooter and ended the round. Both results showed two shots, 100% misses, -1 frag and 8000 income for the shooter, with one point and 12000 for the survivor. Overall balances differed because DOSBox used Mass kill to finish round one and the browser used a self-hit.

### What the tests establish

- [Projectile tests](tests/gameFCannon.test.js) check both steering directions, the sequential velocity updates, 2000 unsteered steps of fuel, active missile count, rolling, explosion radii, leap coordinates, launch and bounce delays, and MIRV results with different frame sizes. The approximate offset test uses a representative 100 ms tap on flat ground. The precise DOSBox tap time was not captured.
- [Round tests](tests/gameRounds.test.js) check the ready arrow, angle wrapping, exact vertical aim and wind across players and rounds. Wind advances on wrapping past the last player, including the final shot, following Fcannon.pas ChangePlayer.
- The delays model Pascal Delay calls. A single browser frame may contain several movements or rings. DOSBox CPU overhead, keyboard repeat, speaker timing and individual frame durations were not measured. The original Small Roller also resolved in DOSBox, but the exact 10 ms interval comes from source.
- Pascal indexes ExpCol from 1 through 20. When a large blast would request index zero, the port uses the first colour. The actual out-of-range colour in DOS is unknown. The unresolved shield stall and parachute decision above remain unchanged.

## Setup, round transitions and scoring comparison

DOSBox and the browser used the same temporary configuration with four players, three rounds, player-number first order, Losers first, Rich, Survival, wind off and fading on. The stock catalogues and executable were unchanged. In setup, reduce players and rounds by one each.

| Check | Result |
| --- | --- |
| Names and setup | The hyphen in a-1. was ignored in both programs. After completing a match, setup reopened with three players and two rounds. Increasing all three settings, cancelling with Escape and reopening restored the accepted settings. Names start empty. |
| Round one | The first two players each fired a zero-power Mortar at 89 degrees and eliminated themselves. Both programs ranked the third player first with 2 points and 6000, the second with 1 and 4000, the first with 0 and 3000. Each self-hit counted as a miss and -1 frag. |
| Shop and next field | Space selected the damage view and Escape continued. The frame faded in before the player details. The first eliminated player shopped first, spent 1500 on three Large Mortar rounds, and opened round two with Mortar selected, power 500 and angle 45. |
| Round two | DOSBox Mass kill produced three rank-1 players with zero new points and 4000 each. Overall balances in finishing order were 10000, 8000, 5500. The automated test reproduces those inputs. Before Pause was implemented, the browser run repeated the two self-hits and finished with balances of 12000, 8000, 4500. |

### Implemented and tested

- [Setup tests](tests/gameSetup.test.js) cover all three setting limits, cancellation, session memory, the 18-character cap and DOS code page 850 name characters. Danish input was tested in the controller. Rendering of those glyphs was not verified in DOSBox.
- [Round tests](tests/gameRounds.test.js) cover first-round shuffling after placement, the bottom-edge offsets in GAME.PAS, and delaying shop details and the round sign until fade-in completes. Main screen input is blocked during transitions. The final statistics screen now remains visible during fade-out.
- [Statistics tests](tests/gameShowStats.test.js) cover the DOSBox Survival results, all six win conditions, tied point awards and all four economy factors. The scoring formulas already matched the observed Survival payouts. SHOWSTAT.PAS DrawSecStats animates one bar at a time from zero through its final length, one millisecond per step, round before overall. The first display now follows that order and defers queued navigation until complete. Later visits show the completed bars immediately.

### Approved exception for negative frags

In a separate DOSBox match, choose three players, two rounds and Most Frags. Have the first two players eliminate themselves as above. The original displayed a blank name, an invalid name and 27759 shots in the round table. This is one observation, not a reproducible numeric target. SHOWSTAT.PAS SortLists compares negative scores against zero-filled slots without an explicit upper bound. This may explain the corrupted rows. Preserve signed frag counts, including negative leaders, and sort only real player records. Never reproduce out-of-bounds access. The existing bounded JavaScript sort already does this. [Statistics tests](tests/gameShowStats.test.js) check that two self-hits leave all three names, shot counts, signed totals, ranks and payouts intact. The separate secondary tie question remains open.

### Options and video modes

PROGRAM.PAS calls ShowOptions for menu choice 2. The Options unit is absent. [options.js](options.js) follows the supplied executable, readme section 2.4, PROGRAM.PAS CheckParam and the fields read and written in READFILE.PAS. [Regression tests](tests/options.test.js) exercise all thirteen settings, storage, video confirmation and the main menu transition.

- **DOSBox.** With the stock configuration, Left from Losers first wrapped to By Playernumber. The first-round row became grey, showed By Playernumber and was skipped on Down. Random forced the grey row to Random. Returning to Losers first re-enabled the row. Down from Video Resolution wrapped to Start order. Enter returned to the menu with Options selected.
- **Saved values.** One run produced StartOrder 4, Economy 1 (Poor), NoWind false, both tracer flags false, FastShot false, CommentDelay 0, PBut true, LandComplex 40, LandSmooth 16 (Dunes), SoundOn false and Fading false. A second run confirmed Normal, Gray tracers, 100 ms delay, 5 segments and Alpine (4). Rejecting a resolution change retained these other edits.
- **Resolution.** Codes 2, 3, 4 and 6 select 640×480, 800×600, 1024×768 and 1280×1024. In DOSBox the unconfirmed 800×600 preview returned to 640×480. Confirming saved Resolution=3, but the 800×600 display was garbled in this DOSBox session. The second prompt follows the executable text and the ten-second limit follows the readme. The browser requires a fresh Y press for each prompt and checks the ten-second deadline on input as well as on animation frames. The port resizes the canvas and scales it down to fit the window. It does not emulate DOS driver failures.
- **Browser.** Checked stock labels, skipped rows, Escape cancellation, both confirmation prompts, keeping 800×600 across reload and automatic rollback after previewing 640×480. After confirming 640×480, the next match showed wind, P did not pass the turn, and Mass kill paid 10000 each in a two-player Wealth tie. The higher modes have automated dimension checks only.
- **Persistence.** The supplied mortar.cfg sets initial values. Enter stores Options in localStorage under mortarmayhem.options.v1 for this browser origin. If storage is blocked, changes last for the current page. The port leaves the supplied files untouched.

### Pause and Controls

GAME.PAS StartGame calls ShowPause on Escape during aiming. The Pause unit is missing. [gamePause.js](gamePause.js) uses the supplied executable, its embedded labels and readme sections 2.3.3.1 and 2.3.3.3. The controls retain “previus” and “Weaponslist”. The disabled P label comes from the executable strings and is covered by a test. It was not checked live with PBut enabled.

- DOSBox showed Continue selected. Up wrapped to End game and Down wrapped back. Enter confirmed a choice. Space did not select Continue. Escape from Pause or Controls resumed the field. The nine-row Controls view scrolled by one row with Up and Down. Page Down, End, Enter and Space had no effect in the list. The browser also accepts keypad 8 and 2 for navigation.
- In both DOSBox and the browser, use three players a, b and c, three rounds, Survival, Rich, fixed initial order and Losers first. Mass kill in round one destroyed tanks in sequence. Both tables showed c, b, a tied at rank 1 with zero points, zero shots and 4000 each. Buy Light Armour for a and repeat Mass kill. Both shops showed a with 6500 and Light Armour at 200/200 worth 750. In round three, Up then Enter in Pause returned directly to the menu.
- In a separate DOSBox run a eliminated itself first. Mass kill then left c and b tied at rank 1 with one point and 5000 each. Player a remained third with -1 frag and 3000. [Round tests](tests/gameRounds.test.js) check both sequences, controls scrolling, resuming, early exit and restart.
- The browser uses its existing combat particles at 4 ms per step. DOSBox confirmed sequential destruction. Exact animation duration, sound and pixel placement across the two resolutions remain approximate.

### Endgame awards and fireworks

Retested the supplied executable in DOSBox and played the same one-round Survival match in the browser with fixed initial order. Player a fired a zero-power Mortar at 89 degrees, finishing with -1 frag. Escape from statistics skipped the shop in both games. Player b won with “1 points” and took Assassin with zero frags. Mayhem (zero damage) and Sniper (0%) listed a then b. Moving sparks appeared around the panels. Space returned to the main menu in both runs.

[gameEndStats.js](gameEndStats.js) follows GAME.PAS and ENDSTATS.PAS. Apply start order before collecting tied leaders from overall totals. Compare hit percentages before rounding and count zero shots as 0%. [Award tests](tests/gameEndStats.test.js) cover the DOSBox result, negative leaders, rounding and panel geometry. [Round tests](tests/gameRounds.test.js) cover fades, dismissal and restart.

StartFireWorks uses 15 launches of eight sparks, four pixel patterns and seven colour ramps. The browser accumulates 5 ms simulation steps and draws the latest result each frame. It processes at most 100 ms per frame so a suspended tab resumes without replaying the entire pause. Tests check launch, burst, fade, relaunch and panel exclusion. The visual comparison used 640×480 in DOSBox and 800×600 in the browser. Random sequences, frame timing and VGA colour conversion can differ. Individual trajectories were not matched frame by frame.

## Approved original behaviours

Preserve the following cases. Changing any of them requires a new decision. Source paths below are relative to [original-source](original-source/).

| Pascal evidence | Required result | Regression coverage |
| --- | --- | --- |
| DOSBox Options, READFILE.PAS 227 and 354, GAME.PAS 140 | Editing 1.Round start order affects the displayed choice only. Applying Options leaves FStartOrder unchanged, even with StartOrder 4. Round one still uses the configured FRoundRandom flag. | options.test.js |
| PURCHASE.PAS 489-495, 521-532, 581-587 | An affordable pack reaching 100 or more shows FilledMsg. After dismissal the purchase sound plays and the full cost is debited once. Ammo stays unchanged. Exactly 99 fits. A tenth parachute still costs nothing. | gameShop.test.js and gameShopTransactions.test.js |
| PURCHASE.PAS 594-610 | Sell the last round, shift the weapon slots, then price the slot. A Large Mortar followed by a Missile refunds 400 instead of the displayed 250. Removing the final slot uses its own old price. | gameShopTransactions.test.js |
| PURCHASE.PAS 564-573 | At 199/200 light armour a kit costs 500 and restores zero. Full armour and absent armour remain free of charge. | gameShopTransactions.test.js |
| COMBAT.PAS 199-213 and PURCHASE.PAS 394, 551, 564-573, 791 | Damage exactly equal to remaining armour clears the shield and leaves the tier at zero durability. The player can buy another shield or repair the armour. Excess damage clears the tier. | gameEndShot.test.js and gameShopTransactions.test.js |

## Whole-game findings

### Main menu and Quit

In DOSBox 0.74-3, selecting Quit with Up and Enter and pressing Escape with Options highlighted both returned to DOS without confirmation. MENU.PAS selects choice 4 on Escape. PROGRAM.PAS calls FadeOut(1), closes graphics and prints these lines in gray at the upper left on black.

```text
Thank you for playing Mortar Mayhem v1.0
Official website: http://mortar.address.com
```

MM.js uses the 192 ms fade from IMG_FADE.PAS when enabled. This duration comes from the source, without a wall-clock measurement in DOSBox. The browser approximates the DOS font with monospace text scaled to the current canvas. After a blank line, a dim restart hint replaces the shell prompt. The game stops its ticker and closes audio. A fresh key restarts at Start Game with applied options intact. The player can close the tab manually.

Browser verification covered both exit paths, Enter and Space restarts, and reopening Options to confirm Fading screens stayed Off. tests/quit.test.js checks fade timing, the final frame, audio shutdown, held keys and repeated restarts.

### Gameplay differences

| Source and port | Comparison |
| --- | --- |
| GAMESET.PAS and gameSetupSettingsDialog.js | Both allow 2-8 players, 1-99 rounds and six scoring modes. Accepted values now persist until the session ends. Escape discards unaccepted changes. |
| GAMESET.PAS 60-68 and gameSetupPlayerNamesDialog.js | Both require 1-18 characters. The port now accepts the six Danish letters alongside ASCII letters, digits, space and period. Hyphens are excluded. |
| GAME.PAS SetNewRound and SetupGame, game.js onShow | Power 500, maximum 1000, 45 degrees and starter weapons correspond. Both now initialize wind once per match and preserve it across rounds. Both assign positions before shuffling. On the bottom terrain limit the tank sits one pixel above LandTop initially and two pixels above it in later rounds. |
| DRAWING.PAS GenerateLand and BlinkArrow, gameGraphics.js and game.js | Terrain uses the same complexity and smoothing parameters. Both use integer half of GetMaxY for the initial random range. The ready arrow now follows 50 ms hidden and 100 ms visible. |
| GAME.PAS input loop and game.js | Coarse angle and power steps are 4 degrees and 25 units. Fine steps use keypad or Shift in the browser. Pascal reads digit characters. The port now applies adjustments in whole degrees before wrapping, avoiding drift at 0, 90 and 180 degrees. |
| Fcannon.pas 26-55, 110-150 and gameFCannon.js | Both consume one input at a time. The game ignores standalone modifier and lock events because DOS ReadKey does not return them. Held Shift still enables fine adjustments. Left and Right use 0.01 radians per level and 0.5 fuel per event. Passive drain is 0.025 per step. The port displays rounded fuel on selection and in flight. |
| Fcannon.pas 150, 199, 299, 430-488 and gameFCannon.js | Launch speed, gravity, wind acceleration and nitro threshold correspond. Pascal delays 1-2 ms per moving projectile depending on active count and FastShot, 1 ms during explosion and 10 ms rolling. The port applies those delays per projectile and carries spare time across impacts. Leap starts retain fractional coordinates and sample independent angles in hundredths of a radian. |
| GLOBAL.PAS MakeSound, GAME.PAS, Fcannon.pas and gameSound.js | The browser synthesizes square-wave clicks. Launch and boundary bounce now include 200 Hz for 5 ms and 250 Hz for 2 ms respectively when sound is enabled. Cannon adjustment and random explosion sounds remain missing. |

### Data, display and scoring

| Reference | Result |
| --- | --- |
| READFILE.PAS, PROGRAM.PAS and readfile.js | WEP, ITEM and TYPE files and mortar.cfg matched byte for byte at review time. Resolution=2 now selects 640x480 in both games. See Options above for browser storage and video modes. |
| Spcx_new.pas, COLORS.PAS, colors.js and assets.js | All 33 PCX files have PNG counterparts with matching dimensions. All 256 raw menu RGB entries match. Game palette indices 2 and 12 use blue and red intensities of 130 in JavaScript versus 102 in game.pal before VGA conversion. Pixel contents and font rasterization remain unverified. |
| IMG_FADE.PAS, main.js and game.js | Main and shop fades use the original delay totals of 192 ms out and 252 ms in. The browser uses a black overlay and frame-based scheduling. The round sign appears after fade-in. |
| COMBAT.PAS CalcTankDam, GLOBAL.PAS CalcHeadShot, Fcannon.pas DecDamFromShot and gameEndShot.js | Squared distance below 8 triggers 1000 plus ten times weapon damage. Splash uses the same radius formula and self damage is excluded from scoring. The active comment phrases in COMMENTS.PAS occur in the port. Random distributions and all threshold combinations remain unverified. |
| SHOWSTAT.PAS 218-375 and gameShowStats.js | The six score formulas, income table, kill and headshot bonuses, economy multipliers and Space/Escape navigation correspond. Secondary tie insertion and rounding need further checks below. |

## Shop and round transitions

| Reference in original-source/ | Behaviour checked |
| --- | --- |
| GAME.PAS lines 55-115 and 185-195 | Starting equipment, round reset, shop between rounds and no shopping after the last round. |
| SHOWSTAT.PAS lines 218-298 and 347-375 | New entries precede exact ties. Survival uses overall points for the secondary score. Random order swaps players in the existing list once per player. With two players the swaps cancel. |
| PURCHASE.PAS lines 14-384 and 638-799, PUR_MSG.PAS | Frame, panel placement, transfer arrows, 19 sale rows, 17 inventory rows, descriptions, navigation and prompts. Insufficient funds, a duplicate shield, full armour repair and selling the permanent mortar fail silently. |
| IMG_FADE.PAS and GAME.PAS | With fading enabled, the shop transitions use 64 steps of 3 ms out and 63 steps of 4 ms in. The browser uses a black overlay in place of VGA palette changes. |
| COMBAT.PAS lines 70-153 and 199-213 | Fall and particle steps use 4 ms. Landing keeps the rounded last fall position. Exact armour depletion removes the shield but leaves the armour tier, which still permits repair and shield purchases. |

## Open checks

- COMBAT.PAS around line 120 reads armour through an index whose value is unclear. The observed parachute discrepancy needs repeat trials with different armour and player positions. Also compare crater edges and halfway rounding before changing terrain or position calculations.
- Check multi-player secondary-score insertion in SHOWSTAT.PAS lines 281-298 with equal points but different secondary scores. The observed three-way tie had identical secondary scores. The Pascal loop can stop after a single secondary comparison.
- Compare keyboard repeat, exact palette fades and sound against a running original. Browser frame scheduling and font rendering can differ.

## Verification

Run `node --test` for transactions, keyboard handling, simulated rounds and combat. The round tests use flat terrain and stub graphics. For a visual check serve the repository over HTTP and open [the shop preview](tests/shop.html). Check the initial selection, press Space to switch to Orion, press Enter to attempt an unaffordable purchase, then End and Enter for the armour warning. Escape dismisses the warning and a second Escape opens the exit prompt.

[Automated fidelity checks](tests/fidelity.test.js) compare encoded catalogues and image dimensions and fire all 40 weapons at power 325 on flat terrain with deterministic randomness. These check completion, finite impact coordinates and projectile and leap counts. They do not compare full trajectories with DOS.

A browser check used the preview with 99 Large Mortar rounds and 199/200 light armour. The balance stayed at 12500 during the warning, fell to 11000 on dismissal and to 10500 after repair. Neither quantity changed.
