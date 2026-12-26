import crypto from 'crypto';
import { get, nowIso, run } from './index.js';
import { config, hasGeminiKey } from '../config.js';
import type { Language, NdrReason, NdrStatus, TmsStatus, AgentStage } from '../types.js';

interface DemoSeedRecord {
  orderId: string;
  awb: string;
  name: string;
  phone: string;
  email: string;
  language: Language;
  city: string;
  state: string;
  pincode: string;
  address: string;
  brand: string;
  product: string;
  codAmount: number;
  reason?: NdrReason;
  rawReason?: string;
  status?: NdrStatus;
  tmsStatus: TmsStatus;
  stage?: AgentStage;
  recoveryAction?: string | null;
  recommendation?: string | null;
  daysAgo: number;
  priority?: 'high' | 'medium' | 'low';
  rider: string;
  hub: string;
  chat?: Array<{ sender: 'ai' | 'customer' | 'operator' | 'system'; body: string; minutesOffset: number; intent?: string }>;
  escalationReason?: string | null;
  lastReply?: string | null;
}

const DEMO_RECORDS: DemoSeedRecord[] = [
  // Pending cases ready for one-click AI trigger in demo!
  {
    orderId: 'DLV-1042',
    awb: 'AWB908211042',
    name: 'Snehal Kulkarni',
    phone: '+919820411042',
    email: 'snehal.kulkarni@example.in',
    language: 'mr',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411038',
    address: 'Flat 402, Shivneri Heights, Kothrud Depot Road, Pune',
    brand: 'AyurGlow Skincare',
    product: 'Kumkumadi Night Serum (30ml)',
    codAmount: 1299,
    reason: 'customer_unavailable',
    rawReason: 'CNEE_NOT_HOME - Door locked at 2:15 PM',
    status: 'pending',
    tmsStatus: 'NDR_OPEN',
    stage: 'validated',
    recommendation: 'Send Marathi WhatsApp prompt offering tomorrow morning/evening reschedule slot.',
    daysAgo: 0,
    priority: 'high',
    rider: 'Ramesh Pawar',
    hub: 'Pune Kothrud Hub',
  },
  {
    orderId: 'DLV-1043',
    awb: 'AWB908211043',
    name: 'Rahul Sharma',
    phone: '+919811221043',
    email: 'rahul.sharma@example.in',
    language: 'hi',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302019',
    address: 'Plot 18, Vaishali Nagar, Near Amrapali Circle, Jaipur',
    brand: 'VedaFit Nutrition',
    product: 'Plant Protein Chocolate (1kg)',
    codAmount: 1849,
    reason: 'wrong_address',
    rawReason: 'INCOMPLETE_ADDR - House/building landmark missing',
    status: 'pending',
    tmsStatus: 'NDR_OPEN',
    stage: 'validated',
    recommendation: 'Request landmark/updated street address in Hindi before next dispatch.',
    daysAgo: 0,
    priority: 'high',
    rider: 'Mahesh Verma',
    hub: 'Jaipur Vaishali Hub',
  },
  {
    orderId: 'DLV-1044',
    awb: 'AWB908211044',
    name: 'Ananya Nair',
    phone: '+919845331044',
    email: 'ananya.nair@example.in',
    language: 'en',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    address: '12th Main, HAL 2nd Stage, Indiranagar, Bengaluru',
    brand: 'Deccan Brew Co',
    product: 'Filter Coffee Sampler Box',
    codAmount: 799,
    reason: 'customer_unreachable',
    rawReason: 'PHONE_NOT_ANSWERED - 3 call attempts unanswered',
    status: 'pending',
    tmsStatus: 'NDR_OPEN',
    stage: 'validated',
    recommendation: 'Engage via chat in English to confirm delivery availability or preferred slot.',
    daysAgo: 0,
    priority: 'medium',
    rider: 'Kiran Gowda',
    hub: 'BLR Indiranagar Hub',
  },
  {
    orderId: 'DLV-1045',
    awb: 'AWB908211045',
    name: 'Amit Deshmukh',
    phone: '+919765441045',
    email: 'amit.deshmukh@example.in',
    language: 'mr',
    city: 'Nashik',
    state: 'Maharashtra',
    pincode: '422005',
    address: 'B-12, Sahyadri Residency, College Road, Nashik',
    brand: 'StrideX Footwear',
    product: 'CloudRun Sneakers (UK 9)',
    codAmount: 2499,
    reason: 'refused_delivery',
    rawReason: 'CONSIGNEE_REFUSED - Customer unsure about COD amount',
    status: 'pending',
    tmsStatus: 'NDR_OPEN',
    stage: 'validated',
    recommendation: 'Clarify order details and COD amount; require explicit confirmation before cancelling.',
    daysAgo: 1,
    priority: 'high',
    rider: 'Santosh Jadhav',
    hub: 'Nashik Central Hub',
  },
  {
    orderId: 'DLV-1046',
    awb: 'AWB908211046',
    name: 'Priya Tiwari',
    phone: '+919935551046',
    email: 'priya.tiwari@example.in',
    language: 'hi',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    pincode: '226010',
    address: '3/45, Gomti Nagar, Near Patrakarpuram, Lucknow',
    brand: 'KalaCraft Studio',
    product: 'Handloom Cotton Kurta Set',
    codAmount: 1599,
    reason: 'did_not_place_order',
    rawReason: 'NOT_ORDERED - Family member unaware of shipment',
    status: 'awaiting_customer',
    tmsStatus: 'NDR_OPEN',
    stage: 'awaiting_reply',
    recommendation: 'Verify order ownership or escalate if suspected fake/duplicate COD order.',
    daysAgo: 1,
    priority: 'high',
    rider: 'Deepak Singh',
    hub: 'LKO Gomti Nagar Hub',
    chat: [
      {
        sender: 'ai',
        body: 'नमस्ते Priya जी! आपका KalaCraft Studio का ऑर्डर DLV-1046 (₹1,599 COD) आज डिलीवर नहीं हो पाया क्योंकि डिलीवरी के समय बताया गया कि यह ऑर्डर आपने नहीं किया। कृपया पुष्टि करें कि क्या आप यह ऑर्डर लेना चाहते हैं?',
        minutesOffset: -45,
      },
    ],
  },
  {
    orderId: 'DLV-1047',
    awb: 'AWB908211047',
    name: 'Rohan Mehta',
    phone: '+919820661047',
    email: 'rohan.mehta@example.in',
    language: 'en',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400053',
    address: 'Flat 904, Crystal Towers, Andheri West, Mumbai',
    brand: 'UrbanCotton India',
    product: 'Supima Oversized Tee Pack (3x)',
    codAmount: 1499,
    reason: 'customer_unavailable',
    rawReason: 'CNEE_OUT_OF_STATION - Back tomorrow evening',
    status: 'awaiting_customer',
    tmsStatus: 'NDR_OPEN',
    stage: 'awaiting_reply',
    recommendation: 'Collect confirmed reschedule date for re-attempt.',
    daysAgo: 1,
    priority: 'medium',
    rider: 'Imran Shaikh',
    hub: 'MUM Andheri West Hub',
    chat: [
      {
        sender: 'ai',
        body: 'Hello Rohan! We could not deliver your UrbanCotton India order DLV-1047 (₹1,499 COD) today because you were unavailable. Would you like to reschedule delivery for tomorrow or choose another date?',
        minutesOffset: -30,
      },
    ],
  },
  // Recovered orders (spread over last 6 days for realistic Analytics trends)
  {
    orderId: 'DLV-1031',
    awb: 'AWB908211031',
    name: 'Kavita Patil',
    phone: '+919850111031',
    email: 'kavita.patil@example.in',
    language: 'mr',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411014',
    address: 'Flat 201, Ganesh Krupa, Viman Nagar, Near Phoenix Mall, Pune',
    brand: 'AyurGlow Skincare',
    product: 'Saffron Glow Day Cream',
    codAmount: 899,
    reason: 'customer_unavailable',
    rawReason: 'DOOR_LOCKED - Re-attempt required',
    status: 'recovered',
    tmsStatus: 'RESCHEDULED',
    stage: 'completed',
    recoveryAction: 'reschedule_delivery',
    recommendation: 'Rescheduled to next business day as confirmed by customer.',
    lastReply: 'उद्या संध्याकाळी ५ नंतर पाठवा',
    daysAgo: 0,
    priority: 'medium',
    rider: 'Akash Shinde',
    hub: 'Pune Viman Nagar Hub',
    chat: [
      {
        sender: 'ai',
        body: 'नमस्कार Kavita जी! आज तुमची ऑर्डर DLV-1031 (AyurGlow Skincare - ₹899 COD) डिलिव्हर होऊ शकली नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का?',
        minutesOffset: -180,
      },
      { sender: 'customer', body: 'उद्या संध्याकाळी ५ नंतर पाठवा', minutesOffset: -165, intent: 'reschedule' },
      {
        sender: 'ai',
        body: 'धन्यवाद! तुमची ऑर्डर DLV-1031 उद्यासाठी पुन्हा शेड्यूल करण्यात आली आहे आणि TMS अपडेट झाले आहे.',
        minutesOffset: -164,
      },
    ],
  },
  {
    orderId: 'DLV-1032',
    awb: 'AWB908211032',
    name: 'Vikram Joshi',
    phone: '+919810221032',
    email: 'vikram.joshi@example.in',
    language: 'hi',
    city: 'Delhi',
    state: 'Delhi',
    pincode: '110017',
    address: 'H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi',
    brand: 'VedaFit Nutrition',
    product: 'Electrolyte Hydration Mix',
    codAmount: 699,
    reason: 'wrong_address',
    rawReason: 'ADDR_NOT_FOUND - Floor number missing',
    status: 'recovered',
    tmsStatus: 'ADDRESS_UPDATED',
    stage: 'completed',
    recoveryAction: 'update_delivery_address',
    recommendation: 'Address updated with floor and landmark; pushed to TMS.',
    lastReply: 'सही पता है: H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi',
    daysAgo: 1,
    priority: 'high',
    rider: 'Sandeep Kumar',
    hub: 'DEL Malviya Nagar Hub',
    chat: [
      {
        sender: 'ai',
        body: 'नमस्ते Vikram जी! आपका ऑर्डर DLV-1032 डिलीवर नहीं हो पाया क्योंकि पता अधूरा था। कृपया पूरा पता या लैंडमार्क शेयर करें।',
        minutesOffset: -1440,
      },
      {
        sender: 'customer',
        body: 'सही पता है: H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi',
        minutesOffset: -1425,
        intent: 'update_address',
      },
      {
        sender: 'ai',
        body: 'बहुत धन्यवाद! आपका नया पता अपडेट कर दिया गया है और TMS में सिंक हो गया है।',
        minutesOffset: -1424,
      },
    ],
  },
  {
    orderId: 'DLV-1033',
    awb: 'AWB908211033',
    name: 'Meera Iyer',
    phone: '+919840331033',
    email: 'meera.iyer@example.in',
    language: 'en',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    address: 'Plot 77, Madhapur Cyber Colony, Hyderabad',
    brand: 'Deccan Brew Co',
    product: 'Cold Brew Concentrate (500ml)',
    codAmount: 549,
    reason: 'customer_unreachable',
    rawReason: 'SWITCHED_OFF - Phone unreachable',
    status: 'recovered',
    tmsStatus: 'OUT_FOR_DELIVERY',
    stage: 'completed',
    recoveryAction: 'confirm_delivery',
    recommendation: 'Customer confirmed availability; order marked Out for Delivery.',
    lastReply: 'Yes, please deliver today, I am available now.',
    daysAgo: 1,
    priority: 'medium',
    rider: 'Srinivas Rao',
    hub: 'HYD Madhapur Hub',
    chat: [
      {
        sender: 'ai',
        body: 'Hello Meera! Our rider could not reach you by phone for order DLV-1033 (₹549 COD). Please confirm if you still want this order delivered.',
        minutesOffset: -1300,
      },
      { sender: 'customer', body: 'Yes, please deliver today, I am available now.', minutesOffset: -1290, intent: 'confirm_order' },
      {
        sender: 'ai',
        body: 'Confirmed! Your order DLV-1033 is queued for re-delivery and TMS has been updated.',
        minutesOffset: -1289,
      },
    ],
  },
  {
    orderId: 'DLV-1034',
    awb: 'AWB908211034',
    name: 'Sagar Bhosale',
    phone: '+919762441034',
    email: 'sagar.bhosale@example.in',
    language: 'mr',
    city: 'Thane',
    state: 'Maharashtra',
    pincode: '400602',
    address: 'B-503, Lake View Towers, Ghodbunder Road, Thane',
    brand: 'StrideX Footwear',
    product: 'TrailGrip Hiking Boots',
    codAmount: 3199,
    reason: 'wrong_address',
    rawReason: 'GATE_CLOSED - Wrong wing listed',
    status: 'recovered',
    tmsStatus: 'ADDRESS_UPDATED',
    stage: 'completed',
    recoveryAction: 'update_delivery_address',
    recommendation: 'Corrected wing from A to B; updated in TMS.',
    lastReply: 'माझा पत्ता B-503, Lake View Towers, Ghodbunder Road, Thane असा अपडेट करा.',
    daysAgo: 2,
    priority: 'high',
    rider: 'Nitin More',
    hub: 'Thane West Hub',
    chat: [
      {
        sender: 'ai',
        body: 'नमस्कार Sagar जी! चुकीच्या पत्त्यामुळे ऑर्डर DLV-1034 डिलिव्हर होऊ शकली नाही. कृपया अचूक पत्ता पाठवाल का?',
        minutesOffset: -2880,
      },
      { sender: 'customer', body: 'माझा पत्ता B-503, Lake View Towers, Ghodbunder Road, Thane असा अपडेट करा.', minutesOffset: -2870, intent: 'update_address' },
      { sender: 'ai', body: 'तुमचा पत्ता यशस्वीरित्या अपडेट केला आहे आणि डिलिव्हरी पुन्हा शेड्यूल केली जाईल.', minutesOffset: -2869 },
    ],
  },
  {
    orderId: 'DLV-1035',
    awb: 'AWB908211035',
    name: 'Neha Verma',
    phone: '+919899551035',
    email: 'neha.verma@example.in',
    language: 'hi',
    city: 'Noida',
    state: 'Uttar Pradesh',
    pincode: '201301',
    address: 'Tower C-1102, Sector 62, Noida',
    brand: 'KalaCraft Studio',
    product: 'Block Print Bedsheet (King)',
    codAmount: 1999,
    reason: 'customer_unavailable',
    rawReason: 'OFFICE_CLOSED - Weekend delivery attempt',
    status: 'recovered',
    tmsStatus: 'RESCHEDULED',
    stage: 'completed',
    recoveryAction: 'reschedule_delivery',
    recommendation: 'Rescheduled for weekday slot.',
    lastReply: 'कल डिलीवरी कर दीजिए',
    daysAgo: 2,
    priority: 'medium',
    rider: 'Arjun Yadav',
    hub: 'Noida Sector 62 Hub',
  },
  {
    orderId: 'DLV-1036',
    awb: 'AWB908211036',
    name: 'Siddharth Rao',
    phone: '+919823661036',
    email: 'siddharth.rao@example.in',
    language: 'en',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    address: '14, Koregaon Park Lane 5, Pune',
    brand: 'UrbanCotton India',
    product: 'Linen Summer Shirt (Navy)',
    codAmount: 1799,
    reason: 'customer_unavailable',
    rawReason: 'CNEE_TRAVELLING - Requested hold',
    status: 'recovered',
    tmsStatus: 'DELIVERED',
    stage: 'completed',
    recoveryAction: 'reschedule_delivery',
    recommendation: 'Delivered successfully on rescheduled slot.',
    lastReply: 'Please reschedule to tomorrow.',
    daysAgo: 3,
    priority: 'low',
    rider: 'Prashant Kale',
    hub: 'Pune KP Hub',
  },
  {
    orderId: 'DLV-1037',
    awb: 'AWB908211037',
    name: 'Pooja Sawant',
    phone: '+919867771037',
    email: 'pooja.sawant@example.in',
    language: 'mr',
    city: 'Nagpur',
    state: 'Maharashtra',
    pincode: '440010',
    address: 'Plot 9, Dharampeth Extension, Nagpur',
    brand: 'AyurGlow Skincare',
    product: 'Vitamin C Face Wash Duo',
    codAmount: 649,
    reason: 'customer_unreachable',
    rawReason: 'NO_RESPONSE - Network issue',
    status: 'recovered',
    tmsStatus: 'RESCHEDULED',
    stage: 'completed',
    recoveryAction: 'confirm_delivery',
    recommendation: 'Confirmed via chat; next dispatch triggered.',
    lastReply: 'हो, मला ही ऑर्डर हवी आहे.',
    daysAgo: 3,
    priority: 'low',
    rider: 'Vinod Thakur',
    hub: 'Nagpur Central Hub',
  },
  {
    orderId: 'DLV-1038',
    awb: 'AWB908211038',
    name: 'Arjun Kapoor',
    phone: '+919818881038',
    email: 'arjun.kapoor@example.in',
    language: 'en',
    city: 'Gurugram',
    state: 'Haryana',
    pincode: '122002',
    address: 'DLF Phase 3, U-Block 22/10, Gurugram',
    brand: 'VedaFit Nutrition',
    product: 'Omega-3 Fish Oil (90 caps)',
    codAmount: 849,
    reason: 'wrong_address',
    rawReason: 'PINCODE_MISMATCH - Block landmark unclear',
    status: 'recovered',
    tmsStatus: 'ADDRESS_UPDATED',
    stage: 'completed',
    recoveryAction: 'update_delivery_address',
    recommendation: 'Updated U-Block landmark in TMS.',
    lastReply: 'Update address to DLF Phase 3, U-Block 22/10 near Rapid Metro',
    daysAgo: 4,
    priority: 'medium',
    rider: 'Ravi Chauhan',
    hub: 'GGN DLF Hub',
  },
  {
    orderId: 'DLV-1039',
    awb: 'AWB908211039',
    name: 'Sunita Gupta',
    phone: '+919910991039',
    email: 'sunita.gupta@example.in',
    language: 'hi',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452010',
    address: '56, Vijay Nagar Scheme 54, Indore',
    brand: 'KalaCraft Studio',
    product: 'Brass Diya Gift Set',
    codAmount: 1199,
    reason: 'customer_unavailable',
    rawReason: 'CNEE_NOT_HOME - Morning attempt missed',
    status: 'recovered',
    tmsStatus: 'DELIVERED',
    stage: 'completed',
    recoveryAction: 'reschedule_delivery',
    recommendation: 'Evening delivery slot succeeded.',
    lastReply: 'कल शाम को भेज दीजिए',
    daysAgo: 4,
    priority: 'low',
    rider: 'Mohan Patel',
    hub: 'Indore Vijay Nagar Hub',
  },
  {
    orderId: 'DLV-1040',
    awb: 'AWB908211040',
    name: 'Devika Menon',
    phone: '+919847001040',
    email: 'devika.menon@example.in',
    language: 'en',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400016',
    address: '101, Sea Breeze Apt, Mahim West, Mumbai',
    brand: 'Deccan Brew Co',
    product: 'Pour-Over Ceramic Dripper',
    codAmount: 1399,
    reason: 'customer_unavailable',
    rawReason: 'CNEE_REQUESTED_NEXT_DAY',
    status: 'recovered',
    tmsStatus: 'DELIVERED',
    stage: 'completed',
    recoveryAction: 'reschedule_delivery',
    recommendation: 'Re-delivered and paid via COD.',
    lastReply: 'Reschedule to tomorrow please.',
    daysAgo: 5,
    priority: 'low',
    rider: 'Harish Parab',
    hub: 'MUM Mahim Hub',
  },
  {
    orderId: 'DLV-1041',
    awb: 'AWB908211041',
    name: 'Kunal Agarwal',
    phone: '+919829111041',
    email: 'kunal.agarwal@example.in',
    language: 'hi',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411057',
    address: 'Flat 604, Blue Ridge, Hinjewadi Phase 1, Pune',
    brand: 'StrideX Footwear',
    product: 'Slip-On Recovery Sandals',
    codAmount: 999,
    reason: 'refused_delivery',
    rawReason: 'REFUSED_COD_DISPUTE - Customer asked for human support',
    status: 'escalated',
    tmsStatus: 'HOLD_FOR_OPERATOR',
    stage: 'escalated',
    recoveryAction: 'escalate_to_human',
    recommendation: 'Operator review required: customer says discount coupon was not applied on COD invoice.',
    escalationReason: 'Customer disputed COD invoice amount (₹999 vs ₹799 expected).',
    lastReply: 'मुझे कस्टमर सपोर्ट से बात करनी है, बिल ज्यादा आ रहा है।',
    daysAgo: 2,
    priority: 'high',
    rider: 'Raju Chavan',
    hub: 'Pune Hinjewadi Hub',
    chat: [
      {
        sender: 'ai',
        body: 'नमस्ते Kunal जी! ऑर्डर DLV-1041 (₹999 COD) डिलीवर नहीं हो पाया। क्या मैं आपकी मदद कर सकता हूँ?',
        minutesOffset: -2400,
      },
      {
        sender: 'customer',
        body: 'मुझे कस्टमर सपोर्ट से बात करनी है, बिल ज्यादा आ रहा है।',
        minutesOffset: -2390,
        intent: 'human_support',
      },
      {
        sender: 'ai',
        body: 'आपका केस हमारी सपोर्ट टीम को ट्रांसफर कर दिया गया है। हमारे ऑपरेटर जल्द ही आपसे संपर्क करेंगे।',
        minutesOffset: -2389,
      },
    ],
  },
  {
    orderId: 'DLV-1048',
    awb: 'AWB908211048',
    name: 'Farhan Khan',
    phone: '+919821221048',
    email: 'farhan.khan@example.in',
    language: 'en',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400050',
    address: '302, Hill Road Residency, Bandra West, Mumbai',
    brand: 'UrbanCotton India',
    product: 'Heavyweight Hoodie (Black)',
    codAmount: 2199,
    reason: 'did_not_place_order',
    rawReason: 'FRAUD_SUSPECTED - Explicitly cancelled after confirmation',
    status: 'cancelled',
    tmsStatus: 'CANCELLED',
    stage: 'completed',
    recoveryAction: 'cancel_order',
    recommendation: 'Cancelled after explicit customer confirmation; prevented repeated delivery waste.',
    lastReply: 'YES CANCEL',
    daysAgo: 3,
    priority: 'high',
    rider: 'Salim Qureshi',
    hub: 'MUM Bandra Hub',
  },
  // 4 non-NDR healthy orders so total orders != failed deliveries (realistic 18 NDR ratio!)
  {
    orderId: 'DLV-1051',
    awb: 'AWB908211051',
    name: 'Aditi Kulkarni',
    phone: '+919822331051',
    email: 'aditi.k@example.in',
    language: 'mr',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411004',
    address: 'Deccan Gymkhana, FC Road, Pune',
    brand: 'AyurGlow Skincare',
    product: 'Aloe Hydration Gel',
    codAmount: 499,
    tmsStatus: 'DELIVERED',
    daysAgo: 1,
    rider: 'Ramesh Pawar',
    hub: 'Pune Deccan Hub',
  },
  {
    orderId: 'DLV-1052',
    awb: 'AWB908211052',
    name: 'Manish Patel',
    phone: '+919825441052',
    email: 'manish.p@example.in',
    language: 'hi',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380015',
    address: 'Satellite Road, Prahlad Nagar, Ahmedabad',
    brand: 'VedaFit Nutrition',
    product: 'Creatine Monohydrate (250g)',
    codAmount: 799,
    tmsStatus: 'DELIVERED',
    daysAgo: 2,
    rider: 'Bhavesh Desai',
    hub: 'AMD Satellite Hub',
  },
  {
    orderId: 'DLV-1053',
    awb: 'AWB908211053',
    name: 'Riya Sen',
    phone: '+919830551053',
    email: 'riya.s@example.in',
    language: 'en',
    city: 'Kolkata',
    state: 'West Bengal',
    pincode: '700019',
    address: 'Ballygunge Circular Rd, Kolkata',
    brand: 'KalaCraft Studio',
    product: 'Terracotta Tea Cup Set',
    codAmount: 949,
    tmsStatus: 'IN_TRANSIT',
    daysAgo: 0,
    rider: 'Souvik Das',
    hub: 'CCU Ballygunge Hub',
  },
  {
    orderId: 'DLV-1054',
    awb: 'AWB908211054',
    name: 'Nikhil Rao',
    phone: '+919886661054',
    email: 'nikhil.r@example.in',
    language: 'en',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    address: 'MG Road Residency, Bengaluru',
    brand: 'Deccan Brew Co',
    product: 'French Press Starter Kit',
    codAmount: 1699,
    tmsStatus: 'DELIVERED',
    daysAgo: 4,
    rider: 'Kiran Gowda',
    hub: 'BLR Central Hub',
  },
];

