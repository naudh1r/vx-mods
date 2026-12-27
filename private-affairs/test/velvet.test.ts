import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { playthroughRecord } from '@game/test/fixtures'
import { registerHooks, setHookRules } from '@game/src/renderer/mods/hooks'
import { currentProduct } from '@game/src/renderer/views/shopCatalog'
import { itemDefOf } from '@shared/shop'
import { expect, it } from 'vitest'
import { velvet } from '../src/velvet'
import { id } from '../src/mod'
import { shopCatalog } from '@game/src/renderer/views/shopCatalog'

it('offers 13 distinct retail packages on a single Velvet tab', () => {
  const catalog = shopCatalog([{ modId: id, vendor: velvet }])
  expect(catalog.shops.at(-1)?.name).toBe('Velvet')
  expect(catalog.shelves.get('mod:private-affairs')?.map(item => item.price))
    .toEqual([5, 10, 20, 35, 10, 6, 8, 4, 24, 12, 15, 35, 12])
})

it('keeps menstrual care packages across a save loaded with Velvet disabled', () => {
  let enabled = true
  setHookRules({ isOn: key => enabled && key === id, order: () => 0 })
  registerHooks(id, { shopVendor: velvet })
  const game = useGameStore.getState
  useGameStore.setState({ inventory: [], money: 100 })
  const keys = ['pads', 'tampons', 'liners', 'cup'].map(key => 'mod:' + id + ':' + key)
  for (const key of [...keys, keys[0]]) {
    expect(itemDefOf(key)).toBeUndefined()
    game().buyItem(key, currentProduct(key)!.price)
  }
  expect(game().money).toBe(52)
  const saved = JSON.stringify(game().toGameSave())
  enabled = false
  game().loadSave(JSON.parse(saved), playthroughRecord(), {})
  expect(keys.every(key => !currentProduct(key))).toBe(true)
  enabled = true
  expect(keys.map(key => game().inventory.find(line => line.itemId === key)?.count)).toEqual([2, 1, 1, 1])
  expect(keys.map(key => currentProduct(key)?.name)).toEqual(['Menstrual Pads', 'Tampons', 'Pantyliners', 'Menstrual Cup'])
})
