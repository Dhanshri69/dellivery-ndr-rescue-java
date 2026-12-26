import { config, hasGeminiKey } from '../config.js';
import type { CustomerIntent, Language, NdrReason } from '../types.js';

export interface OrderContext {
  orderId: string;
  customerName: string;
  brandName: string;
  productName: string;
  codAmount: number;
  shippingAddress: string;
  city: string;
  pincode: string;
  reason: NdrReason;
  rawReason: string;
  language: Language;
  awaitingCancelConfirmation?: boolean;
}

export interface AiTurnAnalysis {
  provider: 'gemini' | 'fallback';
  detectedLanguage: Language;
  intent: CustomerIntent;
  confidence: number;
  extractedDate?: string;
  extractedAddress?: string;
  replyMessage: string;
  recommendation: string;
  escalateReason?: string;
}

const MARATHI_MARKERS = [
  'आहे', 'आहेत', 'नाही', 'नाहीये', 'उद्या', 'परवा', 'पत्ता', 'माझा', 'माझी', 'माझे',
  'मला', 'तुम्ही', 'तुमची', 'कृपया', 'डिलिव्हर', 'डिलिव्हरी', 'ऑर्डर', 'पाठवा', 'करा',
  'करायची', 'रद्द', 'पुन्हा', 'शेड्यूल', 'होय', 'हवी', 'नको', 'संध्याकाळी', 'सकाळी',
  'बदला', 'अपडेट', 'उद्यासाठी', 'मदत', 'माणसाशी', 'बोलायचे', 'घरी', 'नव्हतो', 'नव्हते',
  'udya', 'parva', 'patta', 'mala', 'nakko', 'nako', 'havi', 'pathva', 'krupaya', 'ho', 'ahe',
];

const HINDI_MARKERS = [
  'है', 'हैं', 'नहीं', 'कल', 'परसों', 'पता', 'मेरा', 'मेरी', 'मुझे', 'आप', 'आपका',
  'कृपया', 'डिलीवर', 'डिलीवरी', 'ऑर्डर', 'भेज', 'भेजें', 'कीजिए', 'दीजिए', 'करो', 'करना',
  'रद्द', 'दोबारा', 'शेड्यूल', 'हाँ', 'हा', 'चाहिए', 'मत', 'शाम', 'सुबह', 'बदल', 'अपडेट',
  'सपोर्ट', 'बात', 'कस्टमर', 'मदद', 'घर', 'उपलब्ध', 'बिल्कुल', 'ठीक',
  'kal', 'parson', 'pata', 'mujhe', 'nahi', 'haan', 'chahiye', 'bhej', 'dijiye', 'kijiye', 'baat',
];

export function detectLanguage(text: string, fallback: Language = 'en'): Language {
  const cleaned = (text || '').trim();
  if (!cleaned) return fallback;
  const lower = cleaned.toLowerCase();

  let mrScore = 0;
  let hiScore = 0;

  for (const w of MARATHI_MARKERS) {
    if (lower.includes(w)) mrScore += /[\u0900-\u097F]/.test(w) ? 2.2 : 1.0;
  }
  for (const w of HINDI_MARKERS) {
    if (lower.includes(w)) hiScore += /[\u0900-\u097F]/.test(w) ? 2.0 : 1.0;
  }

  // Distinct Devanagari Marathi characters: ळ (U+0933)
  if (cleaned.includes('ळ')) mrScore += 4;
  // Distinct Marathi words
  if (/\b(आहे|तुम्ही|मला|उद्या|पत्ता|पाठवा|हवी|नको|करायची|बोलायचे)\b/.test(cleaned)) mrScore += 4;
  if (/\b(है|मुझे|कल|पता|भेज|चाहिए|दीजिए|कीजिए|बात|कस्टमर)\b/.test(cleaned)) hiScore += 4;

  if (mrScore > hiScore && mrScore >= 1.5) return 'mr';
  if (hiScore > mrScore && hiScore >= 1.5) return 'hi';
  if (mrScore > 0 && mrScore === hiScore) {
    return fallback === 'mr' ? 'mr' : 'hi';
  }
  if (/[\u0900-\u097F]/.test(cleaned)) {
    return fallback === 'mr' ? 'mr' : 'hi';
  }
  // If user writes clearly in Latin English
  if (/[a-z]{3,}/i.test(cleaned)) return 'en';
  return fallback;
}