function pastIso(daysAgo: number, minutesOffset = 0): string {
  const dt = new Date(Date.now() - daysAgo * 86400_000 + minutesOffset * 60_000);
  return dt.toISOString();
}

export function seedDefaultSettings(): void {
  const ts = nowIso();
  const defaults: Record<string, unknown> = {
    business: {
      companyName: 'Dellivery Logistics',
      productName: 'Dellivery NDR Rescue',
      partnerBrandsCount: 2000,
      supportEmail: 'ops@dellivery.ai',
      supportPhone: '+91 22 4000 8800',
      timezone: 'Asia/Kolkata',
    },
    ai: {
      provider: hasGeminiKey() ? 'gemini' : 'fallback',
      model: config.geminiModel,
      tone: 'empathetic_concise',
      autoTriggerOnWebhook: true,
      requireCancelConfirmation: true,
      maxAutoRetries: 2,
      confidenceThreshold: 0.65,
    },
    languages: {
      enabled: ['en', 'hi', 'mr'],
      defaultLanguage: 'en',
      autoDetect: true,
    },
    roi: {
      rtoCostInr: config.defaultRtoCostInr,
      minRtoCostInr: 150,
      maxRtoCostInr: 200,
      currency: 'INR',
    },
    notifications: {
      escalationsEmail: true,
      whatsappFailures: true,
      webhookErrors: true,
      dailyDigest: true,
    },
  };

  for (const [key, value] of Object.entries(defaults)) {
    const existing = get('SELECT key FROM settings WHERE key = ?', [key]);
    if (!existing) {
      run(
        'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)',
        [key, JSON.stringify(value), ts],
        true
      );
    }
  }
}

