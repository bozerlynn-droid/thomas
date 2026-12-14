import "./inventory.js";

const STORE_INVENTORY = globalThis.STORE_INVENTORY;
const SHIPPING_METHODS = {
  standard: { label: "Standard Shipping", amount: 699, minDays: 3, maxDays: 5 },
  express: { label: "Express Shipping", amount: 1999, minDays: 2, maxDays: 2 },
  "next-day": { label: "Next-Day Shipping", amount: 3499, minDays: 1, maxDays: 1 }
};
const FREE_SHIPPING_THRESHOLD = 5000;
const MAX_REQUEST_BYTES = 16_384;
const MAX_WEBHOOK_BYTES = 262_144;
const MAX_CART_LINES = 25;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  }
});

const errorResponse = (message, status) => json({ error: message }, status);

const parsePrice = price => {
  const match = String(price || "").match(/^\s*\$?(\d+)(?:\.(\d{1,2}))?\s*$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
};

const readJson = async request => {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return { error: "Send this request as JSON.", status: 415 };
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_REQUEST_BYTES) {
    return { error: "The request is too large.", status: 413 };
  }
  const reader = request.body?.getReader();
  const chunks = [];
  let length = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { error: "The request is too large.", status: 413 };
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const body = new TextDecoder().decode(bytes);
  try {
    return { value: JSON.parse(body) };
  } catch {
    return { error: "The request body is not valid JSON.", status: 400 };
  }
};

const requiredSetting = (env, name) => {
  const value = env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing Worker setting: ${name}`);
  }
  return value.trim();
};

const getSiteUrl = env => {
  const value = requiredSetting(env, "SITE_URL");
  const url = new URL(value);
  const isLocalHttp = url.protocol === "http:" && url.hostname === "localhost";
  if ((!isLocalHttp && url.protocol !== "https:") || url.username || url.password) {
    throw new Error("SITE_URL must be an HTTPS URL (HTTP is allowed for localhost development).");
  }
  return url.origin;
};

const stripeRequest = async (env, path, options = {}) => {
  const secretKey = requiredSetting(env, "STRIPE_SECRET_KEY");
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(options.headers || {})
    }
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Stripe returned an invalid response.");
  }
  if (!response.ok) {
    const stripeError = result?.error;
    console.error("Stripe API request failed.", {
      status: response.status,
      type: stripeError?.type || "unknown",
      code: stripeError?.code || "unknown",
      param: stripeError?.param || null,
      message: typeof stripeError?.message === "string"
        ? stripeError.message.slice(0, 240)
        : null,
      requestId: response.headers.get("request-id")
    });
    throw new Error("Stripe could not complete the request. Check the Stripe account configuration.");
  }
  return result;
};

const sendEmail = async (env, { to, replyTo, subject, text, idempotencyKey }) => {
  const apiKey = requiredSetting(env, "RESEND_API_KEY");
  const from = requiredSetting(env, "RESEND_FROM_EMAIL");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
    },
    body: JSON.stringify({
      from,
      to: [to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      text
    })
  });
  if (!response.ok) {
    console.error("Resend email request failed.", response.status);
    throw new Error("The email provider could not deliver this message.");
  }
};

const createCheckout = async (request, env) => {
  if (request.method !== "POST") return errorResponse("Method not allowed.", 405);
  const parsed = await readJson(request);
  if (parsed.error) return errorResponse(parsed.error, parsed.status);
  const { items, shippingMethod, policyAgreed } = parsed.value || {};
  if (policyAgreed !== true) return errorResponse("Accept the store policies before checkout.", 400);
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_CART_LINES) {
    return errorResponse("Your cart is empty or contains too many items.", 400);
  }
  const selectedShipping = SHIPPING_METHODS[shippingMethod];
  if (!selectedShipping) return errorResponse("Choose a valid shipping method.", 400);

  const seenSkus = new Set();
  const lines = [];
  for (const item of items) {
    const sku = typeof item?.sku === "string" ? item.sku : "";
    const product = STORE_INVENTORY.find(candidate => candidate.sku === sku);
    const quantity = item?.quantity;
    const unitAmount = product && parsePrice(product.price);
    if (
      !product ||
      product.stock === "out_of_stock" ||
      unitAmount === null ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99 ||
      seenSkus.has(sku)
    ) {
      return errorResponse("Your cart contains an unavailable or invalid item. Refresh the store and try again.", 400);
    }
    seenSkus.add(sku);
    lines.push({ product, quantity, unitAmount });
  }

  const subtotal = lines.reduce((sum, line) => sum + line.unitAmount * line.quantity, 0);
  const shippingAmount = shippingMethod === "standard" && subtotal >= FREE_SHIPPING_THRESHOLD
    ? 0
    : selectedShipping.amount;
  const siteUrl = getSiteUrl(env);
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${siteUrl}/order-confirmation.html?session_id={CHECKOUT_SESSION_ID}`);
  form.set("cancel_url", `${siteUrl}/checkout?payment=cancelled`);
  form.set("automatic_tax[enabled]", "true");
  form.set("shipping_address_collection[allowed_countries][0]", "US");
  form.set("metadata[cart]", JSON.stringify(lines.map(line => ({
    sku: line.product.sku,
    quantity: line.quantity
  }))));
  form.set("metadata[shipping_method]", shippingMethod);
  form.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(shippingAmount));
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "usd");
  form.set("shipping_options[0][shipping_rate_data][display_name]", selectedShipping.label);
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]", "business_day");
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]", String(selectedShipping.minDays));
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]", "business_day");
  form.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]", String(selectedShipping.maxDays));
  lines.forEach(({ product, quantity, unitAmount }, index) => {
    const prefix = `line_items[${index}]`;
    form.set(`${prefix}[quantity]`, String(quantity));
    form.set(`${prefix}[price_data][currency]`, "usd");
    form.set(`${prefix}[price_data][unit_amount]`, String(unitAmount));
    form.set(`${prefix}[price_data][product_data][name]`, product.name);
    form.set(`${prefix}[price_data][product_data][metadata][sku]`, product.sku);
  });

  const session = await stripeRequest(env, "checkout/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form
  });
  if (typeof session.url !== "string") {
    console.error("Stripe created a Checkout Session without a redirect URL.");
    return errorResponse("Secure checkout is temporarily unavailable.", 502);
  }
  return json({ url: session.url });
};

