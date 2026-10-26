export type InventIQCategory = 'clothing' | 'grocery' | 'medical';

export interface StarterShopProduct {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  price: number;
  stock: number;
  unit: string;
  attributes: Record<string, unknown>;
  requiresPrescription: boolean;
}

export interface StarterShop {
  id: string;
  workspace_id: string;
  name: string;
  slug: string;
  business_type: InventIQCategory;
  logo_url: string;
  address: string;
  contact_phone: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
}

const unsplash = (photo: string) => `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=900&q=82`;

export const starterShops: Record<InventIQCategory, StarterShop> = {
  clothing: { id: 'sample-stylehub', workspace_id: 'sample-stylehub', name: 'StyleHub Clothing', slug: 'demo-clothing', business_type: 'clothing', logo_url: '', address: 'Add the shop address in Business settings', contact_phone: '', delivery_enabled: true, pickup_enabled: true },
  grocery: { id: 'sample-freshmart', workspace_id: 'sample-freshmart', name: 'FreshMart Grocery', slug: 'demo-grocery', business_type: 'grocery', logo_url: '', address: 'Add the shop address in Business settings', contact_phone: '', delivery_enabled: true, pickup_enabled: true },
  medical: { id: 'sample-medpoint', workspace_id: 'sample-medpoint', name: 'MedPoint Pharmacy', slug: 'demo-medical', business_type: 'medical', logo_url: '', address: 'Opp. KSRTC Bus Stand, Sullia, D.K.', contact_phone: '', delivery_enabled: true, pickup_enabled: true },
};

