// Fictional listings copied from the XploreSoweto app repo's Malloya test fixture (functions/test/engine_fixture.js), ACTIVE public records only.
// Field mapping (the only changes): `hours` → `openingHours` (the field the mobile app reads; Malloya reads both), `organisationId` dropped (the
// fixture's organisation does not exist in staging, and a listing linked to a missing organisation is hidden by design), `coordinates` kept as {latitude, longitude}.
// Nothing here was added or edited: absent prices, hours and images stay absent.
const at = (latitude, longitude) => ({ latitude, longitude })
export const FIXTURE_LISTINGS = [
  { collection: 'restaurants', id: 'r1', data: { name: "Gogo's Kitchen", description: 'Home cooking, kota and pap', location: 'Vilakazi Street, Orlando West', cuisine: 'Traditional', price: 'R80 - R150', openingHours: '08:00 - 17:00', rating: 4.6, reviews: 40, tags: ['kota', 'family'], isActive: true, coordinates: at(-26.2385, 27.9065) } },
  { collection: 'restaurants', id: 'r2', data: { name: "Mama's Braai Spot", description: 'Shisa nyama and local food', location: 'Diepkloof', cuisine: 'Braai', openingHours: 'Mon-Fri 9-5', rating: 3.9, reviews: 5, isActive: true, coordinates: at(-26.25, 27.92) } },
  { collection: 'restaurants', id: 'r6', data: { name: 'Pricey Steakhouse', description: 'Fine dining, local food', location: 'Maponya', price: 'R900', rating: 4.8, reviews: 60, isActive: true } },
  { collection: 'attractions', id: 'a1', data: { name: 'Hector Pieterson Museum', description: 'Memorial and museum about the 1976 uprising. History of the struggle.', type: 'Museum', price: 60, openingHours: '24 hours', isActive: true, location: 'Orlando West', rating: 4.7, reviews: 120, coordinates: at(-26.2306, 27.9061) } },
  { collection: 'attractions', id: 'a2', data: { name: 'Mandela House', description: 'Former home of Nelson Mandela. Heritage and history.', type: 'Museum', entryFee: 'R100', openingHours: '09:00 - 17:00', isActive: true, location: 'Vilakazi Street, Orlando West', rating: 4.5, reviews: 80, coordinates: at(-26.2379, 27.9063) } },
  { collection: 'attractions', id: 'a3', data: { name: 'Regina Mundi Church', description: 'Historic church of the liberation struggle.', type: 'Church', isActive: true, location: 'Rockville', rating: 4.4, reviews: 30 } },
  { collection: 'attractions', id: 'a4', data: { name: 'Expensive Heritage Tour', description: 'Guided tour of Soweto history with a local guide', type: 'Tour', price: 'R950', isActive: true, location: 'Soweto', rating: 4.9, reviews: 10 } },
  { collection: 'recreation', id: 'rc1', data: { name: 'Orlando Towers Bungee', description: 'Bungee jumping and adventure', type: 'Adventure', price: 'R450', duration: '2 hours', isActive: true, location: 'Orlando', rating: 4.3, reviews: 20 } },
  { collection: 'accommodations', id: 'ac1', data: { name: 'Vilakazi Guest House', description: 'Quiet guest house', type: 'Guest house', price: 'R700', priceNum: 700, isActive: true, location: 'Orlando West', rating: 4.2, reviews: 12 } },
  { collection: 'business', id: 'b1', data: { name: 'Soweto Craft Market', description: 'Local crafts and art', type: 'Market', isActive: true, location: 'Maponya' } },
]