const orderStatus = async (request, env, url) => {
  if (request.method !== "GET") return errorResponse("Method not allowed.", 405);
  const sessionId = url.searchParams.get("session_id") || "";
  if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    return errorResponse("A valid checkout session is required.", 400);
  }
  const session = await stripeRequest(
    env,
    `checkout/sessions/${encodeURIComponent(sessionId)}?expand%5B%5D=line_items`
  );
  if (session.payment_status !== "paid") {
    return json({ status: "processing" }, 202);
  }
  const address = session.shipping_details?.address;
  const addressLines = address
    ? [
        session.shipping_details?.name,
        address.line1,
        address.line2,
        [address.city, address.state, address.postal_code].filter(Boolean).join(", "),
        address.country
      ].filter(Boolean)
    : [];
  const receipt = {
    reference: session.id,
    currency: session.currency || "usd",
    email: session.customer_details?.email || session.customer_email || "",
    items: (session.line_items?.data || []).map(item => ({
      description: item.description || "Store item",
      quantity: item.quantity || 1,
      amount: item.amount_total || 0
    })),
    subtotal: session.amount_subtotal || 0,
    shipping: session.total_details?.amount_shipping || 0,
    tax: session.total_details?.amount_tax || 0,
    total: session.amount_total || 0,
    address: addressLines
  };
  return json({ status: "paid", receipt });
};

const safeEqual = (left, right) => {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
};