export function extractDateFromText(text: string): string | undefined {
  const lower = (text || '').toLowerCase();
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const dmMatch = lower.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](20\d{2}))?\b/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const month = Number(dmMatch[2]);
    const year = dmMatch[3] ? Number(dmMatch[3]) : new Date().getFullYear();
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const base = new Date();
  if (lower.includes('day after') || lower.includes('parso') || lower.includes('परसों') || lower.includes('परवा')) {
    base.setDate(base.getDate() + 2);
    return base.toISOString().slice(0, 10);
  }
  if (lower.includes('today') || lower.includes('aaj') || lower.includes('आज')) {
    return base.toISOString().slice(0, 10);
  }
  if (
    lower.includes('tomorrow') ||
    lower.includes('next day') ||
    lower.includes('kal') ||
    lower.includes('कल') ||
    lower.includes('उद्या') ||
    lower.includes('udya')
  ) {
    base.setDate(base.getDate() + 1);
    return base.toISOString().slice(0, 10);
  }
  if (lower.includes('next week') || lower.includes('अगले हफ्ते') || lower.includes('पुढच्या आठवड्यात')) {
    base.setDate(base.getDate() + 7);
    return base.toISOString().slice(0, 10);
  }
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < weekdays.length; i++) {
    if (lower.includes(weekdays[i])) {
      const diff = (i - base.getDay() + 7) % 7 || 7;
      base.setDate(base.getDate() + diff);
      return base.toISOString().slice(0, 10);
    }
  }
  return undefined;
}

export function extractAddressFromText(text: string): string | undefined {
  const cleaned = (text || '').trim();
  if (cleaned.length < 10) return undefined;

  const prefixes = [
    /(?:new address|updated address|address is|deliver to|update address to|address)[:\s-]+(.+)/i,
    /(?:सही पता है|नया पता|पता अपडेट करें|पता है|पता)[:\s-]+(.+)/i,
    /(?:माझा पत्ता|नवीन पत्ता|अचूक पत्ता|पत्ता अपडेट करा|पत्ता)[:\s-]+(.+)/i,
  ];
  for (const re of prefixes) {
    const m = cleaned.match(re);
    if (m && m[1].trim().length >= 10) {
      return m[1].replace(/\s*(असा अपडेट करा|अपडेट करें|please|plz)\.?$/i, '').trim();
    }
  }

  const addressHints =
    /(flat|house|h\.?no|plot|building|apt|tower|road|rd|lane|marg|nagar|sector|block|colony|near|opp|floor|wing|society|heights|residency|pune|mumbai|delhi|jaipur|thane|nashik|noida|bengaluru|hyderabad|nagpur|indore|lucknow|\b\d{6}\b)/i;
  if (addressHints.test(cleaned) && (cleaned.includes(',') || /\d/.test(cleaned))) {
    return cleaned;
  }
  return undefined;
}

