import type { InventoryRow } from './inventory.js'

export const demoRows: InventoryRow[] = [
  { source: 'Store', category: 'Yarn', subcategory: 'Wool', article: 'Classic', shade: 'Red', variant: '4 ply', unit: 'balls', packSize: '50g', quantity: 42 },
  { source: 'Loft', category: 'Yarn', subcategory: 'Wool', article: 'Classic', shade: 'Red', variant: '4 ply', unit: 'balls', packSize: '50g', quantity: 18 },
  { source: 'Godown', category: 'Yarn', subcategory: 'Wool', article: 'Classic', shade: 'Red', variant: '4 ply', unit: 'balls', packSize: '50g', quantity: 60 },
  { source: 'Store', category: 'Yarn', subcategory: 'Cotton', article: 'Everyday', shade: 'Blue', variant: '2 ply', unit: 'balls', packSize: '100g', quantity: 12 },
  { source: 'Loft', category: 'Yarn', subcategory: 'Cotton', article: 'Everyday', shade: 'Blue', variant: '2 ply', unit: 'loose balls', packSize: '1', quantity: 7 },
  { source: 'Godown', category: 'Accessories', subcategory: 'Buttons', article: 'Woodland', shade: 'Natural', variant: 'Round', unit: 'pieces', packSize: '20', quantity: 86 },
]
