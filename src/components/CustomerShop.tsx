import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Cross, Minus, Plus, Search, ShoppingBag, ShieldCheck, Trash2, HeartPulse, User, X, Pill, Sparkles, Droplets, Smile, Stethoscope, LayoutGrid, MapPin, Truck, Clock3, Dumbbell, MessageCircle, Send, Bot } from 'lucide-react';
import { DEMO_CATALOG_PRICES, INITIAL_PRODUCTS, PHARMACY_ADDRESS } from '../data/mockData';
import { customerSupabase } from '../lib/supabase';
import { createMsg91OtpCore, type Msg91OtpCore, type Msg91OtpState, type Msg91ResendOption } from '../lib/msg91Otp';
import { msg91WidgetConfig } from '../lib/msg91Widget';

const normalizeCustomerPhone = (value: string) => {
  const trimmed = value.trim();
  const compact = trimmed.replace(/[\s()-]/g, '');
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  if (/^91\d{10}$/.test(compact)) return `+${compact}`;
  return compact;
};

const verifiedAccessToken = (payload: Record<string, unknown>) => {
  const message = typeof payload.message === 'string' ? payload.message : '';
  const data = payload.data && typeof payload.data === 'object' ? payload.data as Record<string, unknown> : {};
  const token = payload['access-token'] || payload.access_token || payload.accessToken
    || data['access-token'] || data.access_token || data.accessToken
    || (message.startsWith('eyJ') ? message : '');
  return typeof token === 'string' ? token : '';
};

const removeCaptchaResidue = (container: HTMLDivElement | null) => {
  container?.replaceChildren();
  document.querySelectorAll('.grecaptcha-badge, .h-captcha iframe, iframe[src*="recaptcha"], iframe[src*="hcaptcha"]').forEach((node) => node.remove());
};

type Category = 'Medicines' | 'Personal care' | 'Baby care' | 'Hair care' | 'Oral care' | 'Medical supplies' | 'Health devices' | 'Vitamins & nutrition' | 'Protein';
interface ShopProduct {
  id: string; name: string; category: Category; description: string; price: number; stock: number;
  image: string; requiresPrescription?: boolean; source: 'medicine' | 'sample';
}
interface CartLine { product: ShopProduct; quantity: number }
interface ShopChatMessage { id: number; role: 'assistant' | 'user'; text: string }
type PriceFilter = 'any' | 'under-100' | '100-500' | 'over-500';
type CustomerOrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready_for_pickup' | 'out_for_delivery' | 'completed' | 'rejected';
type FulfillmentMethod = 'pickup' | 'delivery';
interface CustomerOrderLine { product_id: string; name: string; quantity: number; unit_price: number; availability?: 'available' | 'unavailable' | 'alternative_offered'; alternative_name?: string; alternative_unit_price?: number; customer_decision?: 'pending' | 'accepted' | 'declined' | 'not_required' }
interface SubmittedCustomerOrder { id: string; order_number: string; status: CustomerOrderStatus; fulfillment_method?: FulfillmentMethod; pharmacy_note?: string; items?: CustomerOrderLine[]; estimated_total?: number; created_at?: string }

const customerOrderStatusLabels: Record<CustomerOrderStatus, string> = {
  pending: 'Request received', confirmed: 'Confirmed', preparing: 'Preparing',
  ready_for_pickup: 'Ready for pickup', out_for_delivery: 'Out for delivery',
  completed: 'Completed', rejected: 'Unable to accept',
};

const customerOrderStatusDescriptions: Record<CustomerOrderStatus, string> = {
  pending: 'The pharmacy is checking your items. Any suggested replacements will appear below for your decision.',
  confirmed: 'The pharmacy confirmed your order and is getting it ready.',
  preparing: 'The pharmacy is preparing your order.',
  ready_for_pickup: 'Your order is ready for pickup.',
  out_for_delivery: 'Your order is on its way.',
  completed: 'This order has been completed.',
  rejected: 'The pharmacy could not accept this request. Check the note below for details.',
};

const AnimatedDna: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let width = 0;
    let height = 0;
    let frame = 0;
    let time = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles = Array.from({ length: 1500 }, (_, index) => {
      const strand = index % 2;
      const point = Math.floor(index / 2) / 750;
      const angle = index * 12.9898;
      return {
        strand,
        point,
        offsetX: Math.sin(angle) * (2 + (index % 7) * 1.1),
        offsetY: Math.cos(angle * 1.7) * 4,
        radius: 0.45 + ((index * 17) % 12) / 10,
        opacity: 0.12 + ((index * 29) % 70) / 100,
        phase: index * 0.41,
      };
    });
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = () => {
      if (!width || !height) resize();
      context.clearRect(0, 0, width, height);
      const center = width * 0.54;
      const amplitude = width * 0.27;
      const twist = Math.PI * 5.2;
      const yOf = (point: number) => 10 + point * (height - 20);
      const xOf = (point: number, strand: number) => center + Math.sin(point * twist + time + strand * Math.PI) * amplitude;

      const glow = context.createRadialGradient(center, height * 0.48, 2, center, height * 0.48, width * 0.43);
      glow.addColorStop(0, 'rgba(184, 118, 235, 0.12)');
      glow.addColorStop(1, 'rgba(184, 118, 235, 0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      for (let i = 0; i <= 48; i += 1) {
        const point = i / 48;
        const x1 = xOf(point, 0);
        const x2 = xOf(point, 1);
        const y = yOf(point);
        const alpha = 0.13 + (Math.sin(point * twist + time) + 1) * 0.08;
        context.beginPath();
        context.moveTo(x1, y);
        context.lineTo(x2, y);
        context.strokeStyle = `rgba(162, 105, 211, ${alpha})`;
        context.lineWidth = 0.7;
        context.stroke();
      }

      particles.forEach((particle) => {
        const x = xOf(particle.point, particle.strand) + particle.offsetX + Math.sin(time * 1.6 + particle.phase) * 2.2;
        const y = yOf(particle.point) + particle.offsetY + Math.cos(time + particle.phase) * 1.8;
        const pulse = 0.55 + (Math.sin(time * 1.7 + particle.phase) + 1) * 0.23;
        context.beginPath();
        context.arc(x, y, particle.radius * pulse, 0, Math.PI * 2);
        context.fillStyle = particle.strand ? `rgba(224, 118, 211, ${particle.opacity * pulse})` : `rgba(130, 78, 207, ${particle.opacity * pulse})`;
        context.fill();
      });

      if (!reducedMotion) {
        time += 0.014;
        frame = window.requestAnimationFrame(draw);
      }
    };
    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />;
};

