import crypto from 'crypto';
import { get, nowIso, run } from '../db/index.js';
import { analyzeCustomerReply, generateOutreachMessage, type OrderContext } from './aiService.js';
import {
  cancel_order,
  classify_ndr_reason,
  confirm_delivery,
  escalate_to_human,
  get_order_details,
  reschedule_delivery,
  send_customer_message,
  update_delivery_address,
} from './tools.js';
import { writeAuditLog } from './audit.js';
import type { CustomerRow, Language, NdrCaseRow, OrderRow, ToolResult } from '../types.js';

function loadContext(orderId: string): { order: OrderRow; customer: CustomerRow; ndrCase: NdrCaseRow; ctx: OrderContext } | null {
  const order = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) return null;
  const customer = get<CustomerRow>('SELECT * FROM customers WHERE id = ?', [order.customer_id]);
  const ndrCase = get<NdrCaseRow>('SELECT * FROM ndr_cases WHERE order_id = ?', [orderId]);
  if (!customer || !ndrCase) return null;

  return {
    order,
    customer,
    ndrCase,
    ctx: {
      orderId: order.id,
      customerName: customer.name,
      brandName: order.brand_name,
      productName: order.product_name,
      codAmount: order.cod_amount,
      shippingAddress: order.shipping_address,
      city: order.city,
      pincode: order.pincode,
      reason: ndrCase.reason,
      rawReason: ndrCase.raw_reason,
      language: ndrCase.detected_language || customer.preferred_language || 'en',
      awaitingCancelConfirmation: ndrCase.pending_action === 'cancel_order',
    },
  };
}

export async function triggerAgentForOrder(
  orderId: string,
  options?: { languageOverride?: Language; actor?: string }
): Promise<{
  success: boolean;
  orderId: string;
  provider: 'gemini' | 'fallback';
  language: Language;
  messageSent: string;
  stage: string;
  toolsExecuted: ToolResult[];
}> {
  const toolsExecuted: ToolResult[] = [];

  // Step 1-2: Validate order & customer details
  const detailsRes = get_order_details(orderId);
  toolsExecuted.push(detailsRes);
  if (!detailsRes.success) {
    throw new Error(detailsRes.message);
  }

  // Step 3-4: Classify failure reason
  const classRes = classify_ndr_reason(orderId);
  toolsExecuted.push(classRes);

  const loaded = loadContext(orderId);
  if (!loaded) throw new Error(`NDR case for ${orderId} not found.`);

  // Step 5: Select appropriate language
  const selectedLang: Language = options?.languageOverride || loaded.ctx.language || 'en';
  run(
    `UPDATE ndr_cases SET detected_language = ?, ai_stage = 'language_selected', status = 'ai_active', updated_at = ? WHERE id = ?`,
    [selectedLang, nowIso(), loaded.ndrCase.id]
  );

  // Step 6: Generate personalized message (Gemini or deterministic fallback)
  const outreach = await generateOutreachMessage({ ...loaded.ctx, language: selectedLang });

  // Step 7: Send message through WhatsApp-style chat interface
  const sendRes = send_customer_message(orderId, outreach.message, selectedLang, undefined, outreach.provider);
  toolsExecuted.push(sendRes);
  if (!sendRes.success) {
    throw new Error(sendRes.message);
  }

  run(
    `UPDATE ndr_cases
     SET status = 'awaiting_customer', ai_stage = 'awaiting_reply',
         detected_language = ?, updated_at = ?,
         recommendation = ?
     WHERE id = ?`,
    [
      selectedLang,
      nowIso(),
      `Outreach sent in ${selectedLang.toUpperCase()} via ${outreach.provider}. Waiting for customer response.`,
      loaded.ndrCase.id,
    ]
  );

  writeAuditLog({
    entityType: 'ndr_case',
    entityId: loaded.ndrCase.id,
    orderId,
    actor: options?.actor || 'ai_agent',
    action: 'AI_RECOVERY_TRIGGERED',
    details: { language: selectedLang, provider: outreach.provider, toolCount: toolsExecuted.length },
  });

  return {
    success: true,
    orderId,
    provider: outreach.provider,
    language: selectedLang,
    messageSent: outreach.message,
    stage: 'awaiting_reply',
    toolsExecuted,
  };
}

