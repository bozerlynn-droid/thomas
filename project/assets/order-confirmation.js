(() => {
  const status = document.querySelector("#receiptStatus");
  const panel = document.querySelector("#receiptPanel");
  const details = document.querySelector("#receiptDetails");
  const email = document.querySelector("#receiptEmail");
  const errorBox = document.querySelector("#receiptError");
  const printButton = document.querySelector("#printReceipt");
  const sessionId = new URLSearchParams(location.search).get("session_id") || "";
  const currencyFormatter = currency => new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase()
  });
  const create = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const formatMoney = (cents, formatter) => formatter.format(cents / 100);
  const renderReceipt = receipt => {
    const formatter = currencyFormatter(receipt.currency);
    const fragment = document.createDocumentFragment();
    const reference = create("div", undefined, "summary-row");
    reference.append(create("span", "Order reference"), create("strong", receipt.reference));
    fragment.append(reference, create("h3", "Items"));
    receipt.items.forEach(item => {
      const row = create("div", undefined, "summary-row");
      row.append(
        create("span", `${item.description} × ${item.quantity}`),
        create("strong", formatMoney(item.amount, formatter))
      );
      fragment.append(row);
    });
    const totals = [
      ["Subtotal", receipt.subtotal],
      ["Shipping", receipt.shipping],
      ["Tax", receipt.tax],
      ["Paid", receipt.total]
    ];
    fragment.append(create("h3", "Payment summary"));
    totals.forEach(([label, amount], index) => {
      const row = create("div", undefined, index === totals.length - 1 ? "summary-row summary-total" : "summary-row");
      row.append(create("span", label), create("strong", formatMoney(amount, formatter)));
      fragment.append(row);
    });
    if (Array.isArray(receipt.address) && receipt.address.length) {
      fragment.append(create("h3", "Shipping address"));
      const address = create("p");
      address.textContent = receipt.address.join(", ");
      fragment.append(address);
    }
    details.replaceChildren(fragment);
    email.textContent = receipt.email
      ? `A receipt copy is being sent to ${receipt.email}.`
      : "Your payment is confirmed. Contact support if you need a receipt copy.";
    status.textContent = "Stripe confirmed your payment. Your order receipt is below.";
    panel.hidden = false;
    document.querySelector(".store-layout")?.remove();
    document.querySelector("main h1").textContent = "Thank you for your order";
    try {
      const inventory = JSON.parse(localStorage.getItem("thomas-ecom-cart-v1") || "[]");
      if (Array.isArray(inventory)) {
        localStorage.removeItem("thomas-ecom-cart-v1");
        window.dispatchEvent(new CustomEvent("store:cart-updated"));
      }
    } catch (error) {
      console.error("Could not clear the browser cart after confirmed payment.", error);
    }
  };

  const verify = async attempt => {
    const response = await fetch(
      `/api/stripe/order-status?session_id=${encodeURIComponent(sessionId)}`,
      { headers: { Accept: "application/json" }, cache: "no-store" }
    );
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("We couldn't read the payment status from Stripe.");
    }
    if (response.status === 202 && result.status === "processing") {
      if (attempt < 5) {
        status.textContent = "Stripe is still confirming your payment. Checking again…";
        await new Promise(resolve => setTimeout(resolve, 2000));
        return verify(attempt + 1);
      }
      status.textContent = "Payment is not confirmed yet. No receipt is shown until Stripe verifies it. Refresh this page in a moment.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "We couldn't verify the payment.");
    if (result.status !== "paid" || !result.receipt) {
      throw new Error("Stripe has not confirmed payment for this order.");
    }
    renderReceipt(result.receipt);
  };

  printButton.addEventListener("click", () => window.print());
  if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    status.textContent = "This confirmation link is incomplete. If you completed checkout, check your email or contact customer support.";
    return;
  }
  verify(0).catch(error => {
    console.error("Unable to verify Stripe payment.", error);
    status.textContent = "We couldn't verify your payment.";
    errorBox.textContent = error instanceof Error
      ? error.message
      : "Refresh the page or contact admin@thecoms.top for help.";
    errorBox.hidden = false;
  });
})();