// Example INR prices and pictures are starter content; owners should confirm
// their actual selling prices, stock, licensing and product details.
export const starterProducts: Record<InventIQCategory, StarterShopProduct[]> = {
  clothing: [
    { id: 'cl-tee', name: 'Everyday Cotton T-Shirt', description: 'Soft regular-fit cotton T-shirt for daily wear.', category: 'T-Shirts', image: unsplash('photo-1521572163474-6864f9cf17ab'), price: 399, stock: 18, unit: 'piece', attributes: { size: 'S, M, L, XL', colour: 'Black, White, Navy', style: 'Regular fit' }, requiresPrescription: false },
    { id: 'cl-shirt', name: 'Casual Cotton Shirt', description: 'Breathable button-down shirt for work and weekends.', category: 'Shirts', image: unsplash('photo-1598033129183-c4f50c736f10'), price: 899, stock: 12, unit: 'piece', attributes: { size: 'M, L, XL', colour: 'Blue, White', style: 'Casual' }, requiresPrescription: false },
    { id: 'cl-hoodie', name: 'Classic Fleece Hoodie', description: 'Comfortable lightweight hoodie for cooler days.', category: 'Outerwear', image: unsplash('photo-1556821840-3a63f95609a7'), price: 1199, stock: 8, unit: 'piece', attributes: { size: 'M, L, XL', colour: 'Grey, Black', style: 'Hoodie' }, requiresPrescription: false },
    { id: 'cl-jeans', name: 'Straight-Fit Denim Jeans', description: 'Everyday mid-rise denim with a straight leg.', category: 'Bottoms', image: unsplash('photo-1542272604-787c3835535d'), price: 1499, stock: 10, unit: 'piece', attributes: { size: '30, 32, 34, 36', colour: 'Indigo', style: 'Straight fit' }, requiresPrescription: false },
    { id: 'cl-sneakers', name: 'Everyday Sneakers', description: 'Lightweight casual sneakers with a cushioned sole.', category: 'Footwear', image: unsplash('photo-1542291026-7eec264c27ff'), price: 1799, stock: 7, unit: 'pair', attributes: { size: '7, 8, 9, 10', colour: 'Red, White', style: 'Casual' }, requiresPrescription: false },
    { id: 'cl-polo', name: 'Classic Cotton Polo T-Shirt', description: 'Cotton polo with a comfortable regular fit.', category: 'T-Shirts', image: unsplash('photo-1625910513413-5fc45e7d0c27'), price: 549, stock: 14, unit: 'piece', attributes: { size: 'S, M, L, XL', colour: 'Navy, White', style: 'Polo' }, requiresPrescription: false },
    { id: 'cl-kurta', name: 'Everyday Cotton Kurta', description: 'Lightweight straight-cut cotton kurta.', category: 'Ethnic wear', image: unsplash('photo-1583391733956-6c78276477e7'), price: 799, stock: 9, unit: 'piece', attributes: { size: 'S, M, L, XL', colour: 'Blue, Maroon', style: 'Straight cut' }, requiresPrescription: false },
    { id: 'cl-leggings', name: 'Stretch Cotton Leggings', description: 'Soft stretch cotton leggings for daily wear.', category: 'Bottoms', image: unsplash('photo-1506629905607-d9d9e3d7f1f8'), price: 449, stock: 15, unit: 'piece', attributes: { size: 'S, M, L, XL', colour: 'Black, Navy', style: 'Stretch fit' }, requiresPrescription: false },
    { id: 'cl-jacket', name: 'Lightweight Denim Jacket', description: 'Classic button-front denim jacket.', category: 'Outerwear', image: unsplash('photo-1543076447-215ad9ba6923'), price: 1599, stock: 6, unit: 'piece', attributes: { size: 'M, L, XL', colour: 'Blue', style: 'Regular fit' }, requiresPrescription: false },
    { id: 'cl-trousers', name: 'Everyday Chino Trousers', description: 'Comfortable cotton-blend trousers for work or casual wear.', category: 'Bottoms', image: unsplash('photo-1473966968600-fa801b869a1a'), price: 1099, stock: 8, unit: 'piece', attributes: { size: '30, 32, 34, 36', colour: 'Beige, Navy', style: 'Slim fit' }, requiresPrescription: false },
    { id: 'cl-socks', name: 'Cotton Ankle Socks · Pack of 3', description: 'Everyday breathable cotton-blend ankle socks.', category: 'Accessories', image: unsplash('photo-1521572163474-6864f9cf17ab'), price: 249, stock: 20, unit: 'pack', attributes: { size: 'Free size', colour: 'Black, White, Grey', style: 'Ankle' }, requiresPrescription: false },
    { id: 'cl-cap', name: 'Classic Cotton Cap', description: 'Adjustable cotton cap with a curved brim.', category: 'Accessories', image: unsplash('photo-1588850561407-ed78c282e89b'), price: 349, stock: 11, unit: 'piece', attributes: { size: 'Adjustable', colour: 'Black, Khaki', style: 'Baseball cap' }, requiresPrescription: false },
    { id: 'cl-dress', name: 'Floral Casual Dress', description: 'Lightweight everyday dress with a relaxed fit.', category: 'Dresses', image: unsplash('photo-1515372039744-b8f02a3ae446'), price: 1299, stock: 7, unit: 'piece', attributes: { size: 'S, M, L, XL', colour: 'Floral print', style: 'Casual' }, requiresPrescription: false },
    { id: 'cl-cardigan', name: 'Soft Knit Cardigan', description: 'Layering cardigan with a comfortable knit finish.', category: 'Outerwear', image: unsplash('photo-1551028719-00167b16eac5'), price: 1399, stock: 6, unit: 'piece', attributes: { size: 'M, L, XL', colour: 'Cream, Grey', style: 'Knit' }, requiresPrescription: false },
    { id: 'cl-tote', name: 'Everyday Canvas Tote Bag', description: 'Reusable canvas carry bag for daily essentials.', category: 'Accessories', image: unsplash('photo-1590874103328-eac38a683ce7'), price: 399, stock: 13, unit: 'piece', attributes: { size: 'One size', colour: 'Natural, Black', style: 'Tote' }, requiresPrescription: false },
  ],
  grocery: [
    { id: 'gr-rice', name: 'Everyday Rice', description: 'Long-grain rice for everyday home cooking.', category: 'Staples', image: unsplash('photo-1586201375761-83865001e31c'), price: 650, stock: 24, unit: 'packet', attributes: { weight_or_volume: '10 kg', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-dal', name: 'Toor Dal', description: 'Kitchen staple, cleaned and packed.', category: 'Staples', image: unsplash('photo-1515543904379-3d757ffee810'), price: 165, stock: 30, unit: 'packet', attributes: { weight_or_volume: '1 kg', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-oil', name: 'Sunflower Cooking Oil', description: 'Refined sunflower oil for everyday cooking.', category: 'Cooking essentials', image: unsplash('photo-1474979266404-7eaacbcd87c5'), price: 155, stock: 20, unit: 'litre', attributes: { weight_or_volume: '1 litre', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-milk', name: 'Fresh Toned Milk', description: 'Pasteurised milk. Keep refrigerated.', category: 'Dairy', image: unsplash('photo-1563636619-e9143da7973b'), price: 62, stock: 16, unit: 'litre', attributes: { weight_or_volume: '1 litre', expiry_date: 'Check pack' }, requiresPrescription: false },
    { id: 'gr-apples', name: 'Fresh Apples', description: 'Crisp seasonal apples, sold by weight.', category: 'Fresh produce', image: unsplash('photo-1560806887-1e4cd0b6cbd6'), price: 180, stock: 14, unit: 'kg', attributes: { weight_or_volume: 'per kg', batch: 'Seasonal' }, requiresPrescription: false },
    { id: 'gr-atta', name: 'Whole Wheat Atta', description: 'Whole wheat flour for everyday cooking.', category: 'Staples', image: unsplash('photo-1627485937980-221c88ac04f9'), price: 275, stock: 18, unit: 'packet', attributes: { weight_or_volume: '5 kg', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-sugar', name: 'Refined Sugar', description: 'Fine-grain sugar for tea and cooking.', category: 'Staples', image: unsplash('photo-1581441363689-1f3c3c414635'), price: 48, stock: 28, unit: 'kg', attributes: { weight_or_volume: '1 kg', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-tea', name: 'Assam Black Tea', description: 'Strong black tea leaves for daily brewing.', category: 'Beverages', image: unsplash('photo-1544787219-7f47ccb76574'), price: 145, stock: 16, unit: 'packet', attributes: { weight_or_volume: '250 g', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-eggs', name: 'Farm Fresh Eggs', description: 'Fresh eggs. Keep refrigerated and check the carton date.', category: 'Dairy & eggs', image: unsplash('photo-1506976785307-8732e854ad03'), price: 78, stock: 12, unit: 'pack', attributes: { weight_or_volume: '6 eggs', expiry_date: 'Check pack' }, requiresPrescription: false },
    { id: 'gr-bread', name: 'Whole Wheat Bread', description: 'Sliced whole wheat loaf for everyday meals.', category: 'Bakery', image: unsplash('photo-1509440159596-0249088772ff'), price: 55, stock: 10, unit: 'loaf', attributes: { weight_or_volume: '400 g', expiry_date: 'Check pack' }, requiresPrescription: false },
    { id: 'gr-onions', name: 'Fresh Red Onions', description: 'Kitchen staple, sold by weight.', category: 'Fresh produce', image: unsplash('photo-1518977676601-b53f82aba655'), price: 40, stock: 25, unit: 'kg', attributes: { weight_or_volume: 'per kg', batch: 'Seasonal' }, requiresPrescription: false },
    { id: 'gr-tomatoes', name: 'Fresh Tomatoes', description: 'Ripe tomatoes for cooking and salads.', category: 'Fresh produce', image: unsplash('photo-1546094096-0df4bcaaa337'), price: 36, stock: 20, unit: 'kg', attributes: { weight_or_volume: 'per kg', batch: 'Seasonal' }, requiresPrescription: false },
    { id: 'gr-bananas', name: 'Fresh Bananas', description: 'Ripe bananas sold by weight.', category: 'Fresh produce', image: unsplash('photo-1571771894821-ce9b6c11b08e'), price: 60, stock: 18, unit: 'kg', attributes: { weight_or_volume: 'per kg', batch: 'Seasonal' }, requiresPrescription: false },
    { id: 'gr-coffee', name: 'Ground Coffee', description: 'Roasted ground coffee for everyday brewing.', category: 'Beverages', image: unsplash('photo-1559525839-b184a4d698c7'), price: 220, stock: 12, unit: 'packet', attributes: { weight_or_volume: '200 g', batch: 'Sample batch' }, requiresPrescription: false },
    { id: 'gr-dishwash', name: 'Dishwashing Liquid', description: 'Everyday dishwashing liquid for household cleaning.', category: 'Household essentials', image: unsplash('photo-1585421514284-efb74c2b69ba'), price: 85, stock: 14, unit: 'bottle', attributes: { weight_or_volume: '500 ml' }, requiresPrescription: false },
  ],
  medical: [
    { id: 'apollo-skarfix', name: 'Fixderma Skarfix-Plus Hyperpigmentation Cream', description: '15 g skin care cream', category: 'Personal care', image: 'https://cdn01.pharmeasy.in/dam/products_otc/A12026/fixderma-2-kojic-acid-1-arbutin-skarfix-plus-scar-removal-cream-helps-to-reduce-melasma-15-g-6.1-1716534465.jpg', price: 300, stock: 12, unit: 'tube', attributes: { weight_or_volume: '15 g' }, requiresPrescription: false },
    { id: 'apollo-excela', name: 'Cipla Excela Moisturiser', description: '50 g moisturiser for acne-prone skin', category: 'Personal care', image: 'https://cdn.shopify.com/s/files/1/0594/0297/7442/files/Excelamoisturiser50g_3000x-Photoroom.png?v=1756446361', price: 475, stock: 10, unit: 'tube', attributes: { weight_or_volume: '50 g' }, requiresPrescription: false },
    { id: 'apollo-vitamin-c-serum', name: 'Minimalist 10% Vitamin C Face Serum', description: '30 ml face serum', category: 'Personal care', image: 'https://prithvimart.com/cdn/shop/products/717Kb7GUFyL._SL1500_-removebg-preview_1_5000x_33279f01-2584-4661-9820-f45f81268c34.png?v=1659944443', price: 389, stock: 10, unit: 'bottle', attributes: { weight_or_volume: '30 ml' }, requiresPrescription: false },
    { id: 'apollo-cetaphil-cream', name: 'Cetaphil Moisturising Cream', description: '50 g moisturising cream for dry skin', category: 'Personal care', image: 'https://medias.watsons.com.my/publishing/WTCMY-BP_19359-front-zoom.jpg?version=1775509858', price: 440, stock: 12, unit: 'jar', attributes: { weight_or_volume: '50 g' }, requiresPrescription: false },
    { id: 'apollo-acmist', name: 'Brinton Acmist Moisturising Cream', description: '50 g moisturising cream for acne-prone skin', category: 'Personal care', image: 'https://www.clinikally.com/cdn/shop/files/Acmistmousturisingcreamgel50g.jpg?v=1699424954&width=1000', price: 375, stock: 10, unit: 'tube', attributes: { weight_or_volume: '50 g' }, requiresPrescription: false },
    { id: 'apollo-bodywise-wash', name: 'Be Bodywise 2.5% Benzoyl Peroxide Body Wash', description: '250 ml body wash', category: 'Personal care', image: 'https://images-static.nykaa.com/media/catalog/product/d/d/dd93184BEBOD00000357_1.jpg', price: 260, stock: 14, unit: 'bottle', attributes: { weight_or_volume: '250 ml' }, requiresPrescription: false },
    { id: 'apollo-chemist-play-wash', name: 'Chemist At Play 4% Exfoliating Body Wash', description: '236 ml body wash', category: 'Personal care', image: 'https://innovist.com/cdn/shop/files/HPS_SS_bcde1bfc-c825-4667-8dcb-f0c211ddf8f0.jpg?v=1765358168&width=1080', price: 360, stock: 12, unit: 'bottle', attributes: { weight_or_volume: '236 ml' }, requiresPrescription: false },
    { id: 'apollo-dermaco-wash', name: 'The Derma Co 1% Salicylic Acid Exfoliating Wash', description: '250 ml daily exfoliating wash', category: 'Personal care', image: 'https://cdn.klassy.com.bd/uploads/products/products/The-Derma-Co-1percent-Salicylic-Acid-Daily-Exfoliating-Body-Wash-250ml-0382-products.webp', price: 325, stock: 14, unit: 'bottle', attributes: { weight_or_volume: '250 ml' }, requiresPrescription: false },
    { id: 'apollo-ketocip-soap', name: 'Ketocip Ketoconazole Medicated Soap', description: '75 g medicated soap', category: 'Personal care', image: 'https://images.apollo247.in/pub/media/catalog/product/k/e/ket0655_3.jpg?tr=q-80', price: 125, stock: 10, unit: 'bar', attributes: { weight_or_volume: '75 g' }, requiresPrescription: false },
    { id: 'apollo-dolo-650', name: 'Dolo 650 Tablets', description: 'Strip of 15 tablets', category: 'Medicines', image: 'https://image.cdn.shpy.in/82900/1657277437590_SKU-0875_0.png?format=webp&width=600', price: 33, stock: 20, unit: 'strip', attributes: { strength: '650 mg', quantity: '15 tablets' }, requiresPrescription: false },
    { id: 'apollo-electral-ors', name: 'Electral ORS Powder', description: '21.8 g sachet', category: 'Medicines', image: 'https://cdn.grofers.com/cdn-cgi/image/f%3Dauto%2Cfit%3Dscale-down%2Cq%3D85%2Cmetadata%3Dnone%2Cw%3D480%2Ch%3D480/app/images/products/full_screen/pro_475170.jpg?ts=1685980260', price: 20, stock: 25, unit: 'sachet', attributes: { weight_or_volume: '21.8 g' }, requiresPrescription: false },
    { id: 'apollo-volini-gel', name: 'Volini Pain Relief Gel', description: '75 g topical pain relief gel', category: 'Medicines', image: 'https://images.apollo247.in/pub/media/catalog/product/v/o/vol0123_1-may23_3_.jpg', price: 260, stock: 16, unit: 'tube', attributes: { weight_or_volume: '75 g' }, requiresPrescription: false },
    { id: 'apollo-liv52', name: 'Himalaya Liv.52 DS Tablets', description: 'Bottle of 60 tablets', category: 'Vitamins & nutrition', image: 'https://himalayawellness.eu/cdn/shop/files/0_HIMALAYALIV52DS_AMAZONcopy_3280420e-2896-4284-95d4-2946a399725d.jpg?v=1775643404', price: 180, stock: 14, unit: 'bottle', attributes: { quantity: '60 tablets' }, requiresPrescription: false },
    { id: 'apollo-zincovit', name: 'Zincovit Tablets', description: 'Strip of 15 tablets', category: 'Vitamins & nutrition', image: 'https://cdn.nmz5.de/v2/plain-cake-860195/netmed/wrkr/products/assets/item/free/original/p0ZZIhWC5Z-zincovit_tablet_15s_2_0.jpg', price: 110, stock: 18, unit: 'strip', attributes: { quantity: '15 tablets' }, requiresPrescription: false },
    { id: 'apollo-ritebite-bar', name: 'RiteBite Max Protein Daily Fruit & Nut Bar', description: 'Pack of 6 protein bars', category: 'Vitamins & nutrition', image: 'https://assets.hyugalife.com/catalog/product/f/l/flp020_1-4_afdcvxioskjcnjek.jpg', price: 440, stock: 12, unit: 'pack', attributes: { quantity: '6 bars' }, requiresPrescription: false },
    { id: 'apollo-thermometer', name: 'Digital Thermometer', description: 'Digital thermometer for home temperature checks', category: 'Health devices', image: 'https://images.apollo247.in/pub/media/catalog/product/d/i/dig0283_1.jpg?tr=q-80%2Cf-webp%2Cw-400%2Cdpr-3%2Cc-at_max+400w', price: 245, stock: 10, unit: 'piece', attributes: {}, requiresPrescription: false },
    { id: 'apollo-crepe-bandage', name: 'Hansaplast Cotton Crepe Bandage', description: '10 cm × 4 m bandage roll', category: 'Medical supplies', image: 'https://images.apollo247.in/pub/media/catalog/product/H/A/HAN0140_2-JULY23_1.jpg', price: 230, stock: 14, unit: 'roll', attributes: { size: '10 cm × 4 m' }, requiresPrescription: false },
    { id: 'apollo-first-aid-kit', name: 'First Aid Kit', description: 'Essential first-aid items for home and travel', category: 'Medical supplies', image: 'https://images.apollo247.in/pub/media/catalog/product/a/p/apf0003-_1_.jpg?tr=q-80', price: 450, stock: 7, unit: 'kit', attributes: {}, requiresPrescription: false },
  ],
};