export async function processCustomerMessage(params: {
  orderId: string;
  message: string;
  language?: Language;
  explicitDate?: string;
  explicitAddress?: string;
  explicitAction?: 'confirm_cancel' | 'reject_cancel' | 'request_cancel' | 'human_support' | 'confirm_order';
}): Promise<{
  success: boolean;
  orderId: string;
  provider: 'gemini' | 'fallback';
  detectedLanguage: Language;
  intent: string;
  confidence: number;
  aiReply: string;
  awaitingConfirmation: boolean;
  toolsExecuted: ToolResult[];
  caseStatus: string;
  tmsStatus: string;
}> {
  const { orderId, message } = params;
  const loaded = loadContext(orderId);
  if (!loaded) {
    throw new Error(`Order or NDR case ${orderId} not found.`);
  }

  const ts = nowIso();
  const convId = `conv-${orderId}`;
  const existingConv = get<{ id: string }>('SELECT id FROM conversations WHERE order_id = ?', [orderId]);
  if (!existingConv) {
    run(
      `INSERT INTO conversations (id, ndr_case_id, order_id, customer_id, language, state, unread_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', 0, ?, ?)`,
      [convId, loaded.ndrCase.id, orderId, loaded.customer.id, loaded.ctx.language, ts, ts]
    );
  }

  // Persist customer message first
  const custMsgId = `msg-${crypto.randomUUID().slice(0, 10)}`;
  run(
    `INSERT INTO messages (id, conversation_id, order_id, sender, body, language, metadata_json, created_at)
     VALUES (?, ?, ?, 'customer', ?, ?, ?, ?)`,
    [
      custMsgId,
      convId,
      orderId,
      message,
      params.language || loaded.ctx.language,
      JSON.stringify({
        explicitDate: params.explicitDate || null,
        explicitAddress: params.explicitAddress || null,
        explicitAction: params.explicitAction || null,
      }),
      ts,
    ]
  );

  // Step 8-9: Understand reply & determine intent
  let analysis = await analyzeCustomerReply(message, loaded.ctx, params.language);

  // Handle structured UI action overrides safely (still backend-validated!)
  if (params.explicitDate) {
    analysis = {
      ...analysis,
      intent: 'reschedule',
      confidence: 0.99,
      extractedDate: params.explicitDate,
      replyMessage:
        analysis.detectedLanguage === 'hi'
          ? `हो गया! आपका ऑर्डर ${orderId} दिनांक ${params.explicitDate} के लिए दोबारा शेड्यूल कर दिया गया है और TMS अपडेट हो गया है।`
          : analysis.detectedLanguage === 'mr'
            ? `झाले! तुमची ऑर्डर ${orderId} दिनांक ${params.explicitDate} साठी पुन्हा शेड्यूल करण्यात आली आहे आणि TMS अपडेट झाले आहे.`
            : `Done! Your order ${orderId} has been rescheduled for ${params.explicitDate} and our TMS has been updated.`,
      recommendation: `Reschedule order to ${params.explicitDate}.`,
    };
  } else if (params.explicitAddress) {
    analysis = {
      ...analysis,
      intent: 'update_address',
      confidence: 0.99,
      extractedAddress: params.explicitAddress,
      replyMessage:
        analysis.detectedLanguage === 'hi'
          ? `धन्यवाद! ऑर्डर ${orderId} का नया पता "${params.explicitAddress}" अपडेट कर दिया गया है और TMS में सिंक हो गया है।`
          : analysis.detectedLanguage === 'mr'
            ? `धन्यवाद! ऑर्डर ${orderId} साठी नवीन पत्ता "${params.explicitAddress}" अपडेट केला आहे आणि TMS मध्ये सिंक केला आहे.`
            : `Thank you! Order ${orderId} address has been updated to "${params.explicitAddress}" and synced to our TMS.`,
      recommendation: `Update address and push to TMS.`,
    };
  } else if (params.explicitAction === 'confirm_cancel') {
    analysis = {
      ...analysis,
      intent: 'confirm_cancel',
      confidence: 1.0,
      replyMessage:
        analysis.detectedLanguage === 'hi'
          ? `आपकी स्पष्ट पुष्टि के बाद ऑर्डर ${orderId} रद्द कर दिया गया है और TMS अपडेट हो गया है।`
          : analysis.detectedLanguage === 'mr'
            ? `तुमच्या स्पष्ट संमतीनंतर ऑर्डर ${orderId} रद्द करण्यात आली आहे आणि TMS अपडेट झाले आहे.`
            : `Your order ${orderId} has been cancelled as explicitly confirmed and our TMS has been updated.`,
      recommendation: 'Cancel order after explicit customer confirmation.',
    };
  } else if (params.explicitAction === 'reject_cancel') {
    analysis = {
      ...analysis,
      intent: 'reject_cancel',
      confidence: 1.0,
      replyMessage:
        analysis.detectedLanguage === 'hi'
          ? `ठीक है! हम ऑर्डर ${orderId} रद्द नहीं करेंगे। क्या आप इसे दोबारा शेड्यूल करना चाहेंगे?`
          : analysis.detectedLanguage === 'mr'
            ? `ठीक आहे! आम्ही ऑर्डर ${orderId} रद्द करणार नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का?`
            : `Great! We will keep order ${orderId} active. Would you like to reschedule delivery?`,
      recommendation: 'Customer rejected cancellation; keep active.',
    };
  } else if (params.explicitAction === 'human_support') {
    analysis = {
      ...analysis,
      intent: 'human_support',
      confidence: 1.0,
      escalateReason: 'Customer clicked Human Support button in chat.',
    };
  } else if (params.explicitAction === 'confirm_order') {
    analysis = {
      ...analysis,
      intent: 'confirm_order',
      confidence: 1.0,
    };
  }

  // Persist customer message intent
  run('UPDATE messages SET intent = ?, language = ? WHERE id = ?', [analysis.intent, analysis.detectedLanguage, custMsgId]);
  run(
    `UPDATE ndr_cases
     SET detected_language = ?, last_intent = ?, confidence = ?, customer_last_reply = ?,
         recommendation = ?, ai_stage = 'intent_determined', updated_at = ?
     WHERE id = ?`,
    [analysis.detectedLanguage, analysis.intent, analysis.confidence, message, analysis.recommendation, nowIso(), loaded.ndrCase.id]
  );

  // Step 10-12: Select & execute validated backend tool + TMS update
  const toolsExecuted: ToolResult[] = [];
  let awaitingConfirmation = false;
  let finalReply = analysis.replyMessage;

  switch (analysis.intent) {
    case 'reschedule': {
      const targetDate = analysis.extractedDate || new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
      const res = reschedule_delivery(orderId, targetDate, analysis.provider);
      toolsExecuted.push(res);
      if (!res.success) {
        finalReply = res.message;
      }
      break;
    }
    case 'update_address': {
      if (analysis.extractedAddress) {
        const res = update_delivery_address(orderId, analysis.extractedAddress, analysis.provider);
        toolsExecuted.push(res);
        if (!res.success) {
          finalReply = res.message;
        }
      } else {
        run(`UPDATE ndr_cases SET status = 'awaiting_customer', ai_stage = 'awaiting_reply', updated_at = ? WHERE id = ?`, [
          nowIso(),
          loaded.ndrCase.id,
        ]);
      }
      break;
    }
    case 'confirm_order': {
      const res = confirm_delivery(orderId, analysis.provider);
      toolsExecuted.push(res);
      if (!res.success) finalReply = res.message;
      break;
    }
    case 'cancel_request': {
      awaitingConfirmation = true;
      run(
        `UPDATE ndr_cases
         SET status = 'awaiting_confirmation', ai_stage = 'awaiting_confirmation',
             pending_action = 'cancel_order', pending_payload = ?, updated_at = ?
         WHERE id = ?`,
        [JSON.stringify({ requestedAt: nowIso(), customerMessage: message }), nowIso(), loaded.ndrCase.id]
      );
      run(`UPDATE conversations SET state = 'awaiting_confirmation', updated_at = ? WHERE order_id = ?`, [nowIso(), orderId]);
      writeAuditLog({
        entityType: 'ndr_case',
        entityId: loaded.ndrCase.id,
        orderId,
        actor: 'ai_agent',
        action: 'CANCELLATION_CONFIRMATION_REQUESTED',
        details: { customerMessage: message },
      });
      break;
    }
    case 'confirm_cancel': {
      const wasPending = loaded.ndrCase.pending_action === 'cancel_order' || params.explicitAction === 'confirm_cancel';
      const res = cancel_order(orderId, wasPending, message, analysis.provider);
      toolsExecuted.push(res);
      if (!res.success) {
        awaitingConfirmation = true;
        finalReply =
          analysis.detectedLanguage === 'hi'
            ? `ऑर्डर रद्द करने से पहले कृपया स्पष्ट रूप से "YES CANCEL" लिखकर पुष्टि करें।`
            : analysis.detectedLanguage === 'mr'
              ? `ऑर्डर रद्द करण्यापूर्वी कृपया स्पष्टपणे "YES CANCEL" लिहून खात्री करा.`
              : `Before cancelling order ${orderId}, please explicitly confirm by replying "YES CANCEL".`;
      }
      break;
    }
    case 'reject_cancel': {
      run(
        `UPDATE ndr_cases
         SET status = 'awaiting_customer', ai_stage = 'awaiting_reply',
             pending_action = NULL, pending_payload = NULL, updated_at = ?
         WHERE id = ?`,
        [nowIso(), loaded.ndrCase.id]
      );
      run(`UPDATE conversations SET state = 'open', updated_at = ? WHERE order_id = ?`, [nowIso(), orderId]);
      break;
    }
    case 'human_support': {
      const res = escalate_to_human(orderId, analysis.escalateReason || 'Customer requested human support', analysis.provider);
      toolsExecuted.push(res);
      break;
    }
    default: {
      // Escalate if confidence is low twice or keep awaiting
      if (analysis.intent === 'unknown' && loaded.ndrCase.last_intent === 'unknown') {
        const res = escalate_to_human(orderId, 'Multiple unclear replies; escalated for human review.', analysis.provider);
        toolsExecuted.push(res);
        finalReply =
          analysis.detectedLanguage === 'hi'
            ? `मैं आपकी सहायता के लिए इसे अपनी सपोर्ट टीम को ट्रांसफर कर रहा हूँ। हमारे ऑपरेटर जल्द संपर्क करेंगे।`
            : analysis.detectedLanguage === 'mr'
              ? `तुम्हाला योग्य मदत मिळावी म्हणून मी ही केस आमच्या सपोर्ट टीमकडे पाठवत आहे. आमचे ऑपरेटर लवकरच संपर्क करतील.`
              : `I'm escalating order ${orderId} to a human operator so we can resolve it quickly for you.`;
      } else {
        run(`UPDATE ndr_cases SET status = 'awaiting_customer', ai_stage = 'awaiting_reply', updated_at = ? WHERE id = ?`, [
          nowIso(),
          loaded.ndrCase.id,
        ]);
      }
      break;
    }
  }

  // Send AI response into conversation
  const sendRes = send_customer_message(orderId, finalReply, analysis.detectedLanguage, analysis.intent, analysis.provider);
  toolsExecuted.push(sendRes);

  const updatedCase = get<NdrCaseRow>('SELECT * FROM ndr_cases WHERE order_id = ?', [orderId]);
  const updatedOrder = get<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);

  return {
    success: true,
    orderId,
    provider: analysis.provider,
    detectedLanguage: analysis.detectedLanguage,
    intent: analysis.intent,
    confidence: analysis.confidence,
    aiReply: finalReply,
    awaitingConfirmation,
    toolsExecuted,
    caseStatus: updatedCase?.status || loaded.ndrCase.status,
    tmsStatus: updatedOrder?.tms_status || loaded.order.tms_status,
  };
}