const verifyStripeSignature = async (body, signatureHeader, secret) => {
  const parts = (signatureHeader || "").split(",").map(value => value.split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${body}`)
  );
  const expected = [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
  return signatures.some(signature => safeEqual(signature, expected));
};

const stripeWebhook = async (request, env) => {
  if (request.method !== "POST") return errorResponse("Method not allowed.", 405);
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_WEBHOOK_BYTES) {
    return errorResponse("The request is too large.", 413);
  }
  const secret = requiredSetting(env, "STRIPE_WEBHOOK_SECRET");
  if (!await verifyStripeSignature(body, request.headers.get("stripe-signature"), secret)) {
    return errorResponse("Invalid Stripe signature.", 400);
  }
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return errorResponse("The event body is not valid JSON.", 400);
  }
  if (
    !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type) ||
    event.data?.object?.payment_status !== "paid"
  ) {
    return json({ received: true });
  }

  const session = event.data.object;
  let cart;
  try {
    cart = JSON.parse(session.metadata?.cart || "[]");
  } catch {
    console.error("Stripe webhook contained invalid cart metadata.", event.id);
    return errorResponse("The order metadata could not be processed.", 400);
  }
  if (!Array.isArray(cart)) return errorResponse("The order metadata could not be processed.", 400);
  const items = cart.map(line => {
    const product = STORE_INVENTORY.find(candidate => candidate.sku === line.sku);
    if (!product || !Number.isInteger(line.quantity) || line.quantity < 1) return null;
    return `${product.name} (${product.sku}) × ${line.quantity}`;
  });
  if (items.some(item => item === null)) {
    console.error("Stripe webhook referenced an unknown product.", event.id);
    return errorResponse("The order metadata could not be processed.", 400);
  }
  const customer = session.customer_details || {};
  const shipping = session.shipping_details || {};
  const address = shipping.address || {};
  const supportEmail = requiredSetting(env, "SUPPORT_EMAIL");
  await sendEmail(env, {
    to: supportEmail,
    replyTo: customer.email,
    subject: `Paid order ${session.id}`,
    text: [
      `Paid order: ${session.id}`,
      `Customer: ${customer.name || "Not provided"}`,
      `Email: ${customer.email || "Not provided"}`,
      `Phone: ${customer.phone || "Not provided"}`,
      `Items:`,
      ...items.map(item => `- ${item}`),
      `Total: ${((session.amount_total || 0) / 100).toFixed(2)} ${(session.currency || "usd").toUpperCase()}`,
      `Shipping address: ${[
        shipping.name,
        address.line1,
        address.line2,
        [address.city, address.state, address.postal_code].filter(Boolean).join(", "),
        address.country
      ].filter(Boolean).join(", ") || "Not provided"}`
    ].join("\n"),
    idempotencyKey: `stripe-event-${event.id}`
  });
  return json({ received: true });
};

const storefrontRequest = async (request, env) => {
  if (request.method !== "POST") return errorResponse("Method not allowed.", 405);
  const parsed = await readJson(request);
  if (parsed.error) return errorResponse(parsed.error, parsed.status);
  const body = parsed.value || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (body.botField) return errorResponse("Please complete the form and try again.", 400);
  if (name.length < 2 || name.length > 100) return errorResponse("Enter a name between 2 and 100 characters.", 400);
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return errorResponse("Enter a valid email address.", 400);
  }
  if (phone.length > 25) return errorResponse("The phone number is too long.", 400);
  if (message.length < 10 || message.length > 2000) {
    return errorResponse("Enter a message between 10 and 2,000 characters.", 400);
  }
  const requestId = crypto.randomUUID();
  const supportEmail = requiredSetting(env, "SUPPORT_EMAIL");
  const product = STORE_INVENTORY.find(candidate => candidate.sku === body.sku);
  const subject = `Store support request ${requestId}`;
  const text = [
    `Reference: ${requestId}`,
    `Name: ${name}`,
    `Email: ${email}`,
    `Phone: ${phone || "Not provided"}`,
    `Request type: ${typeof body.requestType === "string" ? body.requestType.slice(0, 40) : "support"}`,
    `Product: ${product ? `${product.name} (${product.sku})` : "Not specified"}`,
    "",
    message
  ].join("\n");
  await sendEmail(env, {
    to: supportEmail,
    replyTo: email,
    subject,
    text,
    idempotencyKey: `support-request-${requestId}`
  });

  let confirmationSent = true;
  try {
    await sendEmail(env, {
      to: email,
      subject: `We received your message — ${requestId}`,
      text: `Hello ${name},\n\nWe received your message and will respond during our support hours.\n\nReference: ${requestId}\n\nTHOMAS ECOM SERVICES`,
      idempotencyKey: `support-confirmation-${requestId}`
    });
  } catch (error) {
    console.error("Support request was delivered, but the customer confirmation email failed.", requestId, error);
    confirmationSent = false;
  }
  return json({ requestId, confirmationSent }, 201);
};

const cleanPaths = {
  "/cart": "/cart.html",
  "/checkout": "/checkout.html",
  "/contact": "/contact.html",
  "/shipping-policy": "/shipping-policy.html",
  "/refund-policy": "/refund-policy.html",
  "/privacy-policy": "/privacy.html",
  "/terms-of-service": "/terms.html"
};
const permanentRedirects = {
  "/shipping-returns.html": "/shipping-policy",
  "/eula.html": "/terms-of-service"
};

const withSecurityHeaders = (response, path) => {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (/\.(?:png|jpe?g|avif|webp|svg|ico|woff2?)$/i.test(path)) {
    headers.set("Cache-Control", "public, max-age=604800");
  } else {
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
};

const serveAsset = async (request, env, url) => {
  const redirect = permanentRedirects[url.pathname];
  if (redirect) return Response.redirect(new URL(redirect, url), 301);

  const assetPath = cleanPaths[url.pathname] || url.pathname;
  const assetUrl = new URL(url);
  assetUrl.pathname = assetPath === "/" ? "/index.html" : assetPath;
  const response = await env.ASSETS.fetch(new Request(assetUrl, request));
  return withSecurityHeaders(response, assetPath);
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/stripe/create-checkout") {
        return await createCheckout(request, env);
      }
      if (url.pathname === "/api/stripe/order-status") {
        return await orderStatus(request, env, url);
      }
      if (url.pathname === "/api/stripe/webhook") {
        return await stripeWebhook(request, env);
      }
      if (url.pathname === "/api/storefront-request") {
        return await storefrontRequest(request, env);
      }
      return await serveAsset(request, env, url);
    } catch (error) {
      console.error("Worker request failed.", url.pathname, error);
      return errorResponse(
        error instanceof Error ? error.message : "The request could not be completed.",
        500
      );
    }
  }
};