export function generateOutreachFallback(ctx: OrderContext): string {
  const firstName = ctx.customerName.split(' ')[0] || ctx.customerName;
  const amountText = `₹${Math.round(ctx.codAmount).toLocaleString('en-IN')} COD`;

  if (ctx.language === 'hi') {
    switch (ctx.reason) {
      case 'wrong_address':
        return `नमस्ते ${firstName} जी! आज आपका ${ctx.brandName} का ऑर्डर ${ctx.orderId} (${amountText}) डिलीवर नहीं हो पाया क्योंकि पता अधूरा या गलत था। कृपया सही पता और लैंडमार्क शेयर करें ताकि हम दोबारा डिलीवरी भेज सकें।`;
      case 'did_not_place_order':
        return `नमस्ते ${firstName} जी! आपका ${ctx.brandName} ऑर्डर ${ctx.orderId} (${ctx.productName}, ${amountText}) आज डिलीवर नहीं हो पाया क्योंकि बताया गया कि यह ऑर्डर आपने नहीं किया। कृपया पुष्टि करें: क्या आप यह ऑर्डर लेना चाहते हैं या इसे रद्द करना चाहते हैं?`;
      case 'refused_delivery':
        return `नमस्ते ${firstName} जी! ऑर्डर ${ctx.orderId} (${ctx.productName}, ${amountText}) आज स्वीकार नहीं किया गया। क्या आप डिलीवरी दोबारा शेड्यूल करना चाहते हैं, कोई सहायता चाहिए, या ऑर्डर रद्द करना चाहते हैं?`;
      case 'customer_unreachable':
        return `नमस्ते ${firstName} जी! हमारे राइडर आपसे फोन पर संपर्क नहीं कर पाए। आपका ऑर्डर ${ctx.orderId} (${amountText}) तैयार है — कृपया पुष्टि करें कि क्या आप इसे लेना चाहते हैं या कल डिलीवरी शेड्यूल करें?`;
      default:
        return `नमस्ते ${firstName} जी! आज आपका ऑर्डर ${ctx.orderId} (${ctx.brandName}, ${amountText}) डिलीवर नहीं हो पाया। क्या आप डिलीवरी दोबारा शेड्यूल करना चाहेंगे?`;
    }
  }

  if (ctx.language === 'mr') {
    switch (ctx.reason) {
      case 'wrong_address':
        return `नमस्कार ${firstName} जी! आज तुमची ${ctx.brandName} ची ऑर्डर ${ctx.orderId} (${amountText}) अपुऱ्या किंवा चुकीच्या पत्त्यामुळे डिलिव्हर होऊ शकली नाही. कृपया तुमचा अचूक पत्ता आणि लँडमार्क पाठवा, आम्ही पुन्हा डिलिव्हरी पाठवू.`;
      case 'did_not_place_order':
        return `नमस्कार ${firstName} जी! तुमची ${ctx.brandName} ऑर्डर ${ctx.orderId} (${ctx.productName}, ${amountText}) आज डिलिव्हर झाली नाही कारण ही ऑर्डर तुम्ही केली नसल्याचे सांगण्यात आले. कृपया खात्री करा: तुम्हाला ही ऑर्डर हवी आहे की रद्द करायची आहे?`;
      case 'refused_delivery':
        return `नमस्कार ${firstName} जी! तुमची ऑर्डर ${ctx.orderId} (${ctx.productName}, ${amountText}) आज स्वीकारली गेली नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का, की आमच्या सपोर्ट टीमची मदत हवी आहे?`;
      case 'customer_unreachable':
        return `नमस्कार ${firstName} जी! आमच्या रायडरचा तुमच्याशी फोनवर संपर्क होऊ शकला नाही. तुमची ऑर्डर ${ctx.orderId} (${amountText}) तयार आहे — कृपया कळवा, तुम्हाला ती कधी डिलिव्हर हवी आहे?`;
      default:
        return `नमस्कार ${firstName} जी! आज तुमची ऑर्डर ${ctx.orderId} (${ctx.brandName}, ${amountText}) डिलिव्हर होऊ शकली नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का?`;
    }
  }

  switch (ctx.reason) {
    case 'wrong_address':
      return `Hello ${firstName}! We couldn't deliver your ${ctx.brandName} order ${ctx.orderId} (${amountText}) today because the address seemed incomplete. Please share your complete address or a nearby landmark so we can re-attempt delivery.`;
    case 'did_not_place_order':
      return `Hello ${firstName}! Our delivery partner could not complete your ${ctx.brandName} order ${ctx.orderId} (${ctx.productName}, ${amountText}) because it was marked as not placed. Please confirm if you want this order or would like to request cancellation.`;
    case 'refused_delivery':
      return `Hello ${firstName}! Your order ${ctx.orderId} (${ctx.productName}, ${amountText}) was refused on delivery today. Would you like us to reschedule, update any detail, connect you with support, or cancel this order?`;
    case 'customer_unreachable':
      return `Hello ${firstName}! Our rider couldn't reach you on phone for order ${ctx.orderId} (${ctx.brandName}, ${amountText}). Please confirm if you still want this order delivered or pick a convenient reschedule date.`;
    default:
      return `Hello ${firstName}! We couldn't deliver your order ${ctx.orderId} (${ctx.brandName}, ${amountText}) today. Would you like to reschedule delivery?`;
  }
}