export function seedIntegrations(): void {
  const ts = nowIso();
  const list = [
    {
      id: 'int-tms-sim',
      name: 'Dellivery TMS Simulator',
      type: 'tms',
      status: 'simulated',
      endpoint_url: '/api/ndr/webhook',
      config_json: JSON.stringify({
        mode: 'local_simulator',
        idempotencyEnabled: true,
        retryLimit: 3,
        webhookSecretConfigured: Boolean(config.tmsWebhookSecret),
      }),
    },
    {
      id: 'int-gemini-ai',
      name: 'Google Gemini AI Engine',
      type: 'ai',
      status: hasGeminiKey() ? 'connected' : 'simulated',
      endpoint_url: `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}`,
      config_json: JSON.stringify({
        model: config.geminiModel,
        fallbackActive: !hasGeminiKey(),
        supportedLanguages: ['en', 'hi', 'mr'],
      }),
    },
    {
      id: 'int-whatsapp-bridge',
      name: 'Dellivery Assist Chat Bridge',
      type: 'messaging',
      status: 'simulated',
      endpoint_url: '/api/chat/message',
      config_json: JSON.stringify({
        channel: 'whatsapp_style_web',
        typingIndicator: true,
        quickReplies: true,
      }),
    },
    {
      id: 'int-pilot-importer',
      name: 'CSV / JSON Pilot Pack Importer',
      type: 'dataset',
      status: 'connected',
      endpoint_url: '/api/ndr/import',
      config_json: JSON.stringify({
        acceptedFormats: ['csv', 'json'],
        autoColumnMapping: true,
      }),
    },
  ];

  for (const item of list) {
    const existing = get('SELECT id FROM integrations WHERE id = ?', [item.id]);
    if (!existing) {
      run(
        `INSERT INTO integrations (id, name, type, status, endpoint_url, config_json, last_sync_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [item.id, item.name, item.type, item.status, item.endpoint_url, item.config_json, ts, ts],
        true
      );
    }
  }
}

export function seedDemoData(force = false): { seededOrders: number; seededCases: number } {
  seedDefaultSettings();
  seedIntegrations();

  if (force) {
    run('DELETE FROM webhook_events', [], true);
    run('DELETE FROM audit_logs', [], true);
    run('DELETE FROM delivery_attempts', [], true);
    run('DELETE FROM agent_actions', [], true);
    run('DELETE FROM messages', [], true);
    run('DELETE FROM conversations', [], true);
    run('DELETE FROM ndr_cases', [], true);
    run('DELETE FROM orders', [], true);
    run('DELETE FROM customers', [], true);
  } else {
    const countRow = get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM orders');
    if (countRow && Number(countRow.cnt) > 0) {
      return { seededOrders: 0, seededCases: 0 };
    }
  }

  let seededOrders = 0;
  let seededCases = 0;

  for (const rec of DEMO_RECORDS) {
    const custId = `cust-${rec.orderId.toLowerCase()}`;
    const createdAt = pastIso(rec.daysAgo, -300);
    const updatedAt = pastIso(rec.daysAgo, -10);

    run(
      `INSERT INTO customers (id, name, phone, email, preferred_language, city, pincode, state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [custId, rec.name, rec.phone, rec.email, rec.language, rec.city, rec.pincode, rec.state, createdAt, updatedAt],
      true
    );

    const scheduledDate =
      rec.status === 'recovered'
        ? new Date(Date.now() + 86400_000).toISOString().slice(0, 10)
        : null;

    run(
      `INSERT INTO orders (
        id, awb_number, customer_id, brand_name, product_name, payment_mode, cod_amount,
        shipping_address, city, state, pincode, courier_partner, tms_status, scheduled_date,
        attempt_count, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'COD', ?, ?, ?, ?, ?, 'Dellivery Express', ?, ?, ?, 1, ?, ?)`,
      [
        rec.orderId,
        rec.awb,
        custId,
        rec.brand,
        rec.product,
        rec.codAmount,
        rec.address,
        rec.city,
        rec.state,
        rec.pincode,
        rec.tmsStatus,
        scheduledDate,
        rec.reason ? 1 : 1,
        createdAt,
        updatedAt,
      ],
      true
    );
    seededOrders += 1;

    run(
      `INSERT INTO delivery_attempts (id, order_id, attempt_number, attempted_at, hub_name, rider_name, outcome, reason, notes)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      [
        `att-${rec.orderId}-1`,
        rec.orderId,
        createdAt,
        rec.hub,
        rec.rider,
        rec.reason ? 'FAILED_NDR' : rec.tmsStatus === 'DELIVERED' ? 'DELIVERED' : 'IN_TRANSIT',
        rec.reason || null,
        rec.rawReason || (rec.tmsStatus === 'DELIVERED' ? 'Delivered on first attempt' : 'Out for linehaul'),
      ],
      true
    );

    if (!rec.reason || !rec.status) continue;

    const caseId = `ndr-${rec.orderId}`;
    const recoveredAt = rec.status === 'recovered' ? updatedAt : null;

    run(
      `INSERT INTO ndr_cases (
        id, order_id, customer_id, reason, raw_reason, status, ai_stage, detected_language,
        last_intent, confidence, recovery_action, recommendation, customer_last_reply,
        pending_action, pending_payload, escalation_reason, priority, rto_cost_estimate,
        recovered_at, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 1, ?, ?)`,
      [
        caseId,
        rec.orderId,
        custId,
        rec.reason,
        rec.rawReason || rec.reason,
        rec.status,
        rec.stage || 'validated',
        rec.language,
        rec.status === 'recovered'
          ? rec.recoveryAction === 'update_delivery_address'
            ? 'update_address'
            : rec.recoveryAction === 'confirm_delivery'
              ? 'confirm_order'
              : 'reschedule'
          : rec.status === 'escalated'
            ? 'human_support'
            : rec.status === 'cancelled'
              ? 'confirm_cancel'
              : null,
        rec.status === 'pending' ? 0.88 : 0.94,
        rec.recoveryAction || null,
        rec.recommendation || null,
        rec.lastReply || null,
        rec.escalationReason || null,
        rec.priority || 'medium',
        config.defaultRtoCostInr,
        recoveredAt,
        createdAt,
        updatedAt,
      ],
      true
    );
    seededCases += 1;

    const convId = `conv-${rec.orderId}`;
    const convState =
      rec.status === 'recovered' || rec.status === 'cancelled'
        ? 'resolved'
        : rec.status === 'escalated'
          ? 'escalated'
          : 'open';

    run(
      `INSERT INTO conversations (id, ndr_case_id, order_id, customer_id, language, state, unread_count, last_message_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [convId, caseId, rec.orderId, custId, rec.language, convState, rec.chat?.length ? updatedAt : null, createdAt, updatedAt],
      true
    );

    if (rec.chat) {
      for (const msg of rec.chat) {
        const msgTime = new Date(Date.now() + msg.minutesOffset * 60_000).toISOString();
        run(
          `INSERT INTO messages (id, conversation_id, order_id, sender, body, language, intent, metadata_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `msg-${crypto.randomUUID().slice(0, 8)}`,
            convId,
            rec.orderId,
            msg.sender,
            msg.body,
            rec.language,
            msg.intent || null,
            JSON.stringify({ demo: true }),
            msgTime,
          ],
          true
        );
      }
    }

    if (rec.recoveryAction) {
      run(
        `INSERT INTO agent_actions (id, ndr_case_id, order_id, tool_name, input_json, output_json, status, duration_ms, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'success', ?, 'fallback', ?)`,
        [
          `act-${crypto.randomUUID().slice(0, 8)}`,
          caseId,
          rec.orderId,
          rec.recoveryAction,
          JSON.stringify({ orderId: rec.orderId, source: 'demo_seed' }),
          JSON.stringify({ success: true, tmsStatus: rec.tmsStatus, message: `Executed ${rec.recoveryAction}` }),
          140 + Math.floor(Math.random() * 180),
          updatedAt,
        ],
        true
      );
    }

    run(
      `INSERT INTO audit_logs (id, entity_type, entity_id, order_id, actor, action, details_json, created_at)
       VALUES (?, 'ndr_case', ?, ?, 'tms_simulator', 'NDR_EVENT_IMPORTED', ?, ?)`,
      [
        `aud-${crypto.randomUUID().slice(0, 8)}`,
        caseId,
        rec.orderId,
        JSON.stringify({ reason: rec.reason, brand: rec.brand, demo: true }),
        createdAt,
      ],
      true
    );

    if (rec.status === 'recovered') {
      run(
        `INSERT INTO audit_logs (id, entity_type, entity_id, order_id, actor, action, details_json, created_at)
         VALUES (?, 'order', ?, ?, 'ai_agent', 'TMS_STATUS_UPDATED', ?, ?)`,
        [
          `aud-${crypto.randomUUID().slice(0, 8)}`,
          rec.orderId,
          rec.orderId,
          JSON.stringify({ tmsStatus: rec.tmsStatus, recoveryAction: rec.recoveryAction, demo: true }),
          updatedAt,
        ],
        true
      );
    }
  }

  // Ensure disk write after batch seeding
  run('SELECT 1');

  return { seededOrders, seededCases };
}
