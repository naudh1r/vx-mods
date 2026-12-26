import { expect, it } from 'vitest'
import { velvet } from '../src/velvet'
import { id } from '../src/mod'
import { shopCatalog } from '@game/src/renderer/views/shopCatalog'

it('offers nine distinct retail packages on a single Velvet tab', () => {
  const catalog = shopCatalog([{ modId: id, vendor: velvet }])
  expect(catalog.shops.at(-1)?.name).toBe('Velvet')
  expect(catalog.shelves.get('mod:private-affairs')?.map(item => item.price))
    .toEqual([5, 10, 20, 35, 10, 12, 15, 35, 12])
})