const sampleProducts: ShopProduct[] = ([
  { id: 'apollo-glucose-kit', name: 'Smart Blood Glucose Monitoring System', category: 'Health devices', description: 'Bluetooth glucometer with 25 test strips and 10 lancets', price: 674.10, stock: 8, image: '/product-images/apollo-glucose-kit.jpg', source: 'sample' },
  { id: 'apollo-handwash', name: 'Premium Aqua Blue Handwash', category: 'Personal care', description: '500 ml · twin pack (2 × 250 ml)', price: 144, stock: 20, image: '/product-images/apollo-handwash.jpg', source: 'sample' },
  { id: 'apollo-vitamin-d3', name: 'Vitamin D3 60000 IU', category: 'Vitamins & nutrition', description: 'Pack of 4 capsules · use as directed by a doctor', price: 101.70, stock: 15, image: '/product-images/apollo-vitamin-d3.jpg', source: 'sample' },
  { id: 'apollo-omega-3', name: 'Omega-3 Fish Oil 1000 mg', category: 'Vitamins & nutrition', description: 'Bottle of 30 capsules', price: 224.10, stock: 12, image: '/product-images/apollo-omega-3.jpg', source: 'sample' },
  { id: 'apollo-first-aid', name: 'First Aid Kit', category: 'Medical supplies', description: 'Essential first-aid items for home and travel', price: 450, stock: 7, image: '/product-images/apollo-first-aid.jpg', source: 'sample' },
  { id: 'apollo-infrared-thermometer', name: 'Non-Contact Infrared Thermometer', category: 'Health devices', description: 'Non-contact temperature checking device', price: 831.70, stock: 6, image: '/product-images/apollo-infrared-thermometer.jpg', source: 'sample' },
  { id: 'apollo-digital-thermometer', name: 'Digital Thermometer', category: 'Health devices', description: 'Digital thermometer for home temperature checks', price: 98.50, stock: 10, image: '/product-images/apollo-digital-thermometer.jpeg', source: 'sample' },
  { id: 'skin-skarfix-plus', name: 'Fixderma Skarfix-Plus Hyperpigmentation Cream', category: 'Personal care', description: '15 g · hyperpigmentation care', price: 300, stock: 12, image: '/product-images/skin-skarfix-plus.jpg', source: 'sample' },
  { id: 'skin-excela-moisturiser', name: 'Cipla Excela Moisturiser', category: 'Personal care', description: '50 g · for oily and acne-prone skin', price: 475, stock: 10, image: '/product-images/skin-excela-moisturiser.png', source: 'sample' },
  { id: 'skin-minimalist-vitamin-c', name: 'Minimalist 10% Vitamin C Face Serum', category: 'Personal care', description: '30 ml face serum', price: 389, stock: 10, image: '/product-images/skin-minimalist-vitamin-c.png', source: 'sample' },
  { id: 'skin-cetaphil-cream', name: 'Cetaphil Moisturising Cream', category: 'Personal care', description: '50 g · for dry skin', price: 440, stock: 12, image: '/product-images/skin-cetaphil-cream.jpg', source: 'sample' },
  { id: 'skin-acmist-cream', name: 'Brinton Acmist Moisturising Cream', category: 'Personal care', description: '50 g · for acne-prone skin', price: 375, stock: 10, image: '/product-images/skin-acmist-cream.jpg', source: 'sample' },
  { id: 'wash-bodywise-benzoyl', name: 'Be Bodywise 2.5% Benzoyl Peroxide Body Wash', category: 'Personal care', description: '250 ml body wash', price: 260, stock: 14, image: '/product-images/wash-bodywise-benzoyl.jpg', source: 'sample' },
  { id: 'wash-chemist-play', name: 'Chemist At Play 4% Exfoliating Body Wash', category: 'Personal care', description: '236 ml body wash', price: 360, stock: 12, image: '/product-images/wash-chemist-play.jpg', source: 'sample' },
  { id: 'wash-dermaco-salicylic', name: 'The Derma Co 1% Salicylic Acid Exfoliating Wash', category: 'Personal care', description: '250 ml daily exfoliating body wash', price: 325, stock: 14, image: '/product-images/wash-dermaco-salicylic.webp', source: 'sample' },
  { id: 'soap-ketocip', name: 'Ketocip Ketoconazole Medicated Soap', category: 'Personal care', description: '75 g medicated soap', price: 125, stock: 10, image: '/product-images/soap-ketocip.jpg', source: 'sample' },
  { id: 'soap-skinology', name: 'Skinology Prickly Heat Medicated Soap', category: 'Personal care', description: '75 g medicated soap', price: 105, stock: 10, image: '', source: 'sample' },
  { id: 'medicine-volini-gel', name: 'Volini Pain Relief Gel', category: 'Medicines', description: '75 g topical pain relief gel', price: 260, stock: 16, image: '/product-images/medicine-volini-gel.jpg', source: 'sample' },
  { id: 'medicine-liv52-ds', name: 'Himalaya Liv.52 DS Tablets', category: 'Vitamins & nutrition', description: 'Bottle of 60 tablets', price: 180, stock: 14, image: '/product-images/medicine-liv52-ds.jpg', source: 'sample' },
  { id: 'medicine-zincovit', name: 'Zincovit Tablets', category: 'Vitamins & nutrition', description: 'Strip of 15 tablets', price: 110, stock: 18, image: '/product-images/medicine-zincovit.jpg', source: 'sample' },
  { id: 'medicine-dolo-650', name: 'Dolo 650 Tablets', category: 'Medicines', description: 'Strip of 15 tablets', price: 33, stock: 20, image: '/product-images/medicine-dolo-650.png', source: 'sample' },
  { id: 'medicine-electral-ors', name: 'Electral ORS Powder', category: 'Medicines', description: '21.8 g sachet', price: 20, stock: 25, image: '/product-images/medicine-electral-ors.jpg', source: 'sample' },
  { id: 'nutrition-ritebite-fruit-nut', name: 'RiteBite Max Protein Daily Fruit & Nut Bar', category: 'Protein', description: 'Pack of 6 bars', price: 440, stock: 12, image: '/product-images/nutrition-ritebite-fruit-nut.jpg', source: 'sample' },
  { id: 'nutrition-yogabar-blueberry', name: 'Yoga Bar Blueberry Blast Daily Protein Bar', category: 'Protein', description: '50 g · 10 g protein bar', price: 55, stock: 12, image: '/product-images/nutrition-yogabar-blueberry.png', source: 'sample' },
  { id: 'nutrition-muscleblaze-bar', name: 'MuscleBlaze Fuel One Protein Bar', category: 'Protein', description: 'Pack of 6 bars', price: 410, stock: 10, image: '/product-images/nutrition-muscleblaze-bar.jpg', source: 'sample' },
  { id: 'nutrition-amul-lassi', name: 'Amul High Protein Lassi', category: 'Protein', description: '200 ml tetra pack · pack of 4', price: 110, stock: 18, image: '/product-images/nutrition-amul-lassi.png', source: 'sample' },
  { id: 'nutrition-ensure-drink', name: 'Ensure High Protein Drink', category: 'Protein', description: '200 ml ready-to-drink bottle', price: 120, stock: 12, image: '/product-images/nutrition-ensure-drink.jpg', source: 'sample' },
  { id: 'protein-doctors-choice-oats', name: "Doctor's Choice Protein Oats", category: 'Protein', description: '375 g · Dark Choco Berry', price: 339, stock: 12, image: '/product-images/protein-doctors-choice-oats.png', source: 'sample' },
  { id: 'protein-yogabar-oats', name: 'Yoga Bar Protein Oats', category: 'Protein', description: '400 g · Fruits, Nuts & Seeds', price: 397, stock: 10, image: '/product-images/protein-yogabar-oats.jpg', source: 'sample' },
  { id: 'protein-yogabar-coffee-bar', name: 'Yoga Bar Daily Coffee Rush Protein Bar', category: 'Protein', description: '50 g · 10 g protein', price: 55, stock: 12, image: '/product-images/protein-yogabar-coffee-bar.jpg', source: 'sample' },
  { id: 'protein-muscleblaze-chocolate-shake', name: 'MuscleBlaze 18 g Chocolate Protein Shake', category: 'Protein', description: '200 ml · no added sugar', price: 120, stock: 12, image: '/product-images/protein-muscleblaze-chocolate-shake.jpg', source: 'sample' },
  { id: 'protein-muscleblaze-strawberry-shake', name: 'MuscleBlaze 18 g Strawberry Protein Shake', category: 'Protein', description: '200 ml · no added sugar', price: 120, stock: 12, image: '/product-images/protein-muscleblaze-strawberry-shake.jpg', source: 'sample' },
  { id: 'device-morepen-thermometer', name: 'Dr. Morepen DigiClassic Digital Thermometer', category: 'Health devices', description: 'Digital clinical thermometer', price: 245, stock: 10, image: '/product-images/device-morepen-thermometer.jpg', source: 'sample' },
  { id: 'device-hicks-thermometer', name: 'Hicks Digital Waterproof Thermometer', category: 'Health devices', description: 'Waterproof digital thermometer', price: 200, stock: 10, image: '/product-images/device-hicks-thermometer.jpg', source: 'sample' },
  { id: 'device-hansaplast-bandage', name: 'Hansaplast Cotton Crepe Bandage', category: 'Medical supplies', description: '10 cm × 4 m cotton crepe bandage', price: 230, stock: 14, image: '/product-images/device-hansaplast-bandage.jpg', source: 'sample' },
  { id: 'device-dynamik-tape', name: 'Dynamik Kinesiology Sports Recovery Tape', category: 'Medical supplies', description: 'Sports muscle recovery tape', price: 375, stock: 10, image: '/product-images/device-dynamik-tape.png', source: 'sample' },
  { id: 'device-flamingo-gel-bag', name: 'Flamingo Orthopaedic Heating Gel Bag', category: 'Medical supplies', description: 'Reusable hot and cold gel bag', price: 425, stock: 8, image: '/product-images/device-flamingo-gel-bag.png', source: 'sample' },
  { id: 'baby-cetaphil-lotion', name: 'Cetaphil Baby Daily Lotion', category: 'Baby care', description: '400 ml gentle daily moisturising lotion', price: 799, stock: 8, image: '/product-images/baby-cetaphil-lotion.jpg', source: 'sample' },
  { id: 'baby-aveeno-wash', name: 'Aveeno Baby Daily Moisture Wash & Shampoo', category: 'Baby care', description: '354 ml baby wash and shampoo', price: 713, stock: 8, image: '/product-images/baby-aveeno-wash.jpg', source: 'sample' },
  { id: 'baby-figaro-oil', name: 'Figaro Baby Massage Oil', category: 'Baby care', description: '200 ml baby massage oil', price: 375, stock: 8, image: '/product-images/baby-figaro-oil.jpg', source: 'sample' },
  { id: 'hair-dove-shampoo', name: 'Dove Hair Fall Rescue Shampoo', category: 'Hair care', description: '180 ml shampoo', price: 161, stock: 10, image: '/product-images/hair-dove-shampoo.jpg', source: 'sample' },
  { id: 'hair-indulekha-oil', name: 'Indulekha Bringha Hair Oil', category: 'Hair care', description: '100 ml hair oil', price: 436, stock: 8, image: '/product-images/hair-indulekha-oil.png', source: 'sample' },
  { id: 'hair-loreal-conditioner', name: "L'Oreal Paris Hyaluron Moisture Conditioner", category: 'Hair care', description: '175 ml conditioner', price: 328, stock: 8, image: '/product-images/hair-loreal-conditioner.jpg', source: 'sample' },
  { id: 'oral-apollo-toothpaste', name: 'Apollo Pharmacy Ayurvedic Toothpaste', category: 'Oral care', description: '100 g toothpaste', price: 53, stock: 15, image: '/product-images/oral-apollo-toothpaste.jpg', source: 'sample' },
  { id: 'oral-apollo-mouthwash', name: 'Apollo Pharmacy Fresh Breath Cool Mint Mouthwash', category: 'Oral care', description: '150 ml mouthwash', price: 80, stock: 12, image: '/product-images/oral-apollo-mouthwash.jpg', source: 'sample' },
  { id: 'oral-apollo-toothbrush', name: 'Apollo Pharmacy Sensitive Toothbrush', category: 'Oral care', description: 'Soft-bristle toothbrush · 1 count', price: 36, stock: 12, image: '/product-images/oral-apollo-toothbrush.jpg', source: 'sample' },
] as ShopProduct[]).map((product) => ({ ...product, price: DEMO_CATALOG_PRICES[product.id] ?? product.price }));
const categories: Array<'All' | Category> = ['All', 'Medicines', 'Personal care', 'Baby care', 'Hair care', 'Oral care', 'Medical supplies', 'Health devices', 'Vitamins & nutrition', 'Protein'];
const sampleProductById = new Map(sampleProducts.map((product) => [product.id, product] as const));
const SHOP_PIN_STORAGE_KEY = 'medpoint-shop-delivery-pin';
const readShopPincode = () => {
  try { return window.localStorage.getItem(SHOP_PIN_STORAGE_KEY) || ''; } catch { return ''; }
};

const getMedicinePackDetails = (product: ShopProduct) => {
  if (product.category !== 'Medicines') return '';
  const text = product.description.replace(/·/g, ' ').replace(/×/g, 'x');
  const pack = text.match(/\b(?:strip|bottle|pack|box)\s+of\s+\d+\s+(?:tablets?|capsules?|sachets?|units?|pieces?)\b/i)
    || text.match(/\b\d+(?:\.\d+)?\s*(?:g|ml|l)\s+(?:sachet|tube|bottle|pack)\b/i)
    || text.match(/\b\d+\s*(?:tablets?|capsules?)\s*\/\s*(?:bottle|strip)\b/i);
  if (pack) return pack[0].replace(/\s+/g, ' ').trim();
  const unitSize = text.match(/\b\d+(?:\.\d+)?\s*(?:g|ml|l)\b/i)?.[0];
  if (unitSize) return `${unitSize} pack`;
  const strength = text.match(/\b\d+(?:\.\d+)?\s*(?:mg|mcg)\b/i)?.[0];
  if (/\binhaler\b/i.test(text)) return `1 inhaler${strength ? ` · ${strength} per dose` : ''} · confirm doses on pack`;
  if (/\bcapsule\b/i.test(text)) return `10 capsules per strip (sample size · confirm pack label)`;
  if (/\btablet\b/i.test(text)) return `10 tablets per strip (sample size · confirm pack label)`;
  return `1 sale unit${strength ? ` · ${strength}` : ''} (confirm pack label)`;
};

