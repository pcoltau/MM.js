# MM.js
HTML5 (canvas) port of my old game Mortar Mayhem

### "Let's play MORTAR MAYHEM" on Youtube:

[![Let's play Mortar Mayhem](https://img.youtube.com/vi/h9IVVsUcF0c/0.jpg)](https://www.youtube.com/watch?v=h9IVVsUcF0c)


# Progress

The port includes combat, round and overall statistics, and the between-round shop.
Each player starts with an unlimited Mortar, five Large Mortar rounds, one Missile and no equipment.
The shop opens after each round except the last. Unspent money, ammunition, remaining armour,
magnetic shields and unused parachutes carry over. Each new round restores tank power and selects the Mortar.

## Options

Choose Options from the main menu. Up and Down select a setting, Left and Right change it, Enter applies changes and Esc cancels. Changes are saved in this browser when local storage is available. As in the original, changing the first-round order does not overwrite the configured first-round flag.

The default playfield is 640×480. To change resolution, press Y to preview the new size and Y again within ten seconds to keep it. N or a preview timeout restores the old resolution while keeping other changes.

## Pause and controls

While aiming, press Esc to open Pause. Use Up and Down to select an action and Enter to confirm.
Continue or Esc resumes aiming. Controls shows nine rows at a time. Scroll with Up and Down and press Esc to return to the field.
Mass kill ends the round by destroying all remaining tanks. End game returns to the main menu without awards.

## Between rounds

Press Space on the statistics screen to switch views. Esc opens the shop or shows awards and fireworks after the final round. Press Space to return from awards to the main menu.

| Shop key | Action |
| --- | --- |
| Left / Right | Choose the shop or inventory |
| Up / Down | Select an entry |
| Page Up / Page Down | Move one page |
| Home / End | Jump to the first or last entry |
| Enter | Buy a pack or sell one unit |
| Space | Switch players, wrapping back to the first |
| Esc | Ask whether everyone is finished |
| Y / N | Start the next round or keep shopping |

Grey items cost more than your balance. A magnetic shield requires armour.
If you sell your armour, replace it or sell the shield before leaving your turn.
Repair kits restore half the missing armour, rounded down.
During combat, use Tab to choose a purchased weapon, Enter to select it and Space to fire.

# How to Play

Clone this repository:

    git clone git@github.com:pcoltau/MM.js.git
    cd MM.js
    
Start a simple web server in the current directory.

## Python

    python -m http.server 8000

Open the local website in a browser:

    http://localhost:8000/

## Node (npx)

    npx serve .

Open the local website in a browser (usually):

    http://localhost:3000/

## Testing

Run `node --test` from the repository root with Node.js 22 or later. No package installation is needed.
To try the shop in isolation, open [the shop preview](tests/shop.html) through the same local server.
It starts with two sample players and resets on reload.
