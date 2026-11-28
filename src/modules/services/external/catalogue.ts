import type { CatalogueItem, FormField } from './api';

// Display catalogue for United Shine. Database identifiers are resolved only
// when an enquiry is sent; these codes are never submitted as database IDs.
export const SERVICE_TYPES: CatalogueItem[] = [
  { id: 'CLEANING', code: 'CLEANING', name: 'Cleaning' },
  { id: 'RESTORATION', code: 'RESTORATION', name: 'Restoration' },
];
export const CATEGORIES: Record<string, CatalogueItem[]> = {
  CLEANING: [
    { id: 'SPORTS_SHOE', code: 'SPORTS_SHOE', name: 'Sports Shoe', shortDescription: 'Everyday trainers, refreshed' },
    { id: 'LEATHER_SHOE', code: 'LEATHER_SHOE', name: 'Leather Shoe', shortDescription: 'Care for leather favourites' },
    { id: 'BAG_AND_BACKPACK', code: 'BAG_AND_BACKPACK', name: 'Bag & Backpack', shortDescription: 'Restore bags and backpacks' },
    { id: 'JACKET', code: 'JACKET', name: 'Jacket', shortDescription: 'Gentle garment care' },
    { id: 'SOFA', code: 'SOFA', name: 'Sofa', shortDescription: 'Refresh your living space' },
    { id: 'HELMET', code: 'HELMET', name: 'Helmet', shortDescription: 'A careful clean, inside and out' },
    { id: 'TROLLEY_BAG', code: 'TROLLEY_BAG', name: 'Trolley Bag', shortDescription: 'Ready for your next trip' },
    { id: 'TOYS', code: 'TOYS', name: 'Toys', shortDescription: 'A thoughtful clean for toys' },
  ],
  RESTORATION: [
    { id: 'LEATHER_SHOE', code: 'LEATHER_SHOE', name: 'Leather Shoe', shortDescription: 'Bring leather shoes back to life' },
    { id: 'LEATHER_BAG', code: 'LEATHER_BAG', name: 'Leather Bag', shortDescription: 'Restore colour, finish and feel' },
    { id: 'LEATHER_ACCESSORIES', code: 'LEATHER_ACCESSORIES', name: 'Leather Accessories', shortDescription: 'Care for the pieces you love' },
    { id: 'LEATHER_JACKET', code: 'LEATHER_JACKET', name: 'Leather Jacket', shortDescription: 'Refresh and condition leather' },
    { id: 'LEATHER_SOFA', code: 'LEATHER_SOFA', name: 'Leather Sofa', shortDescription: 'Renew a well-loved seat' },
  ],
};
const option = (code: string) => ({ code, label: code.toLowerCase().split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') });
export function localFields(type: string, category: string): FormField[] {
  const treatment = type === 'CLEANING' ? ['DEEP_CLEANING', 'STAIN_REMOVAL', 'ODOUR_REMOVAL'] : ['COLOUR_RESTORATION', 'REPAIR', 'CONDITIONING'];
  const detail = category.includes('SOFA') ? ['seat_count', 'Seat Count', 'NUMBER'] : category.includes('SHOE') ? ['shoe_size', 'Shoe Size', 'TEXT'] : category === 'HELMET' ? ['helmet_type', 'Helmet Type', 'TEXT'] : ['material', 'Material', 'TEXT'];
  return [
    { fieldKey: 'treatment', label: 'Treatment', inputType: 'MULTI_SELECT', isRequired: true, options: treatment.map(option) },
    { fieldKey: 'condition', label: 'Condition', inputType: 'MULTI_SELECT', isRequired: true, options: ['DUST', 'STAINS', 'FADED_COLOUR', 'SCRATCHES', 'CRACKS_DAMAGE', 'BAD_SMELL', 'WATER_DAMAGE', 'GENERAL_MAINTENANCE'].map(option) },
    { fieldKey: detail[0], label: detail[1], inputType: detail[2] as 'NUMBER' | 'TEXT', isRequired: false, options: null },
  ];
}