export function analyzeCustomerReplyFallback(
  text: string,
  ctx: OrderContext,
  explicitLanguage?: Language
): AiTurnAnalysis {
  const detectedLanguage = explicitLanguage || detectLanguage(text, ctx.language);
  const lower = (text || '').toLowerCase().trim();
  const extractedDate = extractDateFromText(text);
  const extractedAddress = extractAddressFromText(text);

  // Explicit cancellation confirmation handling (high-impact safety gate!)
  if (ctx.awaitingCancelConfirmation) {
    const confirmCancel =
      /\b(yes cancel|confirm cancel|cancel it|confirm|yes|haan cancel|radd kara|ho radd|cancel confirm)\b/i.test(lower) ||
      /हाँ[\s,]*रद्द|रद्द करा|हो[\s,]*रद्द|कन्फर्म/.test(text);
    const rejectCancel =
      /\b(no|keep|don't cancel|dont cancel|do not cancel|deliver|reschedule|nope|nahi|nako)\b/i.test(lower) ||
      /नहीं|नको|ठेवा|रद्द करू नका|डिलीवर|हवी/.test(text);

    if (confirmCancel && !rejectCancel) {
      return {
        provider: 'fallback',
        detectedLanguage,
        intent: 'confirm_cancel',
        confidence: 0.96,
        replyMessage: localize(
          detectedLanguage,
          `Your order ${ctx.orderId} has been cancelled as explicitly confirmed, and our TMS has been updated. No further delivery attempts will be made.`,
          `आपकी स्पष्ट पुष्टि के बाद ऑर्डर ${ctx.orderId} रद्द कर दिया गया है और TMS अपडेट हो गया है। अब दोबारा डिलीवरी प्रयास नहीं किया जाएगा।`,
          `तुमच्या स्पष्ट संमतीनंतर ऑर्डर ${ctx.orderId} रद्द करण्यात आली आहे आणि TMS अपडेट झाले आहे. आता पुन्हा डिलिव्हरी प्रयत्न केला जाणार नाही.`
        ),
        recommendation: 'Execute cancel_order tool and mark TMS status as CANCELLED.',
      };
    }
    if (rejectCancel) {
      return {
        provider: 'fallback',
        detectedLanguage,
        intent: 'reject_cancel',
        confidence: 0.93,
        replyMessage: localize(
          detectedLanguage,
          `Great! We will NOT cancel order ${ctx.orderId}. Would you like to reschedule delivery for tomorrow or confirm your current address?`,
          `बहुत बढ़िया! हम ऑर्डर ${ctx.orderId} रद्द नहीं करेंगे। क्या आप डिलीवरी कल के लिए शेड्यूल करना चाहेंगे या अपना पता अपडेट करना चाहेंगे?`,
          `छान! आम्ही ऑर्डर ${ctx.orderId} रद्द करणार नाही. तुम्हाला डिलिव्हरी उद्यासाठी शेड्यूल करायची आहे का, की पत्ता अपडेट करायचा आहे?`
        ),
        recommendation: 'Keep order active and offer reschedule or confirmation.',
      };
    }
  }

  // Human support escalation
  if (
    /\b(human|agent|operator|support|manager|executive|call me|talk to someone|dispute|complaint|fraud|wrong amount|overcharged)\b/i.test(lower) ||
    /सपोर्ट|कस्टमर केयर|इंसान|ऑपरेटर|शिकायत|बिल ज्यादा|मदत|माणसाशी|बोलायचे|तक्रार/.test(text)
  ) {
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'human_support',
      confidence: 0.94,
      escalateReason: `Customer requested human support: "${text.slice(0, 120)}"`,
      replyMessage: localize(
        detectedLanguage,
        `I have escalated order ${ctx.orderId} to a human operations specialist. They will reach out to you shortly and your case is safely on hold in our TMS.`,
        `मैंने ऑर्डर ${ctx.orderId} को हमारी ह्यूमन सपोर्ट टीम को ट्रांसफर कर दिया है। हमारे ऑपरेटर जल्द ही आपसे संपर्क करेंगे और आपका केस TMS में सुरक्षित होल्ड पर है।`,
        `मी ऑर्डर ${ctx.orderId} आमच्या सपोर्ट टीमकडे पाठवली आहे. आमचे ऑपरेटर लवकरच तुमच्याशी संपर्क साधतील आणि तुमची केस TMS मध्ये होल्डवर ठेवली आहे.`
      ),
      recommendation: 'Execute escalate_to_human tool and hold order in TMS.',
    };
  }

  // Cancellation request (always ask for explicit confirmation first!)
  if (
    /\b(cancel|dont want|don't want|do not want|never ordered|didn't order|did not order|refuse|return it|radd)\b/i.test(lower) ||
    /रद्द|कैंसिल|नहीं चाहिए|नहीं किया|नको आहे|केली नाही/.test(text)
  ) {
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'cancel_request',
      confidence: 0.91,
      replyMessage: localize(
        detectedLanguage,
        `Before I cancel order ${ctx.orderId} (${ctx.productName}, ₹${Math.round(ctx.codAmount).toLocaleString('en-IN')} COD), please explicitly confirm by replying "YES CANCEL" or keep it by replying "Keep order".`,
        `ऑर्डर ${ctx.orderId} (${ctx.productName}, ₹${Math.round(ctx.codAmount).toLocaleString('en-IN')} COD) को रद्द करने से पहले कृपया स्पष्ट पुष्टि करें: रद्द करने के लिए "YES CANCEL" लिखें या ऑर्डर रखने के लिए "Keep order" लिखें।`,
        `ऑर्डर ${ctx.orderId} (${ctx.productName}, ₹${Math.round(ctx.codAmount).toLocaleString('en-IN')} COD) रद्द करण्यापूर्वी कृपया स्पष्ट खात्री करा: रद्द करण्यासाठी "YES CANCEL" लिहा किंवा ऑर्डर ठेवण्यासाठी "Keep order" लिहा.`
      ),
      recommendation: 'High-impact action: hold for explicit customer confirmation before calling cancel_order.',
    };
  }

  // Address update
  if (
    extractedAddress ||
    /\b(wrong address|update address|change address|new address|landmark|incomplete address|shift address)\b/i.test(lower) ||
    /पता|पत्ता|लँडमार्क|लैंडमार्क|address/.test(lower)
  ) {
    if (extractedAddress) {
      return {
        provider: 'fallback',
        detectedLanguage,
        intent: 'update_address',
        confidence: 0.92,
        extractedAddress,
        replyMessage: localize(
          detectedLanguage,
          `Thank you! I have updated the delivery address for order ${ctx.orderId} to "${extractedAddress}" and synced the update with our TMS. Our rider will re-attempt delivery shortly.`,
          `धन्यवाद! ऑर्डर ${ctx.orderId} का नया डिलीवरी पता "${extractedAddress}" अपडेट कर दिया गया है और TMS में सिंक हो गया है। हमारा राइडर जल्द ही दोबारा डिलीवरी करेगा।`,
          `धन्यवाद! ऑर्डर ${ctx.orderId} साठी नवीन पत्ता "${extractedAddress}" अपडेट केला आहे आणि TMS मध्ये सिंक केला आहे. आमचा रायडर लवकरच पुन्हा डिलिव्हरी करेल.`
        ),
        recommendation: 'Execute update_delivery_address tool and sync TMS.',
      };
    }
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'update_address',
      confidence: 0.78,
      replyMessage: localize(
        detectedLanguage,
        `Sure! Please send your complete delivery address including house/flat number, street, nearby landmark, and pincode for order ${ctx.orderId}.`,
        `बिल्कुल! कृपया ऑर्डर ${ctx.orderId} के लिए अपना पूरा पता (मकान/फ्लैट नंबर, गली, लैंडमार्क और पिनकोड) भेजें।`,
        `नक्कीच! कृपया ऑर्डर ${ctx.orderId} साठी तुमचा पूर्ण पत्ता (घर/फ्लॅट नंबर, रस्ता, जवळचा लँडमार्क आणि पिनकोड) पाठवा.`
      ),
      recommendation: 'Collect full validated address string before invoking update_delivery_address.',
    };
  }

  // Reschedule
  if (
    extractedDate ||
    /\b(reschedule|re-attempt|later|evening|morning|available tomorrow|next slot|postpone|send tomorrow|deliver tomorrow)\b/i.test(lower) ||
    /दोबारा|शेड्यूल|उद्या|कल|परवा|परसों|संध्याकाळी|शाम|सुबह|सकाळी|पाठवा|भेज/.test(text)
  ) {
    const defaultTomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const targetDate = extractedDate || defaultTomorrow;
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'reschedule',
      confidence: extractedDate ? 0.94 : 0.85,
      extractedDate: targetDate,
      replyMessage: localize(
        detectedLanguage,
        `Done! Your order ${ctx.orderId} has been rescheduled for ${targetDate} and our TMS has been updated. Our rider will notify you before arrival.`,
        `हो गया! आपका ऑर्डर ${ctx.orderId} दिनांक ${targetDate} के लिए दोबारा शेड्यूल कर दिया गया है और TMS अपडेट हो गया है। राइडर पहुंचने से पहले आपको सूचना देगा।`,
        `झाले! तुमची ऑर्डर ${ctx.orderId} दिनांक ${targetDate} साठी पुन्हा शेड्यूल करण्यात आली आहे आणि TMS अपडेट झाले आहे. रायडर येण्यापूर्वी तुम्हाला कळवेल.`
      ),
      recommendation: `Execute reschedule_delivery tool for ${targetDate}.`,
    };
  }

  // Confirm delivery
  if (
    /\b(yes|confirm|want this order|want the order|deliver it|send it|i am available|im available|ready|ok|okay|sure|please deliver)\b/i.test(lower) ||
    /हाँ|हा|हवी आहे|होय|हो|चाहिए|लेना है|पुष्टि/.test(text)
  ) {
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'confirm_order',
      confidence: 0.91,
      replyMessage: localize(
        detectedLanguage,
        `Confirmed! Thank you for verifying order ${ctx.orderId}. We have marked it ready for re-delivery in our TMS.`,
        `पुष्टि हो गई! ऑर्डर ${ctx.orderId} वेरिफाई करने के लिए धन्यवाद। हमने इसे TMS में दोबारा डिलीवरी के लिए तैयार मार्क कर दिया है।`,
        `खात्री झाली! ऑर्डर ${ctx.orderId} कन्फर्म केल्याबद्दल धन्यवाद. आम्ही TMS मध्ये ती पुन्हा डिलिव्हरीसाठी तयार म्हणून अपडेट केली आहे.`
      ),
      recommendation: 'Execute confirm_delivery tool and queue for next dispatch.',
    };
  }

  // Greeting
  if (/^(hi|hello|hey|namaste|namaskar|नमस्ते|नमस्कार)[!.\s]*$/i.test(cleanedForGreeting(lower))) {
    return {
      provider: 'fallback',
      detectedLanguage,
      intent: 'greeting',
      confidence: 0.8,
      replyMessage: generateOutreachFallback({ ...ctx, language: detectedLanguage }),
      recommendation: 'Greet customer and prompt for reschedule, address correction, or confirmation.',
    };
  }

  return {
    provider: 'fallback',
    detectedLanguage,
    intent: 'unknown',
    confidence: 0.45,
    escalateReason: `Low-confidence reply could not be resolved automatically: "${text.slice(0, 100)}"`,
    replyMessage: localize(
      detectedLanguage,
      `I want to make sure we resolve order ${ctx.orderId} quickly. Please choose one: reschedule delivery (e.g. "tomorrow"), share your updated address, confirm you want the order, request cancellation, or type "support" for a human operator.`,
      `मैं ऑर्डर ${ctx.orderId} को जल्दी सुलझाना चाहता हूँ। कृपया बताएं: डिलीवरी दोबारा शेड्यूल करें (जैसे "कल"), नया पता भेजें, ऑर्डर कन्फर्म करें, कैंसिल रिक्वेस्ट करें, या मानव सहायता के लिए "सपोर्ट" लिखें।`,
      `तुमची ऑर्डर ${ctx.orderId} लवकरात लवकर सोडवण्यासाठी कृपया एक निवडा: डिलिव्हरी पुन्हा शेड्यूल करा (उदा. "उद्या"), नवीन पत्ता पाठवा, ऑर्डर कन्फर्म करा, रद्द करण्याची विनंती करा, किंवा ऑपरेटरसाठी "मदत" लिहा.`
    ),
    recommendation: 'Prompt customer clearly with structured recovery options; escalate if unresolved.',
  };
}

