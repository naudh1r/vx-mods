import type { ShopVendor } from '@vx/modkit/renderer'

export const velvet = {
  name: 'Velvet',
  blurb: 'Personal care and intimate accessories, delivered in plain packaging.',
  tagline: 'Discreet delivery',
  items: [
    { id: 'classic', name: 'Classic Condoms', emoji: '📦', price: 5,
      description: 'Three individually wrapped condoms in a pocket-sized plum box.' },
    { id: 'premium', name: 'Premium Condoms', emoji: '🎁', price: 10,
      description: 'A trio of ultra-thin condoms in a reusable travel tin.' },
    { id: 'pills', name: 'Birth Control Pills', emoji: '💊', price: 20,
      description: 'A 28-day pack with a calendar sleeve and weekday stickers.' },
    { id: 'emergency', name: 'Emergency Contraception', emoji: '🩹', price: 35,
      description: 'One sealed dose with a patient information leaflet.' },
    { id: 'test', name: 'Pregnancy Test Kit', emoji: '🧪', price: 10,
      description: 'A single home test with a capped tip and an illustrated guide.' },
    { id: 'lubricant', name: 'Water-Based Lubricant', emoji: '🧴', price: 12,
      description: 'A fragrance-free gel in a 75 ml bottle with a locking pump.' },
    { id: 'oil', name: 'Massage Oil', emoji: '🪷', price: 15,
      description: 'A light blend of almond and jojoba oils with a hint of jasmine.' },
    { id: 'vibrator', name: 'Vibrator', emoji: '〰️', price: 35,
      description: 'A rechargeable personal massager with a soft silicone finish and travel pouch.' },
    { id: 'blindfold', name: 'Satin Blindfold', emoji: '🎀', price: 12,
      description: 'Double-layered rose satin with a padded lining and adjustable band.' }
  ]
} satisfies ShopVendor