export const CustomerShop: React.FC = () => {
  const [savedPincode, setSavedPincode] = useState(readShopPincode);
  const [pincodeDraft, setPincodeDraft] = useState(readShopPincode);
  const [showPincodePrompt, setShowPincodePrompt] = useState(() => !readShopPincode());
  const [pincodeMessage, setPincodeMessage] = useState('');
  const [search, setSearch] = useState('');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('any');
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [category, setCategory] = useState<'All' | Category>('All');
  const [hasSelectedCategory, setHasSelectedCategory] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [loginForCheckout, setLoginForCheckout] = useState(false);
  const [otp, setOtp] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpMethod, setOtpMethod] = useState<'mobile' | 'email'>('mobile');
  const [msg91State, setMsg91State] = useState<Msg91OtpState | null>(null);
  const [resendUi, setResendUi] = useState<{ status: 'idle' | 'sending' | 'sent' | 'failed'; channel: string }>({ status: 'idle', channel: '' });
  const [cachedResendOptions, setCachedResendOptions] = useState<Msg91ResendOption[]>([]);
  const otpCoreRef = useRef<Msg91OtpCore | null>(null);
  const captchaContainerRef = useRef<HTMLDivElement>(null);
  const loginForCheckoutRef = useRef(loginForCheckout);
  loginForCheckoutRef.current = loginForCheckout;
  const [customerName, setCustomerName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryPincode, setDeliveryPincode] = useState('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>('delivery');
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<SubmittedCustomerOrder[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyMessage, setHistoryMessage] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<SubmittedCustomerOrder | null>(null);
  const [alternativeBusy, setAlternativeBusy] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<ShopChatMessage[]>([{ id: 1, role: 'assistant', text: 'Hi! I can help you find products, understand ordering, pickup, delivery, and prescription uploads. I can’t give medical or dosage advice.' }]);
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);
  const submitShopPincode = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = pincodeDraft.trim();
    if (!/^\d{6}$/.test(value)) {
      setPincodeMessage('Enter a valid 6-digit PIN code.');
      return;
    }
    try { window.localStorage.setItem(SHOP_PIN_STORAGE_KEY, value); } catch { /* Keep the chosen PIN for this page session. */ }
    setSavedPincode(value);
    setDeliveryPincode(value);
    if (value === '574239') setDeliveryCity('Sullia');
    else setDeliveryCity('');
    setPincodeMessage('');
    setShowPincodePrompt(false);
  };
  useEffect(() => {
    if (chatOpen) chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatOpen, chatMessages]);
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>('.customer-shop .shop-scroll-reveal:not(.is-revealed)');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      sections.forEach((section) => section.classList.add('is-revealed'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [category, hasSelectedCategory]);
  useEffect(() => {
    if (!customerSupabase) return;
    let live = true;
    customerSupabase.auth.getSession().then(({ data, error }) => {
      const user = data.session?.user;
      if (!live || error || user?.user_metadata?.account_type !== 'customer') return;
      if (user.phone) setCustomerPhone(user.phone);
      if (user.email) setCustomerEmail(user.email);
      setSignedIn(true);
    });
    const { data: { subscription } } = customerSupabase.auth.onAuthStateChange((_event, session) => {
      if (!live) return;
      const user = session?.user;
      const isCustomer = user?.user_metadata?.account_type === 'customer';
      setSignedIn(Boolean(isCustomer));
      if (isCustomer && user?.phone) setCustomerPhone(user.phone);
      if (isCustomer && user?.email) setCustomerEmail(user.email);
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!showLogin) return;
    let active = true;
    let widget: Msg91OtpCore | null = null;
    let initialMethodApplied = false;
    setOtp('');
    setOtpIdentifier('');
    setMsg91State(null);
    setAuthMessage('');
    setResendUi({ status: 'idle', channel: '' });
    setCachedResendOptions([]);
    try {
      widget = createMsg91OtpCore({
        ...msg91WidgetConfig,
        captchaContainer: () => captchaContainerRef.current,
        onChange: (next: Msg91OtpState) => {
          if (!active) return;
          setMsg91State({ ...next, resend: { ...next.resend, options: [...next.resend.options] } });
          if (next.resend.options?.length) setCachedResendOptions([...next.resend.options]);
          if (next.error) setAuthMessage(next.error);
          if (next.settings && !initialMethodApplied) {
            initialMethodApplied = true;
            setOtpMethod(next.settings.defaultMethod);
          }
        },
        onFailure: (failure: { message?: string; closeByUser?: boolean }) => {
          if (active && !failure.closeByUser && failure.message) setAuthMessage(failure.message);
        },
        onSuccess: (payload: Record<string, unknown>) => {
          // The core has already verified the OTP and torn down its captcha. Clear provider UI now,
          // before the server-side access-token validation or Supabase session exchange begins.
          removeCaptchaResidue(captchaContainerRef.current);
          void (async () => {
            const accessToken = verifiedAccessToken(payload);
            if (!accessToken || !customerSupabase) {
              setAuthMessage('MSG91 verified the request but did not return a usable session token. Please try again.');
              return;
            }
            setAuthBusy(true);
            setAuthMessage('Verification complete. Starting your secure customer session…');
            try {
              const response = await fetch('/api/msg91/session', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessToken }),
              });
              const result = await response.json().catch(() => ({}));
              if (!response.ok) throw new Error(result.error || 'Could not start your customer session.');
              const { error } = await customerSupabase.auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token });
              if (error) throw error;
              const phone = String(result.user?.phone || '');
              const email = String(result.user?.email || '');
              if (phone) setCustomerPhone(phone);
              if (email) setCustomerEmail(email);
              setSignedIn(true);
              setAuthMessage('');
              setShowLogin(false);
              setOtp('');
              if (loginForCheckoutRef.current) setShowCheckout(true);
              setLoginForCheckout(false);
            } catch (error) {
              setAuthMessage(error instanceof Error ? error.message : 'Could not finish customer sign-in.');
            } finally {
              setAuthBusy(false);
            }
          })();
        },
      });
      otpCoreRef.current = widget;
      void widget.load();
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Could not start MSG91 verification.');
    }
    return () => {
      active = false;
      if (otpCoreRef.current === widget) otpCoreRef.current = null;
      widget?.destroy();
      removeCaptchaResidue(captchaContainerRef.current);
    };
  }, [showLogin]);
  useEffect(() => {
    const client = customerSupabase;
    if (!client || !submittedOrder) return;
    let live = true;
    const refreshOrderStatus = async () => {
      const { data } = await client.from('customer_order_requests')
        .select('id, order_number, status, pharmacy_note, items, estimated_total')
        .eq('id', submittedOrder.id)
        .maybeSingle();
      if (live && data) setSubmittedOrder(data as SubmittedCustomerOrder);
    };
    void refreshOrderStatus();
    const interval = window.setInterval(() => { void refreshOrderStatus(); }, 15000);
    return () => { live = false; window.clearInterval(interval); };
  }, [submittedOrder?.id]);
  const submitCustomerOrder = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOrderMessage('');
    if (!customerSupabase) {
      setOrderMessage('Online order requests are not configured yet. Please contact the pharmacy directly.');
      return;
    }
    if (!cart.length) {
      setOrderMessage('Add products to your basket before placing an order.');
      return;
    }
    const orderPhone = normalizeCustomerPhone(customerPhone);
    if (!/^\+[1-9]\d{7,14}$/.test(orderPhone)) {
      setOrderMessage('Enter a valid mobile number so the pharmacy can contact you about this order.');
      return;
    }
    if (cart.some((line) => line.product.requiresPrescription) && !prescriptionFile) {
      setOrderMessage('Upload a valid prescription before requesting prescription-only medicines.');
      return;
    }
    if (fulfillmentMethod === 'delivery' && (deliveryCity.trim().toLowerCase() !== 'sullia' || deliveryPincode !== '574239')) {
      setOrderMessage('Home delivery is currently available only in Sullia, D.K. (PIN 574239). Choose pharmacy pickup for addresses outside this area.');
      return;
    }
    setPlacingOrder(true);
    try {
      let prescriptionPath: string | null = null;
      if (prescriptionFile) {
        const user = (await customerSupabase.auth.getUser()).data.user;
        if (!user) throw new Error('Please sign in again before uploading your prescription.');
        const safeName = prescriptionFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        prescriptionPath = `${user.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await customerSupabase.storage.from('customer-prescriptions').upload(prescriptionPath, prescriptionFile, { contentType: prescriptionFile.type, upsert: false });
        if (uploadError) throw new Error(uploadError.message.includes('Bucket not found') ? 'Prescription uploads are not enabled yet. The pharmacy administrator must apply the prescription setup migration.' : uploadError.message);
      }
      const { data, error } = await customerSupabase.rpc('submit_customer_order_with_options', {
        customer_name_input: customerName.trim(),
        customer_phone_input: orderPhone,
        fulfillment_method_input: fulfillmentMethod,
        prescription_path_input: prescriptionPath,
        delivery_address_input: fulfillmentMethod === 'delivery' ? deliveryAddress.trim() : 'Customer pickup at MedPoint Pharmacy',
        delivery_city_input: fulfillmentMethod === 'delivery' ? deliveryCity.trim() : 'Sullia',
        delivery_pincode_input: fulfillmentMethod === 'delivery' ? deliveryPincode : '574239',
        items_input: cart.map(({ product, quantity }) => ({
          product_id: product.id,
          quantity,
        })),
      });
      if (error) {
        const lowerMessage = error.message.toLowerCase();
        const message = lowerMessage.includes('submit_customer_order_with_options') || lowerMessage.includes('could not find the function')
          ? 'Prescription and fulfillment setup is not enabled yet. The pharmacy administrator must apply the latest Supabase order migrations.'
          : lowerMessage.includes('not enabled')
          ? 'The pharmacy has not enabled online order requests yet. Please contact the pharmacy directly.'
          : error.message;
        setOrderMessage(message);
        return;
      }
      const result = data as SubmittedCustomerOrder;
      setSubmittedOrder(result);
      setCart([]);
      setPrescriptionFile(null);
      setShowCheckout(false);
    } catch (error) {
      setOrderMessage(error instanceof Error ? error.message : 'Could not send your request. Please try again.');
    } finally {
      setPlacingOrder(false);
    }
  };
  const loadOrderHistory = async () => {
    if (!customerSupabase || !signedIn) {
      setLoginForCheckout(false);
      setShowLogin(true);
      return;
    }
    setShowOrderHistory(true);
    setHistoryBusy(true);
    setHistoryMessage('');
    const { data, error } = await customerSupabase.from('customer_order_requests')
      .select('id, order_number, status, fulfillment_method, items, estimated_total, pharmacy_note, created_at')
      .eq('customer_user_id', (await customerSupabase.auth.getUser()).data.user?.id || '')
      .order('created_at', { ascending: false }).limit(50);
    if (error) setHistoryMessage('Order history is not available yet. Please try again.');
    else setCustomerOrders((data || []) as SubmittedCustomerOrder[]);
    setHistoryBusy(false);
  };
  const reorderItems = (order: SubmittedCustomerOrder) => {
    const lines = (order.items || []).flatMap((item) => {
      const medicine = INITIAL_PRODUCTS.find((candidate) => candidate.id === item.product_id);
      const details = sampleProductById.get(item.product_id);
      const product = products.find((candidate) => candidate.id === item.product_id)
        || (medicine ? { id: medicine.id, name: medicine.name, category: details?.category || 'Medicines', description: details?.description || `${medicine.genericName} · ${medicine.form} · ${medicine.dosage}`, price: medicine.price, stock: medicine.stock, image: details?.image || '', requiresPrescription: medicine.requiresPrescription, source: 'medicine' as const } : undefined)
        || details;
      if (!product || product.stock < 1 || product.requiresPrescription) return [];
      return [{ product, quantity: Math.min(item.quantity, product.stock) }];
    });
    if (!lines.length) {
      setHistoryMessage('Those products are no longer available in the shop.');
      return;
    }
    setCart((current) => {
      const merged = new Map(current.map((line) => [line.product.id, line]));
      lines.forEach((line) => {
        const existing = merged.get(line.product.id);
        merged.set(line.product.id, { ...line, quantity: Math.min(line.product.stock, (existing?.quantity || 0) + line.quantity) });
      });
      return [...merged.values()];
    });
    setShowOrderHistory(false);
    setShowCart(true);
  };
  const respondToAlternative = async (productId: string, accept: boolean) => {
    const client = customerSupabase;
    if (!client || !submittedOrder || alternativeBusy) return;
    setAlternativeBusy(productId);
    const { error } = await client.rpc('respond_customer_order_alternative', {
      order_id_input: submittedOrder.id,
      product_id_input: productId,
      accept_input: accept,
    });
    if (error) {
      setOrderMessage(error.message.includes('respond_customer_order_alternative') || error.message.includes('Could not find the function')
        ? 'Order replacements are not enabled yet. Apply SUPABASE_ORDER_TRACKING_MIGRATION.sql in Supabase, then refresh the shop.'
        : error.message);
    } else {
      const { data } = await client.from('customer_order_requests')
        .select('id, order_number, status, pharmacy_note, items, estimated_total')
        .eq('id', submittedOrder.id)
        .maybeSingle();
      if (data) setSubmittedOrder(data as SubmittedCustomerOrder);
    }
    setAlternativeBusy(null);
  };
  const closeCustomerLogin = () => {
    otpCoreRef.current?.close();
    otpCoreRef.current = null;
    removeCaptchaResidue(captchaContainerRef.current);
    setShowLogin(false);
    setOtp('');
  };
  const requestCustomerOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthMessage('');
    if (!customerSupabase) {
      setAuthMessage('Customer sign-in is unavailable because Supabase is not configured for this app.');
      return;
    }
    const identifier = otpMethod === 'mobile' ? normalizeCustomerPhone(otpIdentifier) : otpIdentifier.trim().toLowerCase();
    if (otpMethod === 'mobile' && !/^\+[1-9]\d{7,14}$/.test(identifier)) {
      setAuthMessage('Enter a valid mobile number with country code, for example +91 98765 43210.');
      return;
    }
    if (otpMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      setAuthMessage('Enter a valid email address.');
      return;
    }
    const widget = otpCoreRef.current;
    if (!widget || !msg91State?.settings) {
      setAuthMessage('Loading secure verification settings. Please wait a moment and try again.');
      return;
    }
    setAuthBusy(true);
    try {
      if (otpMethod === 'mobile') setCustomerPhone(identifier);
      else setCustomerEmail(identifier);
      setOtpIdentifier(identifier);
      const result = await widget.send(identifier);
      if (!result.sent && result.reason === 'captcha-pending') setAuthMessage('Complete the captcha above to send your verification.');
      else if (!result.sent && result.reason !== 'busy') setAuthMessage(widget.getState().error || 'The verification could not be sent. Please try again.');
      if (result.sent) setResendUi({ status: 'idle', channel: '' });
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Could not send verification. Check your connection and try again.');
    } finally {
      setAuthBusy(false);
    }
  };
  const verifyCustomerOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthMessage('');
    if (!otpCoreRef.current || !msg91State?.settings) return;
    if (otp.length !== msg91State.settings.otpLength) {
      setAuthMessage(`Enter the ${msg91State.settings.otpLength}-digit code.`);
      return;
    }
    setAuthBusy(true);
    try {
      const result = await otpCoreRef.current.verify(otp);
      if (!result.verified) setAuthMessage(otpCoreRef.current?.getState().error || 'That code could not be verified. Try again or request another code.');
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Could not verify the code. Check your connection and try again.');
    } finally {
      setAuthBusy(false);
    }
  };
  const retryCustomerOtp = async (option: Msg91ResendOption) => {
    const widget = otpCoreRef.current;
    if (!widget || !msg91State || msg91State.verifyLocked || msg91State.resend.hidden) return;
    setCachedResendOptions((previous) => previous.length ? previous : [...msg91State.resend.options]);
    setResendUi({ status: 'sending', channel: option.name });
    setAuthMessage('');
    const result = await widget.retry(option.channel);
    const latest = widget.getState();
    if (result.resent) {
      setResendUi({ status: 'sent', channel: option.name });
      setAuthMessage('');
    } else {
      setResendUi({ status: 'failed', channel: option.name });
      setAuthMessage(latest.error || 'MSG91 could not resend the verification. Please choose a resend option to try again.');
      if (latest.verifyLocked || latest.resend.hidden) setCachedResendOptions([]);
    }
  };
  const products = useMemo<ShopProduct[]>(() => {
    const medicines: ShopProduct[] = INITIAL_PRODUCTS.map((medicine) => {
      const shopDetails = sampleProductById.get(medicine.id);
      return {
        id: medicine.id, name: medicine.name, category: shopDetails?.category || 'Medicines',
        description: shopDetails?.description || `${medicine.genericName} · ${medicine.form} · ${medicine.dosage}`,
        price: medicine.price, stock: medicine.stock, image: shopDetails?.image || '',
        requiresPrescription: medicine.requiresPrescription, source: 'medicine' as const,
      };
    }).filter((item) => item.stock > 0);
    const inventoryIds = new Set(medicines.map((medicine) => medicine.id));
    const catalog = [...medicines, ...sampleProducts.filter((product) => !inventoryIds.has(product.id))];
    const term = search.trim().toLowerCase();
    return catalog.filter((item) => (category === 'All' || item.category === category) && (!term || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(term)) && (priceFilter === 'any' || (priceFilter === 'under-100' && item.price < 100) || (priceFilter === '100-500' && item.price >= 100 && item.price <= 500) || (priceFilter === 'over-500' && item.price > 500)));
  }, [search, category, priceFilter]);
  const answerShopQuestion = (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question) return;
    const text = question.toLowerCase();
    const id = Date.now();
    let reply = 'I can help with finding products, pickup and delivery, order history, and prescription uploads. For other questions, please contact the MedPoint team.';

    if (/\b(dosage|dose|symptom|diagnos|treat|medicine for|what should i take|which medicine|side effect|fever|pain|rash|allerg)\b/.test(text)) {
      reply = 'I can’t diagnose symptoms or recommend a medicine or dose. Please ask a pharmacist or doctor. I can help you find a product by its name if you already know what you need.';
    } else if (/\b(order status|track|tracking|previous order|order history|my order)\b/.test(text)) {
      reply = signedIn ? 'Opening your order history. You can see the latest status and any pharmacy updates there.' : 'Please sign in with your mobile number first. Then you can open Order history to see your order status.';
      if (signedIn) void loadOrderHistory();
      else { setLoginForCheckout(false); setShowLogin(true); }
    } else if (/\b(prescription|prescribe|rx)\b/.test(text)) {
      reply = 'Add the prescription medicine to your basket, then upload a clear PDF, JPG, PNG, or WebP file (up to 8 MB) at checkout. The file is private and a MedPoint pharmacist must review it before confirming the request. I can’t review prescriptions or advise doses.';
    } else if (/\b(delivery|deliver|delivery area|pincode|pin code)\b/.test(text)) {
      reply = 'Delivery requests are currently limited to Sullia, D.K. (PIN 574239), with free delivery in the service area. The pharmacy confirms availability for each address. Choose pickup at checkout if delivery isn’t available for you.';
    } else if (/\b(pickup|pick up|collect|store address|shop address|location)\b/.test(text)) {
      reply = `You can choose “Pick up at pharmacy” at checkout. MedPoint is at ${PHARMACY_ADDRESS}.`;
    } else {
      const stopWords = new Set(['find', 'show', 'search', 'have', 'want', 'need', 'looking', 'for', 'please', 'product', 'products', 'item', 'items', 'shop', 'buy', 'get', 'some', 'can', 'you', 'the', 'with', 'about', 'where', 'what', 'how', 'much', 'price']);
      const terms = text.split(/[^a-z0-9]+/).filter((word) => word.length >= 3 && !stopWords.has(word));
      const productMatch = products.find((product) => terms.some((term) => product.name.toLowerCase().includes(term)));
      if (productMatch) {
        setCategory(productMatch.category);
        setSearch(productMatch.name);
        setHasSelectedCategory(true);
        window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
        reply = `I found “${productMatch.name}” in ${productMatch.category}. I’ve filtered the catalogue to show it. Tap the product card for details.`;
      } else {
        const matchedCategory = categories.find((item) => item !== 'All' && text.includes(item.toLowerCase()))
          || (/(\bsoap\b|\bcream\b|\bshampoo\b|\bskin\b)/.test(text) ? 'Personal care' : null)
          || (/(\bprotein\b|\boats\b|\bshake\b|\bbar\b)/.test(text) ? 'Protein' : null);
        if (matchedCategory) {
          setCategory(matchedCategory);
          setSearch('');
          setHasSelectedCategory(true);
          window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
          reply = `I’ve opened the ${matchedCategory} category. Browse the products shown there or tell me a product name to find it.`;
        } else if (/\b(hours|open|closing|timing)\b/.test(text)) {
          reply = 'The shop hours aren’t listed here yet. Please contact MedPoint directly to confirm today’s hours.';
        } else if (/\b(contact|pharmacist|help|person|human|staff)\b/.test(text)) {
          reply = 'For personal help, contact the MedPoint pharmacist or staff at the shop. I can show product categories, order steps, pickup, delivery, and prescription upload instructions.';
        }
      }
    }

    setChatMessages((current) => [...current, { id, role: 'user', text: question }, { id: id + 1, role: 'assistant', text: reply }]);
    setChatDraft('');
  };
  const total = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const add = (product: ShopProduct) => setCart((previous) => {
    const existing = previous.find((line) => line.product.id === product.id);
    return existing
      ? previous.map((line) => line.product.id === product.id ? { ...line, quantity: Math.min(line.quantity + 1, product.stock) } : line)
      : [...previous, { product, quantity: 1 }];
  });
  const updateQuantity = (productId: string, delta: number) => setCart((previous) => previous
    .map((line) => line.product.id === productId ? { ...line, quantity: line.quantity + delta } : line)
    .filter((line) => line.quantity > 0));
  const otpSettings = msg91State?.settings;
  const otpStage = msg91State?.phase === 'code';
  const resendCanRetry = Boolean(otpSettings && msg91State && !msg91State.verifyLocked && !msg91State.resend.hidden && msg91State.resend.used < otpSettings.retryCount);
  const resendChoices = msg91State?.resend.options.length
    ? msg91State.resend.options
    : resendUi.status === 'failed' && resendCanRetry ? cachedResendOptions : [];

  return <div className="customer-shop min-h-screen bg-slate-50 text-slate-900">
    <header className="customer-shop-header shop-header-enter sticky top-0 z-20 border-b border-slate-100 bg-white/95 backdrop-blur">
      <div className="shop-header-top flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
        <a href="#top" className="shop-logo-link flex items-center gap-3" aria-label="MedPoint home"><span className="shop-logo-mark flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-700 text-white"><Cross size={20}/></span><div><p className="shop-wordmark font-bold tracking-tight">MedPoint</p><p className="shop-tagline text-xs">Your neighbourhood pharmacy</p></div></a>
        <nav className="shop-main-nav hidden items-center gap-6 text-sm font-medium text-slate-600 lg:flex"><a href="#top" className="hover:text-teal-700">Home</a><a href="#about" className="hover:text-teal-700">About us</a><a href="#categories" onClick={(event) => { event.preventDefault(); document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="hover:text-teal-700">Categories</a><a href="#products" onClick={(event) => { event.preventDefault(); setCategory('All'); setHasSelectedCategory(true); window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }} className="hover:text-teal-700">Products</a><a href="#contact" className="hover:text-teal-700">Contact</a></nav>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => { setPincodeDraft(savedPincode); setPincodeMessage(''); setShowPincodePrompt(true); }} aria-label={savedPincode ? `Change delivery PIN ${savedPincode}` : 'Enter delivery PIN'} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-teal-300 hover:text-teal-800 sm:gap-2 sm:px-3 sm:text-sm"><MapPin size={16} className="shrink-0 text-teal-700"/><span>{savedPincode ? savedPincode : 'Enter PIN'}</span>{savedPincode && <span className={`hidden rounded-full px-2 py-0.5 text-[10px] sm:inline ${savedPincode === '574239' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{savedPincode === '574239' ? 'Delivery' : 'Pickup'}</span>}</button>
          {signedIn && <button onClick={() => void loadOrderHistory()} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:border-teal-300 hover:text-teal-800">My orders</button>}
          <button onClick={() => { setLoginForCheckout(false); setOtp(''); setAuthMessage(''); setShowLogin(true); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:border-teal-300 hover:text-teal-800"><User size={17}/><span className="hidden sm:inline">{signedIn ? (customerPhone || customerEmail || 'Account') : 'Login'}</span></button>
          <button aria-label={`Open basket, ${itemCount} items`} onClick={() => setShowCart(!showCart)} className="relative inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"><ShoppingBag size={17}/><span className="shop-action-label">Basket</span><span className="rounded-full bg-white/20 px-1.5 text-xs">{itemCount}</span></button>
        </div>
      </div>
      <nav className="shop-mobile-nav" aria-label="Shop sections">
        <a href="#top">Home</a><a href="#about">About</a><a href="#categories" onClick={(event) => { event.preventDefault(); document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Categories</a><a href="#products" onClick={(event) => { event.preventDefault(); setCategory('All'); setHasSelectedCategory(true); window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }}>Products</a><a href="#contact">Contact</a>
      </nav>
    </header>
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-7 sm:py-10">
      <section id="top" className="shop-hero-enter pharmacy-hero relative isolate overflow-hidden rounded-[28px] border border-slate-100 bg-white px-6 py-8 shadow-sm sm:px-10 sm:py-10">
        <div className="pharmacy-hero-copy"><span className="hero-eyebrow inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-teal-800"><HeartPulse size={14}/>CARE TODAY FOR A BRIGHTER TOMORROW</span>
          <h1 className="shop-title-enter mt-5 text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl">Your Health,<br className="hidden sm:block"/> Our <span className="hero-priority">Priority.</span></h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">Shop pharmacy essentials, personal care and wellness products for your everyday needs.</p>
          <div className="shop-trust-points"><span><ShieldCheck size={17}/>Trusted everyday care</span><span><Stethoscope size={17}/>Pharmacist support</span><span><HeartPulse size={17}/>Wellness essentials</span></div>
          <div className="relative mt-6 max-w-xl"><Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search medicines and health essentials" className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm shadow-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"/></div>
          <div className="mt-5 flex flex-wrap items-center gap-3"><a href="#catalog" className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-teal-800">Shop now <span aria-hidden="true">→</span></a><a href="#why-medpoint" className="hero-how-link"><ShieldCheck size={16}/> Why MedPoint</a></div>
        </div>
        <div className="pharmacy-hero-photo"><img src="https://images.unsplash.com/photo-1581056771107-24ca5f033842?auto=format&fit=crop&w=1200&q=85" alt="Doctor speaking with a patient"/></div>
      </section>
      <section className="shop-delivery-info shop-scroll-reveal" aria-labelledby="shop-delivery-heading">
        <div className="shop-delivery-heading"><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Local delivery</p><h2 id="shop-delivery-heading" className="mt-1 text-xl font-bold tracking-tight text-slate-900">Delivery & order updates</h2></div>
        <div className="shop-delivery-grid">
          <article><span><MapPin size={18}/></span><div><strong>Service area</strong><p>Sullia, D.K. The pharmacy will confirm delivery availability for your address.</p></div></article>
          <article><span><Truck size={18}/></span><div><strong>Delivery fee</strong><p>Free delivery in the Sullia service area.</p></div></article>
          <article><span><Clock3 size={18}/></span><div><strong>Order status</strong><p>Add products to your basket and submit your delivery details. Stock is checked against the staff inventory before the request is sent to the pharmacy.</p></div></article>
        </div>
      </section>
      <section id="catalog" className="shop-scroll-reveal space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Explore the catalogue</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Shop by category</h2></div><button onClick={() => { setCategory('All'); setHasSelectedCategory(true); }} className="text-sm font-semibold text-teal-800 hover:underline">View all products</button></div>
        <div id="categories" className="shop-category-grid scroll-mt-32">{categories.map((item) => { const Icon = item === 'All' ? LayoutGrid : item === 'Medicines' ? Pill : item === 'Protein' ? Dumbbell : item === 'Personal care' ? Sparkles : item === 'Hair care' ? Droplets : item === 'Oral care' ? Smile : item === 'Medical supplies' || item === 'Health devices' ? Stethoscope : HeartPulse; return <button key={item} onClick={() => { setCategory(item); setHasSelectedCategory(true); window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }} aria-pressed={hasSelectedCategory && category === item} className={`shop-category-tile ${item === 'Vitamins & nutrition' ? 'shop-category-vitamins' : ''} ${hasSelectedCategory && category === item ? 'is-selected' : ''}`}><span className="shop-category-icon"><Icon size={20}/></span><span className="shop-category-copy"><strong>{item === 'All' ? 'All products' : item}</strong><small>Browse collection</small></span><span className="shop-category-arrow" aria-hidden="true">↗</span></button>; })}</div>
        <div className="shop-benefits-strip"><div><span><Pill size={18}/></span><p><strong>Everyday medicines</strong><small>Helpful essentials</small></p></div><div><span><Sparkles size={18}/></span><p><strong>Personal care</strong><small>For your daily routine</small></p></div><div><span><HeartPulse size={18}/></span><p><strong>Wellness</strong><small>Daily health support</small></p></div><div><span><Stethoscope size={18}/></span><p><strong>Home health</strong><small>Care and comfort at home</small></p></div></div>
        {hasSelectedCategory && <div className="shop-product-showcase shop-scroll-reveal">
        <div id="products" className="flex flex-wrap items-end justify-between gap-3 pt-2"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Popular at MedPoint</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{category === 'All' ? 'Popular products' : category}</h2></div><p className="text-sm text-slate-500">{products.length} products</p></div>
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_220px]"><label className="relative block"><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, category, or pack size" className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3 text-sm !text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label><label className="flex items-center gap-2 text-sm font-medium text-slate-600">Price<select value={priceFilter} onChange={(event) => setPriceFilter(event.target.value as PriceFilter)} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm !text-slate-900"><option value="any">Any price</option><option value="under-100">Under ₹100</option><option value="100-500">₹100–₹500</option><option value="over-500">Over ₹500</option></select></label></div>
        <div className="shop-featured-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product, index) => <article key={product.id} role="button" tabIndex={0} aria-label={`View details for ${product.name}`} onClick={() => setSelectedProduct(product)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedProduct(product); } }} style={{ animationDelay: `${Math.min(index, 10) * 55}ms` }} className="customer-product-card shop-card-enter group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-slate-900/5 focus:outline-none focus:ring-2 focus:ring-teal-600">
            {product.image && <div className="relative flex h-48 items-center justify-center overflow-hidden bg-slate-50"><img src={product.image} alt={product.name} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]"/><span className={`product-category-label absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-sm ${product.category === 'Vitamins & nutrition' ? 'vitamins-category-label' : ''} ${product.category === 'Medicines' ? 'medicine-category-label' : ''}`}>{product.category}</span>{product.requiresPrescription && <span className="absolute right-3 top-3 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">Prescription required</span>}</div>}
            <div className="flex flex-1 flex-col p-4">{!product.image && <div className="mb-3 flex items-center justify-between gap-2"><span className={`product-category-label w-fit rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ${product.category === 'Vitamins & nutrition' ? 'vitamins-category-label' : ''} ${product.category === 'Medicines' ? 'medicine-category-label' : ''}`}>{product.category}</span>{product.requiresPrescription && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">Prescription required</span>}</div>}<h3 className="font-semibold leading-5 text-slate-900">{product.name}</h3><p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{product.description}</p>{getMedicinePackDetails(product) && <p className="mt-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-900"><strong>Pack size:</strong> {getMedicinePackDetails(product)}</p>}<span className="mt-2 w-fit text-xs font-semibold text-teal-800">View product details →</span><div className="mt-auto flex items-center justify-between gap-2 pt-4"><strong className="text-lg text-teal-800">₹{product.price.toFixed(2)}</strong>{product.requiresPrescription ? <span className="max-w-32 rounded-xl bg-amber-50 px-3 py-2 text-right text-xs font-semibold text-amber-900">Prescription required</span> : <button onClick={(event) => { event.stopPropagation(); add(product); }} className="inline-flex items-center gap-1 rounded-xl bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"><Plus size={15}/>Add</button>}</div></div>
          </article>)}
          {products.length === 0 && <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">No products match. Try another search or category.</p>}
        </div>
        </div>}
      </section>
      <section id="offers" className="shop-offers-section shop-scroll-reveal">
        <div className="shop-offers-heading"><div><p>OFFERS & EVERYDAY VALUE</p><h2>Good care, made easier.</h2><span>Local delivery and helpful pharmacy support from MedPoint.</span></div><span className="shop-offers-badge">LOCAL OFFER</span></div>
        <div className="shop-offers-grid">
          <article><span className="shop-offer-icon"><Truck size={20}/></span><div><small>FREE LOCAL DELIVERY</small><strong>On orders in Sullia</strong><p>Delivery availability is confirmed with your order.</p></div></article>
          <article><span className="shop-offer-icon"><HeartPulse size={20}/></span><div><small>EVERYDAY ESSENTIALS</small><strong>Browse care by category</strong><p>Find medicines, wellness, personal care and more.</p></div></article>
          <article><span className="shop-offer-icon"><Stethoscope size={20}/></span><div><small>PHARMACIST SUPPORT</small><strong>Need help choosing?</strong><p>Ask MedPoint staff about product availability and offers.</p></div></article>
        </div>
        <button onClick={() => { setCategory('All'); setHasSelectedCategory(true); window.setTimeout(() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }} className="shop-offers-cta">Explore products <span aria-hidden="true">→</span></button>
      </section>
      <section id="why-medpoint" className="shop-info-section shop-scroll-reveal" aria-labelledby="why-medpoint-heading">
        <div className="shop-info-heading"><p>WHY MEDPOINT</p><h2 id="why-medpoint-heading">Care that’s close and convenient.</h2><span>Everyday pharmacy support from your neighbourhood team.</span></div>
        <div className="shop-value-grid">
          <article><span><ShieldCheck size={21}/></span><div><h3>Trusted pharmacy care</h3><p>Browse everyday health essentials with pharmacist support when you need it.</p></div></article>
          <article><span><ShoppingBag size={21}/></span><div><h3>Easy online ordering</h3><p>Choose products from the catalogue and send an order request from home.</p></div></article>
          <article><span><Truck size={21}/></span><div><h3>Free local delivery</h3><p>Delivery is free in the Sullia service area, subject to address confirmation.</p></div></article>
          <article><span><Stethoscope size={21}/></span><div><h3>Helpful pharmacist support</h3><p>Ask the MedPoint team about product availability and medicine guidance.</p></div></article>
        </div>
      </section>
      <section id="healthy-life" className="shop-health-section shop-scroll-reveal" aria-labelledby="healthy-life-heading">
        <div className="shop-health-heading"><p>INFORMATION YOU CAN USE</p><h2 id="healthy-life-heading">Small steps for a healthier life.</h2><span>Simple reminders for everyday wellbeing.</span></div>
        <div className="shop-health-grid">
          <article><span><Pill size={20}/></span><div><h3>Use medicines as directed</h3><p>Follow the label or your clinician’s instructions. Ask a pharmacist if anything is unclear.</p></div></article>
          <article><span><Droplets size={20}/></span><div><h3>Keep water within reach</h3><p>Drink water regularly through the day, unless your healthcare professional has advised a fluid limit.</p></div></article>
          <article><span><HeartPulse size={20}/></span><div><h3>Make time for routine care</h3><p>For symptoms that concern you, contact a qualified healthcare professional for advice.</p></div></article>
        </div>
        <a href="#contact" className="shop-health-link">Contact MedPoint <span aria-hidden="true">→</span></a>
      </section>
      <section id="about" className="pharmacy-about-card shop-scroll-reveal">
        <div className="pharmacy-about-art"><img src="https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=1000&q=85" alt="Everyday pharmacy medicines and health essentials" loading="lazy"/><span className="about-photo-badge"><Cross size={17}/>Care you can count on</span></div>
        <div className="pharmacy-about-copy"><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">About MedPoint</p><h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Committed to everyday care.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">Find medicines, personal care, wellness and home health essentials in one convenient place. Need a prescription product? Our catalogue will guide you to ask a pharmacist.</p><a href="#catalog" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">Browse categories <span aria-hidden="true">↗</span></a></div>
      </section>
    </main>
      <footer id="contact" className="pharmacy-footer shop-scroll-reveal">
        <div className="pharmacy-footer-main"><div className="pharmacy-footer-brand"><a href="#top" className="flex items-center gap-3"><span className="shop-footer-logo-mark flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white"><Cross size={22}/></span><span><strong className="shop-footer-wordmark">MedPoint</strong><small>Your neighbourhood pharmacy</small></span></a><p>Everyday pharmacy, personal care and wellness essentials in one convenient shop.</p><p><strong>Visit us:</strong> {PHARMACY_ADDRESS}</p></div><div className="pharmacy-footer-links"><strong>Shop</strong><a href="#top">Home</a><a href="#categories">Shop by category</a><a href="#products">Featured products</a></div><div className="pharmacy-footer-links"><strong>Care information</strong><a href="#about">About MedPoint</a><a href="#catalog">Prescription products</a><span>Ask a pharmacist when a product requires prescription review.</span></div><div className="pharmacy-footer-links"><strong>Online orders</strong><span>The pharmacy reviews every request and confirms availability and final pricing.</span><span>Payment is arranged with the pharmacy; checkout does not collect payment.</span></div></div>
        <div className="pharmacy-footer-bottom"><span>© {new Date().getFullYear()} MedPoint</span><span>Prescription medicines require pharmacist review. Product images are illustrative.</span></div>
      </footer>
    {showCart && <div className="shop-overlay-enter fixed inset-0 z-40 flex justify-end bg-slate-900/40" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCart(false); }}>
      <aside className="shop-cart-panel-enter flex h-full w-full max-w-md flex-col bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-200 p-5"><div><h2 className="font-semibold text-slate-900">Your basket</h2><p className="mt-1 text-xs text-slate-500">{cart.length} item type(s)</p></div><button onClick={() => setShowCart(false)} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">Close</button></div>
        <div className="flex-1 space-y-3 overflow-y-auto p-5">{cart.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Your basket is empty.</p> : cart.map((line) => <div key={line.product.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{line.product.name}</p><p className="mt-1 text-xs text-slate-500">₹{line.product.price.toFixed(2)} {line.product.category === 'Medicines' ? 'per pack' : 'each'}</p><p className="text-xs text-slate-500">Quantity: {line.quantity} {line.product.category === 'Medicines' ? 'pack(s)' : 'item(s)'}</p></div><div className="flex items-center gap-2"><button aria-label="Remove one" onClick={() => updateQuantity(line.product.id, -1)} className="rounded-md border p-1"><Minus size={14}/></button><span className="w-4 text-center text-sm">{line.quantity}</span><button aria-label="Add one" onClick={() => updateQuantity(line.product.id, 1)} className="rounded-md border p-1"><Plus size={14}/></button><button aria-label="Remove item" onClick={() => setCart((previous) => previous.filter((item) => item.product.id !== line.product.id))} className="ml-1 p-1 text-rose-600"><Trash2 size={15}/></button></div></div>)}</div>
        <div className="space-y-3 border-t border-slate-200 p-5"><div className="flex justify-between font-semibold text-slate-900"><span>Estimated total</span><span>₹{total.toFixed(2)}</span></div><button disabled={cart.length === 0} onClick={() => { setShowCart(false); if (signedIn) setShowCheckout(true); else { setLoginForCheckout(true); setShowLogin(true); } }} className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300">{signedIn ? 'Continue to checkout' : 'Login to continue'}</button><p className="text-xs leading-5 text-slate-500">Verify your phone or email securely through MSG91. Order requests are stored securely and remain pending until pharmacy staff confirm them.</p></div>
      </aside>
    </div>}
    {showLogin && <div className="shop-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCustomerLogin(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="customer-login-title" className="customer-login-dialog shop-modal-enter relative w-full max-w-md rounded-[26px] border border-slate-200 bg-white px-6 pb-7 pt-9 text-slate-900 shadow-2xl sm:px-9 sm:pb-9">
        <button aria-label="Close login" onClick={closeCustomerLogin} className="absolute right-4 top-4 rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"><X size={22}/></button>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#c8f169] text-[#152018]"><ShieldCheck size={24}/></div>
        <p className="customer-login-kicker text-sm font-bold text-teal-800">Secure customer sign-in</p>
        <h2 id="customer-login-title" className="customer-login-title mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">Welcome to MedPoint</h2>
        <p className="customer-login-description mt-2 text-base leading-6 text-slate-600">{otpStage && otpSettings?.isMagicLink ? `We sent a secure sign-in link to ${msg91State?.identifier || otpIdentifier}. Open it to continue.` : otpStage ? `Enter the verification code sent to ${msg91State?.identifier || otpIdentifier}.` : 'Verify your phone or email to continue shopping and place an order.'}</p>
        {msg91State?.phase === 'loading' && <p role="status" className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">Loading secure verification settings…</p>}
        {msg91State?.phase === 'load-error' && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{msg91State.error || 'Could not load MSG91 settings. Close and reopen this window to try again.'}</p>}
        {/* Keep this light-DOM target mounted before load() resolves, as the vendor core renders into it. */}
        <div ref={captchaContainerRef} hidden={msg91State?.phase !== 'identifier' || !msg91State || msg91State.captcha.provider === 'none'} className="customer-login-captcha mx-auto mt-4 flex min-h-0 justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 [&:empty]:hidden"/>
        {msg91State?.phase === 'identifier' && <form onSubmit={requestCustomerOtp} className="mt-5 space-y-4">
          {otpSettings?.showMobile && otpSettings.showEmail && <div className="customer-login-methods grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1"><button type="button" aria-pressed={otpMethod === 'mobile'} onClick={() => { setOtpMethod('mobile'); setOtpIdentifier(''); setAuthMessage(''); }} className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${otpMethod === 'mobile' ? 'bg-[#c8f169] text-[#142018]' : 'text-slate-700 hover:bg-white'}`}>Mobile</button><button type="button" aria-pressed={otpMethod === 'email'} onClick={() => { setOtpMethod('email'); setOtpIdentifier(''); setAuthMessage(''); }} className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${otpMethod === 'email' ? 'bg-[#c8f169] text-[#142018]' : 'text-slate-700 hover:bg-white'}`}>Email</button></div>}
          <label className="customer-login-label block text-base font-semibold text-slate-800">{otpMethod === 'mobile' ? 'Mobile number' : 'Email address'}<input required type={otpMethod === 'mobile' ? 'tel' : 'email'} value={otpIdentifier} onChange={(event) => setOtpIdentifier(event.target.value)} autoComplete={otpMethod === 'mobile' ? 'tel' : 'email'} placeholder={otpMethod === 'mobile' ? '+91 98765 43210' : 'you@example.com'} className="customer-login-input mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 !text-slate-900 caret-slate-900 outline-none placeholder:text-slate-500 focus:border-teal-700 focus:ring-2 focus:ring-teal-100"/></label>
          {msg91State.truecaller.status === 'in-progress' && <p role="status" className="rounded-xl border border-[#c8f169]/25 bg-[#c8f169]/10 p-3 text-sm text-[#e7f5c2]">Checking if Truecaller can verify this number…</p>}
          {msg91State.captcha.awaitingUser && <p className="text-xs text-slate-300">Complete the security check above to continue.</p>}
          {authMessage && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 p-3 text-sm text-rose-200">{authMessage}</p>}
          {msg91State.warnings.map((warning, index) => <p key={index} className="text-xs text-amber-200">{warning}</p>)}
          <button type="submit" disabled={authBusy || msg91State.busy || !otpSettings} className="w-full rounded-xl bg-[#c8f169] px-5 py-3.5 font-bold text-[#142018] shadow-lg shadow-black/20 transition hover:bg-[#d8ff85] disabled:cursor-wait disabled:opacity-50">{authBusy || msg91State.busy ? 'Please wait…' : 'Send verification'}</button>
          <p className="customer-login-note text-center text-sm leading-5 text-slate-600">A secure one-time verification will be sent using the method enabled for this shop.</p>
        </form>}
        {otpStage && <div className="mt-5 space-y-4">
          {otpSettings?.isMagicLink ? <div className="rounded-xl border border-[#c8f169]/20 bg-[#c8f169]/10 p-4 text-sm leading-6 text-[#e7f5c2]">No code is needed. Follow the sign-in link we sent. You can request another link after the timer ends.</div> : <form onSubmit={verifyCustomerOtp} className="space-y-4">
            <label className="block text-sm font-medium text-slate-200">One-time code<input required type="text" inputMode="numeric" pattern={`[0-9]{${otpSettings?.otpLength || 1}}`} maxLength={otpSettings?.otpLength || undefined} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, otpSettings?.otpLength || 12))} autoComplete="one-time-code" placeholder={`Enter ${otpSettings?.otpLength || ''}-digit code`} className="mt-2 w-full rounded-xl border border-white/15 bg-[#0b1311] px-4 py-3.5 !text-white caret-white text-center text-xl tracking-[0.45em] outline-none placeholder:text-slate-500 placeholder:text-sm placeholder:tracking-normal focus:border-[#c8f169] focus:ring-2 focus:ring-[#c8f169]/20"/></label>
            {authMessage && resendUi.status !== 'failed' && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 p-3 text-sm text-rose-200">{authMessage}</p>}
            <button type="submit" disabled={authBusy || msg91State.busy || msg91State.verifyLocked} className="w-full rounded-xl bg-[#c8f169] px-5 py-3.5 font-bold text-[#142018] shadow-lg transition hover:bg-[#d8ff85] disabled:cursor-wait disabled:opacity-50">{authBusy || msg91State.busy ? 'Verifying…' : 'Verify and continue'}</button>
          </form>}
          {!otpSettings?.isMagicLink && <button type="button" disabled={authBusy || msg91State.busy} onClick={() => { setOtp(''); setAuthMessage(''); setCachedResendOptions([]); setResendUi({ status: 'idle', channel: '' }); otpCoreRef.current?.load(); }} className="w-full py-1 text-sm font-semibold text-slate-300 hover:text-[#c8f169]">Change contact</button>}
          {msg91State.verifyLocked && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 p-3 text-sm text-rose-200">Verification is locked after too many attempts. Start again with your contact details.</p>}
          {resendUi.status === 'sent' && <p role="status" className="text-center text-sm text-[#d8f5a1]">Resent by {resendUi.channel}{msg91State.resend.secondsLeft > 0 ? ` · try again in ${msg91State.resend.secondsLeft}s` : ''}.</p>}
          {resendUi.status === 'failed' && resendCanRetry && authMessage && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 p-3 text-sm text-rose-200">{authMessage} Choose a resend option to retry.</p>}
          {msg91State.resend.secondsLeft > 0 && <p className="text-center text-sm text-slate-400">You can request another verification in {msg91State.resend.secondsLeft}s</p>}
          {msg91State.resend.hidden && <p className="text-center text-xs text-slate-500">No more resend attempts are available for this request.</p>}
          {msg91State.resend.secondsLeft === 0 && resendCanRetry && resendChoices.length > 0 && <div className="space-y-2"><p className="text-center text-xs font-semibold uppercase tracking-wider text-slate-400">Resend using</p><div className="flex flex-wrap justify-center gap-2">{resendChoices.map((option) => <button key={option.channel} type="button" disabled={authBusy || msg91State.busy || resendUi.status === 'sending'} onClick={() => void retryCustomerOtp(option)} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-[#c8f169]/60 hover:bg-[#c8f169]/10 disabled:cursor-wait disabled:opacity-50">{resendUi.status === 'sending' ? 'Sending…' : option.name}</button>)}</div></div>}
          {authMessage && resendUi.status !== 'failed' && !(otpSettings?.isMagicLink) && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 p-3 text-sm text-rose-200">{authMessage}</p>}
        </div>}
        {msg91State?.phase === 'verified' && <div className="mt-5 space-y-3"><p role={authMessage ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm leading-6 ${authMessage ? 'border border-rose-400/30 bg-rose-950/40 text-rose-200' : 'border border-[#c8f169]/20 bg-[#c8f169]/10 text-[#e7f5c2]'}`}>{authMessage || 'Contact verified. Finishing secure sign-in…'}</p>{authMessage && <button type="button" disabled={authBusy} onClick={() => { setOtp(''); setOtpIdentifier(''); setAuthMessage(''); setCachedResendOptions([]); setResendUi({ status: 'idle', channel: '' }); otpCoreRef.current?.load(); }} className="w-full rounded-xl bg-[#c8f169] px-5 py-3 font-bold text-[#142018] disabled:opacity-50">Start again</button>}</div>}
        {!['loading', 'load-error', 'identifier', 'code', 'verified'].includes(msg91State?.phase || '') && <p role="status" className="mt-5 text-center text-sm text-slate-300">Preparing secure verification…</p>}
      </section>
    </div>}
    {showCheckout && <div className="shop-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCheckout(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="checkout-title" className="shop-modal-enter w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Place your order</p><h2 id="checkout-title" className="mt-2 text-2xl font-bold text-slate-900">Choose pickup or delivery</h2><p className="mt-1 text-sm text-slate-500">Signed in as: {customerPhone || customerEmail}</p></div><button aria-label="Close checkout" onClick={() => setShowCheckout(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
        <form onSubmit={submitCustomerOrder}>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1"><button type="button" aria-pressed={fulfillmentMethod === 'pickup'} onClick={() => setFulfillmentMethod('pickup')} className={`rounded-xl px-3 py-3 text-sm font-semibold ${fulfillmentMethod === 'pickup' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}>Pick up at pharmacy</button><button type="button" aria-pressed={fulfillmentMethod === 'delivery'} onClick={() => setFulfillmentMethod('delivery')} className={`rounded-xl px-3 py-3 text-sm font-semibold ${fulfillmentMethod === 'delivery' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}>Home delivery</button></div>
        {cart.some((line) => line.product.requiresPrescription) && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><strong>Prescription review required.</strong> Attach a clear photo or PDF; a pharmacist must review it before confirming these medicines.<label className="mt-2 block text-xs font-semibold">Prescription file (PDF, JPG, PNG or WebP; max 8 MB)<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0] || null; setPrescriptionFile(file && file.size <= 8 * 1024 * 1024 && ['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type) ? file : null); if (file && (file.size > 8 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type))) setOrderMessage('Choose a PDF, JPG, PNG or WebP file smaller than 8 MB.'); }} className="mt-1 block w-full rounded-lg border border-amber-300 bg-white p-2 text-xs text-slate-800"/></label>{prescriptionFile && <p className="mt-1 text-xs">Selected: {prescriptionFile.name}</p>}</div>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">Full name<input required value={customerName} onChange={(event) => setCustomerName(event.target.value)} autoComplete="name" placeholder="Name for order" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 !text-black caret-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label><label className="text-sm font-medium text-slate-700">Mobile number for the pharmacy<input required type="tel" readOnly={Boolean(customerPhone)} value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} autoComplete="tel" placeholder="+91 98765 43210" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 !text-black caret-black read-only:cursor-not-allowed"/></label>{fulfillmentMethod === 'delivery' && <><label className="text-sm font-medium text-slate-700 sm:col-span-2">Delivery address<input required value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} autoComplete="street-address" placeholder="House / street / area" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 !text-black caret-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label><label className="text-sm font-medium text-slate-700">City<input required value={deliveryCity} onChange={(event) => setDeliveryCity(event.target.value)} autoComplete="address-level2" placeholder="Sullia" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 !text-black caret-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label><label className="text-sm font-medium text-slate-700">PIN code<input required inputMode="numeric" maxLength={6} value={deliveryPincode} onChange={(event) => setDeliveryPincode(event.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="postal-code" placeholder="6-digit PIN code" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 !text-black caret-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label></>}</div>
        <div className="mt-5 max-h-56 space-y-3 overflow-y-auto">{cart.map((line) => <div key={line.product.id} className="flex justify-between gap-4 border-b border-slate-100 pb-3 text-sm"><span className="text-slate-700">{line.product.name} × {line.quantity}</span><strong className="whitespace-nowrap text-slate-900">₹{(line.product.price * line.quantity).toFixed(2)}</strong></div>)}</div>
        <div className="mt-4 flex justify-between text-lg font-bold text-slate-900"><span>Estimated total</span><span>₹{total.toFixed(2)}</span></div>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">{fulfillmentMethod === 'delivery' ? <><p><strong>Delivery area:</strong> Sullia, D.K. Delivery requests outside this service area cannot be submitted.</p><p className="mt-1"><strong>Delivery fee:</strong> Free within the service area.</p></> : <p><strong>Pickup:</strong> Collect from MedPoint Pharmacy, Opp. KSRTC Bus Stand, Sullia, D.K.</p>}<p className="mt-1">Live stock and the staff-set price are checked when you place the request. No payment is collected and stock is not reserved until staff confirms with you.</p></div>
        {orderMessage && <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{orderMessage}</p>}
        <button type="submit" disabled={placingOrder || cart.length === 0} className="mt-4 w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60">{placingOrder ? 'Placing order…' : 'Place order request'}</button>
        <button type="button" onClick={() => { setShowCheckout(false); setShowCart(true); }} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Back to basket</button>
        </form>
      </section>
    </div>}
    {showOrderHistory && <div className="shop-overlay-enter fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowOrderHistory(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="order-history-title" className="shop-modal-enter max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:p-6"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Your MedPoint account</p><h2 id="order-history-title" className="mt-1 text-2xl font-bold text-slate-900">Order history</h2></div><button aria-label="Close order history" onClick={() => setShowOrderHistory(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
        <div className="max-h-[65vh] space-y-3 overflow-y-auto p-5 sm:p-6">{historyBusy ? <p className="py-8 text-center text-sm text-slate-500">Loading your orders…</p> : customerOrders.length ? customerOrders.map((order) => <article key={order.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{order.order_number}</p><p className="mt-1 text-xs text-slate-500">{order.created_at ? new Date(order.created_at).toLocaleString() : ''} · {order.fulfillment_method === 'pickup' ? 'Pickup' : 'Delivery'}</p></div><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">{customerOrderStatusLabels[order.status]}</span></div><p className="mt-3 text-sm text-slate-700">{(order.items || []).map((item) => `${item.name} × ${item.quantity}`).join(' · ')}</p><div className="mt-3 flex items-center justify-between gap-3"><strong className="text-slate-900">₹{Number(order.estimated_total || 0).toFixed(2)}</strong><button onClick={() => reorderItems(order)} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">Add items again</button></div></article>) : <p className="py-8 text-center text-sm text-slate-500">No previous orders yet. Your completed requests will appear here.</p>}{historyMessage && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{historyMessage}</p>}</div>
      </section>
    </div>}
    {selectedProduct && <div className="shop-overlay-enter fixed inset-0 z-[52] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="product-details-title" className="shop-modal-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="relative flex h-64 items-center justify-center bg-slate-50 sm:h-80">{selectedProduct.image ? <img src={selectedProduct.image} alt={selectedProduct.name} className="h-full w-full object-contain"/> : <div className="flex h-full w-full items-center justify-center text-teal-700"><Pill size={64} strokeWidth={1.2}/></div>}<button aria-label="Close product details" onClick={() => setSelectedProduct(null)} className="absolute right-4 top-4 rounded-full bg-white/95 p-2 text-slate-700 shadow hover:bg-white"><X size={18}/></button><span className="absolute bottom-3 left-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow">{selectedProduct.category}</span></div>
        <div className="p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Product details</p><h2 id="product-details-title" className="mt-2 text-2xl font-bold text-slate-900">{selectedProduct.name}</h2><p className="mt-3 text-sm leading-6 text-slate-600">{selectedProduct.description}</p><div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4"><strong className="text-2xl text-teal-800">₹{selectedProduct.price.toFixed(2)}</strong><span className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedProduct.stock > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{selectedProduct.stock > 0 ? 'Available to request' : 'Currently unavailable'}</span></div><div className="mt-5"><h3 className="font-semibold text-slate-900">Pack and product information</h3>{getMedicinePackDetails(selectedProduct) && <p className="mt-1 text-sm text-slate-700"><strong>Pack size:</strong> {getMedicinePackDetails(selectedProduct)}</p>}<p className="mt-1 text-sm leading-6 text-slate-600">{selectedProduct.category === 'Medicines' ? 'Basket quantity counts packs, not individual tablets or capsules.' : selectedProduct.description} Product availability and final price are confirmed by MedPoint staff when they review your order.</p></div>{selectedProduct.requiresPrescription && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><strong>Prescription required</strong><p>A pharmacist must review your prescription before confirming this medicine. Upload a clear photo or PDF during checkout.</p></div>}<div className="mt-6 flex gap-3"><button onClick={() => { add(selectedProduct); setSelectedProduct(null); setShowCart(true); }} disabled={selectedProduct.stock < 1} className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-50">{selectedProduct.requiresPrescription ? 'Add for pharmacist review' : 'Add to basket'}</button><button onClick={() => setSelectedProduct(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">Close</button></div></div>
      </section>
    </div>}
    {submittedOrder && <div className="shop-overlay-enter fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="order-confirmation-title" className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl sm:p-8">
        <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${submittedOrder.status === 'confirmed' || submittedOrder.status === 'completed' || submittedOrder.status === 'ready_for_pickup' ? 'bg-emerald-100 text-emerald-700' : submittedOrder.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>
          {submittedOrder.status === 'confirmed' || submittedOrder.status === 'completed' || submittedOrder.status === 'ready_for_pickup' ? <ShieldCheck size={27}/> : submittedOrder.status === 'rejected' ? <X size={27}/> : <Clock3 size={27}/>}
        </span>
        <p className="mt-4 text-xs font-bold uppercase tracking-widest text-teal-700">Order status · {customerOrderStatusLabels[submittedOrder.status]}</p>
        <h2 id="order-confirmation-title" className="mt-2 text-2xl font-bold text-slate-900">{submittedOrder.status === 'pending' ? 'Your request is with the pharmacy' : `Your order is ${customerOrderStatusLabels[submittedOrder.status].toLowerCase()}`}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Order number <strong className="text-slate-900">{submittedOrder.order_number}</strong> · {submittedOrder.fulfillment_method === 'pickup' ? 'Pickup at MedPoint' : 'Home delivery'}. {customerOrderStatusDescriptions[submittedOrder.status]} Updates refresh automatically every 15 seconds.</p>
        <ol aria-label="Order progress" className="mt-5 grid grid-cols-4 gap-1 text-left">{['Received', 'Confirmed', 'Preparing', submittedOrder.fulfillment_method === 'pickup' ? 'Ready for pickup' : 'Ready / delivery'].map((step, index) => { const stage = submittedOrder.status === 'pending' ? 0 : submittedOrder.status === 'confirmed' ? 1 : submittedOrder.status === 'preparing' ? 2 : 3; const done = index <= stage && submittedOrder.status !== 'rejected'; return <li key={step} className="text-center"><span className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-400'}`}>{done ? '✓' : index + 1}</span><span className={`mt-1 block text-[10px] leading-4 ${done ? 'font-semibold text-teal-800' : 'text-slate-500'}`}>{step}</span></li>; })}</ol>
        {submittedOrder.items?.length ? <div className="mt-4 max-h-56 space-y-2 overflow-y-auto text-left">{submittedOrder.items.map((item) => <div key={item.product_id} className="rounded-xl border border-slate-200 p-3 text-sm"><div className="flex justify-between gap-3"><span className="font-medium text-slate-800">{item.name} × {item.quantity}</span><span className="whitespace-nowrap text-slate-600">{item.availability === 'unavailable' || item.customer_decision === 'declined' ? 'Unavailable' : `₹${(Number(item.unit_price) * item.quantity).toFixed(2)}`}</span></div>{item.availability === 'alternative_offered' && item.customer_decision === 'pending' && <div className="mt-2 rounded-lg bg-blue-50 p-3"><p className="text-sm text-blue-950">Replacement offered: <strong>{item.alternative_name}</strong> · ₹{Number(item.alternative_unit_price || 0).toFixed(2)} each</p><div className="mt-2 flex gap-2"><button disabled={alternativeBusy !== null} onClick={() => void respondToAlternative(item.product_id, true)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{alternativeBusy === item.product_id ? 'Saving…' : 'Accept replacement'}</button><button disabled={alternativeBusy !== null} onClick={() => void respondToAlternative(item.product_id, false)} className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-900 disabled:opacity-50">Decline</button></div></div>}{item.customer_decision === 'accepted' && <p className="mt-1 text-xs font-medium text-emerald-700">Replacement accepted</p>}{item.availability === 'unavailable' && <p className="mt-1 text-xs font-medium text-rose-700">The pharmacy marked this item unavailable; it is excluded from the estimated total.</p>}</div>)}</div> : null}
        {submittedOrder.estimated_total !== undefined && <p className="mt-3 text-sm font-semibold text-slate-800">Current estimate: ₹{Number(submittedOrder.estimated_total).toFixed(2)}</p>}
        {orderMessage && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-2 text-left text-xs text-rose-800">{orderMessage}</p>}
        {submittedOrder.pharmacy_note && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-left text-sm text-slate-700"><strong>Pharmacy note:</strong> {submittedOrder.pharmacy_note}</p>}
        <button onClick={() => setSubmittedOrder(null)} className="mt-6 w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800">Continue shopping</button>
      </section>
    </div>}
    {showPincodePrompt && <div className="shop-overlay-enter fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPincodePrompt(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="shop-pincode-title" className="shop-modal-enter w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800"><MapPin size={24}/></div>
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-teal-700">Welcome to MedPoint</p>
        <h2 id="shop-pincode-title" className="mt-2 text-2xl font-bold text-slate-900">Check your delivery area</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Enter your PIN code to see whether delivery is available. MedPoint currently serves Sullia, D.K. (574239). You can still browse and choose pickup from other locations.</p>
        <form onSubmit={submitShopPincode} className="mt-5 space-y-3">
          <label className="block text-sm font-semibold text-slate-700">6-digit PIN code<input value={pincodeDraft} onChange={(event) => { setPincodeDraft(event.target.value.replace(/\D/g, '').slice(0, 6)); setPincodeMessage(''); }} inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="Enter PIN code" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-base !text-black caret-black outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/></label>
          {pincodeMessage && <p role="alert" className="text-sm font-medium text-rose-700">{pincodeMessage}</p>}
          <button type="submit" className="w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800">Check PIN code</button>
        </form>
        <button type="button" onClick={() => setShowPincodePrompt(false)} className="mt-3 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">Browse without checking</button>
      </section>
    </div>}
    {chatOpen && <section role="dialog" aria-label="MedPoint shopping assistant" className="fixed bottom-24 right-4 z-[45] flex max-h-[min(72vh,620px)] w-[min(92vw,390px)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:right-6">
      <header className="flex items-center justify-between bg-teal-800 px-4 py-3 text-white"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"><MessageCircle size={20}/></span><div><h2 className="text-sm font-bold">MedPoint Assistant</h2><p className="text-xs text-teal-100">Product and order help</p></div></div><button aria-label="Close assistant" onClick={() => setChatOpen(false)} className="rounded-full p-2 text-white/90 hover:bg-white/10"><X size={18}/></button></header>
      <div className="max-h-52 border-b border-slate-100 px-3 py-2"><p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Quick questions</p><div className="flex flex-wrap gap-2">{['Find Dolo 650', 'Delivery area', 'Prescription upload', 'Order status'].map((question) => <button key={question} type="button" onClick={() => answerShopQuestion(question)} className="rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100">{question}</button>)}</div></div>
      <div className="min-h-36 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">{chatMessages.map((message) => <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}><p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-5 ${message.role === 'user' ? 'rounded-br-md bg-teal-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'}`}>{message.text}</p></div>)}<div ref={chatMessagesEndRef}/></div>
      <form onSubmit={(event) => { event.preventDefault(); answerShopQuestion(chatDraft); }} className="flex items-center gap-2 border-t border-slate-100 bg-white p-3"><input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} placeholder="Ask about products or orders…" aria-label="Ask the MedPoint assistant" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm !text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"/><button type="submit" disabled={!chatDraft.trim()} aria-label="Send message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"><Send size={17}/></button></form>
      <p className="bg-white px-4 pb-3 text-[10px] leading-4 text-slate-500">Automated shop help only. For medical advice or prescription decisions, speak with a pharmacist.</p>
    </section>}
    <button type="button" aria-label={chatOpen ? 'Close MedPoint Assistant' : 'Open MedPoint Assistant'} aria-expanded={chatOpen} onClick={() => setChatOpen((open) => !open)} className="fixed bottom-5 right-4 z-[45] flex h-12 w-12 items-center justify-center rounded-full bg-teal-800 text-white shadow-lg shadow-teal-900/20 transition hover:-translate-y-0.5 hover:bg-teal-900 sm:bottom-6 sm:right-6"><Bot size={22} strokeWidth={2.2}/></button>
  </div>;
};