function cleanedForGreeting(s: string): string {
  return s.replace(/[.,!]/g, '').trim();
}

function localize(lang: Language, en: string, hi: string, mr: string): string {
  if (lang === 'hi') return hi;
  if (lang === 'mr') return mr;
  return en;
}

async function callGeminiJson(prompt: string): Promise<Record<string, unknown> | null> {
  if (!hasGeminiKey()) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateOutreachMessage(ctx: OrderContext): Promise<{
  message: string;
  provider: 'gemini' | 'fallback';
}> {
  if (hasGeminiKey()) {
    const prompt = `You are Dellivery NDR Rescue, an empathetic AI delivery recovery agent for an Indian D2C logistics platform.
Generate ONE concise, WhatsApp-style customer outreach message strictly in ${ctx.language === 'hi' ? 'Hindi (Devanagari)' : ctx.language === 'mr' ? 'Marathi (Devanagari)' : 'English'}.
Order context:
- Order ID: ${ctx.orderId}
- Customer: ${ctx.customerName}
- Brand: ${ctx.brandName}
- Product: ${ctx.productName}
- Amount: ₹${ctx.codAmount} COD
- Failure reason: ${ctx.reason} (${ctx.rawReason})
Return JSON: {"message": "..."}`;
    const parsed = await callGeminiJson(prompt);
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim().length > 12) {
      return { message: parsed.message.trim(), provider: 'gemini' };
    }
  }
  return { message: generateOutreachFallback(ctx), provider: 'fallback' };
}

