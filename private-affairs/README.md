# Private Affairs

By naudh1r. Local shopping prototype for Venus University 0.9.4.

Requires a game build exposing the renderer hook `shopVendor`. The stock
0.7.0 kit lacks that hook. The prototype uses the unreleased BunnyShop
extension based on official core 99623dd2.

Install the packed ZIP in Mods and enable Private Affairs. In BunnyShop,
choose Velvet, press Buy and confirm. Each purchase adds one package to
My stuff. The store has nine products. Items are personal and cannot be
given as gifts. Turning the mod off hides the tab and owned items. Enabling
it again restores access to the saved quantities.

There are no item actions, contraception effects, pregnancy rolls or AI
requests in this prototype. The icons use the game's emoji rendering.

## Local checks

Build the modified kit following the repository README. From vx-mods run
`node .github/test-mods.mjs path/to/build private-affairs` in a test checkout.
From this folder run the kit's `bin/vxmod.mjs pack` with Node, then use
`check` on the resulting ZIP. Version 0.0.0 marks a local development package.
