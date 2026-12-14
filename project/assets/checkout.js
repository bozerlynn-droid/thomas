(() => {
  const form = document.querySelector("#checkoutForm");
  if (!form || !window.Store) return;

  const items = document.querySelector("#checkoutItems");
  const totalsBox = document.querySelector("#checkoutTotals");
  const message = document.querySelector("#checkoutMessage");
  const submitButton = document.querySelector("#submitOrder");
  const emptyState = document.querySelector("#checkoutEmpty");
  const shippingSelect = document.querySelector("#shippingMethod");
  const policyAgreement = document.querySelector("#policyAgreement");
  const money = window.Store.money;
  const escapeHTML = window.Store.escapeHTML;
  let submitting = false;

  const selections = window.Store.lines();
  if (!selections.length) {
    form.hidden = true;
    emptyState.hidden = false;
    document.querySelector(".summary-panel").hidden = true;
    return;
  }

  const renderSummary = () => {
    const shippingMethod = shippingSelect.value;
    const totals = window.Store.totals(shippingMethod);
    items.innerHTML = window.Store.lines().map(({ product, quantity, unitPrice }) =>
      `<div class="summary-row"><span>${escapeHTML(product.name)} × ${quantity}</span><strong>${money(unitPrice * quantity)}</strong></div>`
    ).join("");
    totalsBox.innerHTML = `<div class="summary-row"><span>Subtotal</span><strong>${money(totals.subtotal)}</strong></div>
      <div class="summary-row"><span>${escapeHTML(totals.shippingLabel)}</span><strong>${totals.shipping ? money(totals.shipping) : "Free"}</strong></div>
      <div class="summary-row"><span>Tax</span><strong>Calculated at checkout</strong></div>
      <div class="summary-row summary-total"><span>Estimated total before tax</span><strong>${money(totals.total)}</strong></div>`;

    for (const [value, option] of Object.entries(window.Store.shippingMethods)) {
      const shipping = window.Store.totals(value).shipping;
      const price = shipping ? money(shipping) : "Free";
      const selectOption = shippingSelect.querySelector(`option[value="${value}"]`);
      selectOption.textContent = `${option.label} (${option.estimate}) — ${price}`;
    }
  };

  const showCheckoutCancelled = () => {
    if (new URLSearchParams(location.search).get("payment") === "cancelled") {
      message.textContent = "Checkout was canceled. Your cart is saved, and you have not been charged.";
      message.classList.add("checkout-message-info");
    }
  };

  renderSummary();
  showCheckoutCancelled();
  shippingSelect.addEventListener("change", renderSummary);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitting) return;
    if (!form.reportValidity()) return;

    const currentItems = window.Store.getCart();
    if (!currentItems.length) {
      message.textContent = "Your cart is empty. Add an in-stock product before checking out.";
      return;
    }

    submitting = true;
    submitButton.disabled = true;
    submitButton.textContent = "Connecting to secure checkout…";
    message.textContent = "";
    message.classList.remove("checkout-message-info");

    try {
      const response = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: currentItems,
          shippingMethod: shippingSelect.value,
          policyAgreed: policyAgreement.checked
        })
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("Secure checkout returned an unexpected response. Please try again.");
      }
      if (!response.ok) {
        throw new Error(result.error || "We couldn't start secure checkout. Please try again.");
      }
      if (typeof result.url !== "string") {
        throw new Error("We couldn't start secure checkout. Please try again.");
      }
      const checkoutUrl = new URL(result.url);
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") {
        throw new Error("The secure checkout link could not be verified. Please contact customer support.");
      }
      location.assign(checkoutUrl.href);
    } catch (error) {
      console.error("Unable to start Stripe Checkout.", error);
      message.textContent = error instanceof Error
        ? error.message
        : "We couldn't start secure checkout. Please try again or email admin@thecoms.top.";
      submitting = false;
      submitButton.disabled = false;
      submitButton.textContent = "Continue to secure payment";
    }
  });
})();
