import type { InventoryRow } from './inventory.js'

export const demoRows: InventoryRow[] = [
  { source: 'Store', barcodeId: 'DEMO-001', productName: 'Classic', category: 'Yarn', subcategory: 'Wool', article: 'Classic', shade: 'Red', variant: '4 ply', unit: 'balls', packSize: '50g', quantity: 42, hookStock: 42, loftIndividualStock: 18, loftPackStock: 0, godownStock: 60, issues: [] },
  { source: 'Store', barcodeId: 'DEMO-002', productName: 'Everyday', category: 'Yarn', subcategory: 'Cotton', article: 'Everyday', shade: 'Blue', variant: '2 ply', unit: 'balls', packSize: '100g', quantity: 12, hookStock: 12, loftIndividualStock: 7, loftPackStock: 0, godownStock: 0, issues: [] },
  { source: 'Store', barcodeId: 'DEMO-003', productName: 'Woodland', category: 'Accessories', subcategory: 'Buttons', article: 'Woodland', shade: 'Natural', variant: 'Round', unit: 'pieces', packSize: '20', quantity: 86, hookStock: 86, loftIndividualStock: 0, loftPackStock: 0, godownStock: 0, issues: [] },
  { source: 'Store', barcodeId: 'DEMO-004', productName: 'Loose demo', category: 'Yarn', subcategory: 'Cotton', article: 'Loose demo', shade: 'Blue', variant: '2 ply', unit: 'loose balls', packSize: '1', quantity: 7, hookStock: 7, loftIndividualStock: 0, loftPackStock: 0, godownStock: 0, issues: [] },
  { source: 'Store', barcodeId: 'DEMO-005', productName: 'Loose demo 2', category: 'Yarn', subcategory: 'Cotton', article: 'Loose demo 2', shade: 'Green', variant: '2 ply', unit: 'loose balls', packSize: '1', quantity: 3, hookStock: 3, loftIndividualStock: 0, loftPackStock: 0, godownStock: 0, issues: [] },
]