export async function analyzeCustomerReply(
  text: string,
  ctx: OrderContext,
  explicitLanguage?: Language
): Promise<AiTurnAnalysis> {
  if (hasGeminiKey()) {
    const prompt = `You are Dellivery NDR Rescue, a multilingual AI logistics recovery agent.
Analyze this customer reply and return strict JSON.
Supported languages: "en" (English), "hi" (Hindi), "mr" (Marathi).
Allowed intents: "reschedule", "update_address", "confirm_order", "cancel_request", "confirm_cancel", "reject_cancel", "human_support", "greeting", "unknown".
Safety rule: If awaitingCancelConfirmation is false and the customer asks to cancel, intent MUST be "cancel_request" (NOT "confirm_cancel") and ask for explicit confirmation.
Order context: ${JSON.stringify({
      orderId: ctx.orderId,
      brand: ctx.brandName,
      product: ctx.productName,
      codAmount: ctx.codAmount,
      reason: ctx.reason,
      currentLanguage: ctx.language,
      awaitingCancelConfirmation: Boolean(ctx.awaitingCancelConfirmation),
      todayIso: new Date().toISOString().slice(0, 10),
    })}
Customer message: ${JSON.stringify(text)}
Respond ONLY with JSON:
{
  "detectedLanguage": "en|hi|mr",
  "intent": "...",
  "confidence": 0.0-1.0,
  "extractedDate": "YYYY-MM-DD or null",
  "extractedAddress": "string or null",
  "replyMessage": "empathetic concise reply in detectedLanguage",
  "recommendation": "one sentence internal ops recommendation",
  "escalateReason": "string or null"
}`;
    const parsed = await callGeminiJson(prompt);
    if (parsed && typeof parsed.intent === 'string' && typeof parsed.replyMessage === 'string') {
      const lang = (explicitLanguage || parsed.detectedLanguage) as Language;
      const validLang: Language = ['en', 'hi', 'mr'].includes(lang) ? lang : ctx.language;
      return {
        provider: 'gemini',
        detectedLanguage: validLang,
        intent: parsed.intent as CustomerIntent,
        confidence: Math.min(1, Math.max(0, Number(parsed.confidence || 0.85))),
        extractedDate: typeof parsed.extractedDate === 'string' ? parsed.extractedDate : extractDateFromText(text),
        extractedAddress:
          typeof parsed.extractedAddress === 'string' ? parsed.extractedAddress : extractAddressFromText(text),
        replyMessage: parsed.replyMessage.trim(),
        recommendation:
          typeof parsed.recommendation === 'string' ? parsed.recommendation.trim() : 'Proceed with recommended tool.',
        escalateReason: typeof parsed.escalateReason === 'string' ? parsed.escalateReason : undefined,
      };
    }
  }

  return analyzeCustomerReplyFallback(text, ctx, explicitLanguage);
}

export function getAiStatus() {
  return {
    provider: hasGeminiKey() ? 'gemini' : 'fallback',
    geminiConfigured: hasGeminiKey(),
    model: config.geminiModel,
    supportedLanguages: ['en', 'hi', 'mr'] as Language[],
  };
}
